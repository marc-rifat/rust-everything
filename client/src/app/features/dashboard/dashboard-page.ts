import { CurrencyPipe, formatDate } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { FinanceApiService } from '../../core/finance-api.service';
import { DashboardSummary, SavingsPoint } from '../../core/models';
import { CHART_PALETTE, ChartComponent } from '../../shared/chart';
import { Icon } from '../../shared/icons';

@Component({
  selector: 'app-dashboard-page',
  imports: [CurrencyPipe, ChartComponent, Icon],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
})
export class DashboardPage {
  private readonly api = inject(FinanceApiService);

  protected readonly palette = CHART_PALETTE;

  readonly summary = signal<DashboardSummary | null>(null);
  readonly history = signal<SavingsPoint[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly expenseTotal = computed(() => this.summary()?.totalExpenses ?? 0);

  readonly expenseLabels = computed(() => (this.summary()?.expenseByCategory ?? []).map((c) => c.category));
  readonly expenseValues = computed(() => (this.summary()?.expenseByCategory ?? []).map((c) => c.total));
  readonly incomeLabels = computed(() => (this.summary()?.incomeByCategory ?? []).map((c) => c.category));
  readonly incomeValues = computed(() => (this.summary()?.incomeByCategory ?? []).map((c) => c.total));

  readonly labelChartLabels = computed(() => (this.summary()?.labelTotals ?? []).map((l) => l.label));
  readonly labelChartValues = computed(() => (this.summary()?.labelTotals ?? []).map((l) => l.total));
  readonly labelChartColors = computed(() => (this.summary()?.labelTotals ?? []).map((l) => l.color));
  readonly labelChartTotal = computed(() =>
    (this.summary()?.labelTotals ?? []).reduce((sum, l) => sum + l.total, 0),
  );

  /** Snapshots plus a point for right now, so the line always reaches today. */
  readonly historyPoints = computed<SavingsPoint[]>(() => {
    const points = this.history();
    const s = this.summary();
    if (points.length === 0 || !s) {
      return points;
    }
    return [...points, { at: new Date().toISOString(), total: s.totalSavings }];
  });
  readonly historyLabels = computed(() =>
    this.historyPoints().map((p) => formatDate(p.at, 'MMM d', 'en-US')),
  );
  readonly historyValues = computed(() => this.historyPoints().map((p) => p.total));
  readonly historyTimes = computed(() => this.historyPoints().map((p) => new Date(p.at).getTime()));

  /** A line needs at least two recorded balance changes to span any time. */
  readonly hasSavingsTrend = computed(() => this.history().length >= 2);

  constructor() {
    this.load();
  }

  percentOfExpenses(total: number): string {
    const all = this.expenseTotal();
    return all > 0 ? `${((total / all) * 100).toFixed(1)}%` : '0%';
  }

  percentOfIncome(total: number): string {
    const all = this.summary()?.totalIncome ?? 0;
    return all > 0 ? `${((total / all) * 100).toFixed(1)}%` : '0%';
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({ summary: this.api.dashboard(), history: this.api.savingsHistory() }).subscribe({
      next: ({ summary, history }) => {
        this.summary.set(summary);
        this.history.set(history);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Could not load the dashboard.'));
        this.loading.set(false);
      },
    });
  }
}
