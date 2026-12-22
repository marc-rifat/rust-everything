import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { FinanceApiService } from '../../core/finance-api.service';
import { DashboardSummary, Target, TargetRequest, TargetType } from '../../core/models';
import { Icon } from '../../shared/icons';
import { Modal } from '../../shared/modal';
import { Pager, Paging } from '../../shared/pager';

const AVG_DAYS_PER_MONTH = 30.44;
/** Projection horizon: beyond 100 years counts as unreachable. */
const MAX_MONTHS = 1200;

export interface TargetProjection {
  reached: boolean;
  /** Months until the goal; null when reached or unreachable at the current pace. */
  months: number | null;
  date: Date | null;
  /** Savings vs the (entered) amount, capped at 100. */
  progressPct: number;
  /** LOAN_PAYOFF only: what the amortized balance will be at the crossover month. */
  payoffBalance: number | null;
  /** LOAN_PAYOFF only: the payment doesn't cover the interest, so the balance never amortizes down. */
  underpaying: boolean;
}

/**
 * When savings (growing by the fixed monthly net, plus the optional APY compounding
 * monthly) will cover the goal. For loans the balance amortizes each month — interest
 * accrues at APR/12, then the payment is subtracted — and the crossover is the
 * payoff-ready point. The loan payment is assumed to already be part of the fixed expenses.
 */
export function projectTarget(target: Target, saved: number, monthlyNet: number): TargetProjection {
  const progressPct = target.amount > 0 ? Math.min(100, (saved / target.amount) * 100) : 0;
  const underpaying =
    target.type === 'LOAN_PAYOFF' && (target.monthlyPayment ?? 0) <= loanMonthlyInterest(target);
  const base = { reached: false, months: null, date: null, progressPct, payoffBalance: null, underpaying };

  if (saved >= target.amount) {
    return { ...base, reached: true, progressPct: 100 };
  }
  const savingsRate = (target.savingsApy ?? 0) / 100 / 12;
  if (target.type === 'SAVINGS') {
    if (savingsRate > 0) {
      let savings = saved;
      for (let month = 1; month <= MAX_MONTHS; month++) {
        savings = savings * (1 + savingsRate) + monthlyNet;
        if (savings >= target.amount) {
          return { ...base, months: month, date: dateInMonths(month) };
        }
      }
      return base;
    }
    if (monthlyNet <= 0) {
      return base;
    }
    const months = (target.amount - saved) / monthlyNet;
    return { ...base, months, date: dateInMonths(months) };
  }

  // LOAN_PAYOFF: simulate month by month until savings meet the amortizing balance.
  if (underpaying) {
    return base; // the payment never amortizes the balance, so there is no payoff projection
  }
  const monthlyRate = (target.interestRate ?? 0) / 100 / 12;
  const payment = target.monthlyPayment ?? 0;
  let balance = target.amount;
  let savings = saved;
  for (let month = 1; month <= MAX_MONTHS; month++) {
    balance = Math.max(0, balance * (1 + monthlyRate) - payment);
    savings = savings * (1 + savingsRate) + monthlyNet;
    if (savings >= balance) {
      return { ...base, months: month, date: dateInMonths(month), payoffBalance: balance };
    }
  }
  return base;
}

/** First-month interest accrual on the loan balance; 0 for savings goals or rate-free loans. */
export function loanMonthlyInterest(target: Target): number {
  if (target.type !== 'LOAN_PAYOFF' || !target.interestRate) {
    return 0;
  }
  return target.amount * (target.interestRate / 100 / 12);
}

function dateInMonths(months: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + Math.round(months * AVG_DAYS_PER_MONTH));
  return date;
}

interface TargetForm {
  name: string;
  type: TargetType;
  amount: number | null;
  interestRate: number | null;
  monthlyPayment: number | null;
  savingsApy: number | null;
}

@Component({
  selector: 'app-target-page',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, FormsModule, Icon, Modal, Pager],
  templateUrl: './target-page.html',
  styleUrl: './target-page.scss',
})
export class TargetPage {
  private readonly api = inject(FinanceApiService);

  readonly targets = signal<Target[]>([]);
  readonly paging = new Paging(this.targets, 'pf.targets-size');
  readonly summary = signal<DashboardSummary | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly formOpen = signal(false);
  readonly editing = signal<Target | null>(null);
  readonly saving = signal(false);
  readonly confirmingDelete = signal<number | null>(null);

  form: TargetForm = emptyForm();

  readonly saved = computed(() => this.summary()?.totalSavings ?? 0);
  readonly monthlyNet = computed(() => {
    const s = this.summary();
    return s ? s.totalIncome - s.totalExpenses : 0;
  });

  readonly projections = computed(() => {
    const saved = this.saved();
    const net = this.monthlyNet();
    return new Map(this.targets().map((t) => [t.id, projectTarget(t, saved, net)]));
  });

  constructor() {
    this.load();
  }

  projection(target: Target): TargetProjection {
    return this.projections().get(target.id)!;
  }

  monthlyInterest(target: Target): number {
    return loanMonthlyInterest(target);
  }

  monthsLabel(projection: TargetProjection): string {
    if (projection.months === null) {
      return '';
    }
    const rounded = Math.max(1, Math.round(projection.months));
    return `~${rounded} ${rounded === 1 ? 'month' : 'months'}`;
  }

  openCreate(): void {
    this.editing.set(null);
    this.form = emptyForm();
    this.formOpen.set(true);
  }

  openEdit(target: Target): void {
    this.editing.set(target);
    this.form = {
      name: target.name,
      type: target.type,
      amount: target.amount,
      interestRate: target.interestRate,
      monthlyPayment: target.monthlyPayment,
      savingsApy: target.savingsApy,
    };
    this.formOpen.set(true);
    this.confirmingDelete.set(null);
  }

  closeForm(): void {
    this.formOpen.set(false);
  }

  formValid(): boolean {
    const base = this.form.name.trim().length > 0 && this.form.amount !== null && this.form.amount > 0;
    if (this.form.type === 'SAVINGS') {
      return base;
    }
    return (
      base &&
      this.form.interestRate !== null &&
      this.form.interestRate >= 0 &&
      this.form.monthlyPayment !== null &&
      this.form.monthlyPayment > 0
    );
  }

  save(): void {
    if (!this.formValid() || this.saving()) {
      return;
    }
    const request: TargetRequest = {
      name: this.form.name.trim(),
      type: this.form.type,
      amount: this.form.amount!,
      interestRate: this.form.type === 'LOAN_PAYOFF' ? this.form.interestRate : null,
      monthlyPayment: this.form.type === 'LOAN_PAYOFF' ? this.form.monthlyPayment : null,
      savingsApy: this.form.savingsApy,
    };
    this.saving.set(true);
    this.error.set(null);
    const editing = this.editing();
    const call = editing ? this.api.updateTarget(editing.id, request) : this.api.createTarget(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not save the target.'));
      },
    });
  }

  requestDelete(target: Target): void {
    if (this.confirmingDelete() !== target.id) {
      this.confirmingDelete.set(target.id);
      return;
    }
    this.confirmingDelete.set(null);
    this.api.deleteTarget(target.id).subscribe({
      next: () => this.load(),
      error: (error: unknown) =>
        this.error.set(apiErrorMessage(error, 'Could not delete the target.')),
    });
  }

  cancelDelete(): void {
    this.confirmingDelete.set(null);
  }

  private load(): void {
    this.loading.set(true);
    forkJoin({ targets: this.api.targets(), summary: this.api.dashboard() }).subscribe({
      next: ({ targets, summary }) => {
        this.targets.set(targets);
        this.summary.set(summary);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Could not load targets.'));
        this.loading.set(false);
      },
    });
  }
}

function emptyForm(): TargetForm {
  return { name: '', type: 'SAVINGS', amount: null, interestRate: null, monthlyPayment: null, savingsApy: null };
}
