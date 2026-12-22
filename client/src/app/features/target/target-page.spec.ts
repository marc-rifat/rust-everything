import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { FinanceApiService } from '../../core/finance-api.service';
import { DashboardSummary, Target } from '../../core/models';
import { TargetPage, projectTarget } from './target-page';

function summary(overrides: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    totalIncome: 20000,
    totalExpenses: 8000,
    netSavings: 12000,
    totalSavings: 200000,
    expenseByCategory: [],
    incomeByCategory: [],
    labelTotals: [],
    ...overrides,
  };
}

function target(overrides: Partial<Target>): Target {
  return {
    id: 1,
    name: 'Goal',
    type: 'SAVINGS',
    amount: 260000,
    interestRate: null,
    monthlyPayment: null,
    savingsApy: null,
    ...overrides,
  };
}

describe('projectTarget', () => {
  it('projects a savings goal from the monthly net', () => {
    // gap 60,000 at 12,000/month -> 5 months
    const p = projectTarget(target({}), 200000, 12000);
    expect(p.reached).toBe(false);
    expect(p.months).toBeCloseTo(5, 5);
    expect(p.progressPct).toBeCloseTo((200000 / 260000) * 100, 3);
    const daysAhead = (p.date!.getTime() - Date.now()) / 86_400_000;
    expect(daysAhead).toBeGreaterThan(140);
    expect(daysAhead).toBeLessThan(165);
  });

  it('reports a reached goal with full progress', () => {
    const p = projectTarget(target({ amount: 150000 }), 200000, 12000);
    expect(p.reached).toBe(true);
    expect(p.months).toBeNull();
    expect(p.progressPct).toBe(100);
  });

  it('cannot project a savings goal without a positive pace', () => {
    const p = projectTarget(target({}), 200000, 0);
    expect(p.months).toBeNull();
    expect(p.date).toBeNull();
  });

  it('amortizes a loan and finds the crossover month', () => {
    // 250k @ 6% APR, 3k payment; savings 200k growing 15k/month.
    // Month 3: savings 245,000 >= balance ~244,724 -> crossover.
    const loan = target({ type: 'LOAN_PAYOFF', amount: 250000, interestRate: 6, monthlyPayment: 3000 });
    const p = projectTarget(loan, 200000, 15000);
    expect(p.reached).toBe(false);
    expect(p.months).toBe(3);
    expect(p.payoffBalance).toBeGreaterThan(244000);
    expect(p.payoffBalance).toBeLessThan(245000);
  });

  it('a loan that amortizes to zero is reachable even with zero net savings', () => {
    const loan = target({ type: 'LOAN_PAYOFF', amount: 10000, interestRate: 0, monthlyPayment: 1000 });
    const p = projectTarget(loan, 0, 0);
    expect(p.months).toBe(10); // balance hits 0 after 10 payments; savings 0 >= 0
    expect(p.payoffBalance).toBe(0);
  });

  it('a savings APY compounds monthly toward a savings goal', () => {
    // 200k at 1%/month plus 12k deposits: m3 = 242,421.40, m4 = 256,845.61.
    // A 250k goal takes ~4.17 flat months but only 4 simulated months with APY.
    const flat = projectTarget(target({ amount: 250000 }), 200000, 12000);
    const withApy = projectTarget(target({ amount: 250000, savingsApy: 12 }), 200000, 12000);
    expect(flat.months!).toBeCloseTo(50000 / 12000, 5);
    expect(withApy.months).toBe(4);
  });

  it('a savings APY moves a loan crossover earlier', () => {
    // Real mortgage case: flat pace crosses at month 23; 3% APY on the
    // savings pool pulls the crossover to month 22.
    const loan = (savingsApy: number | null) =>
      target({
        type: 'LOAN_PAYOFF',
        amount: 579041.91,
        interestRate: 4.875,
        monthlyPayment: 3287.97,
        savingsApy,
      });
    expect(projectTarget(loan(null), 207216.67, 15350.01).months).toBe(23);
    expect(projectTarget(loan(3), 207216.67, 15350.01).months).toBe(22);
  });

  it('an underwater loan with no savings pace is unreachable', () => {
    // payment does not even cover interest, savings never grow
    const loan = target({ type: 'LOAN_PAYOFF', amount: 100000, interestRate: 12, monthlyPayment: 500 });
    const p = projectTarget(loan, 0, 0);
    expect(p.months).toBeNull();
    expect(p.date).toBeNull();
    expect(p.underpaying).toBe(true);
  });

  it('flags a payment below the monthly interest, even when savings already cover the balance', () => {
    // 20k @ 20% accrues ~333/month; a 100 payment never amortizes it.
    const loan = target({ type: 'LOAN_PAYOFF', amount: 20000, interestRate: 20, monthlyPayment: 100 });
    const p = projectTarget(loan, 70100, 5000);
    expect(p.reached).toBe(true);
    expect(p.underpaying).toBe(true);
  });

  it('an underpaying loan gets no payoff projection, even if savings would eventually cross', () => {
    const loan = target({ type: 'LOAN_PAYOFF', amount: 100000, interestRate: 20, monthlyPayment: 100 });
    const p = projectTarget(loan, 70100, 7000);
    expect(p.underpaying).toBe(true);
    expect(p.months).toBeNull();
    expect(p.date).toBeNull();
    expect(p.payoffBalance).toBeNull();
  });

  it('does not flag a loan whose payment covers the interest', () => {
    const loan = target({ type: 'LOAN_PAYOFF', amount: 250000, interestRate: 6, monthlyPayment: 3000 });
    expect(projectTarget(loan, 200000, 15000).underpaying).toBe(false);
    expect(projectTarget(target({}), 200000, 12000).underpaying).toBe(false);
  });
});

describe('TargetPage', () => {
  function createPage(targets: Target[]): TargetPage {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FinanceApiService,
          useValue: {
            targets: () => of(targets),
            dashboard: () => of(summary()),
          },
        },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new TargetPage());
    TestBed.tick();
    return page;
  }

  it('loads targets with a projection each', () => {
    const page = createPage([target({ id: 1 }), target({ id: 2, amount: 100000 })]);
    expect(page.targets().length).toBe(2);
    expect(page.projection(page.targets()[0]).months).toBeCloseTo(5, 5);
    expect(page.projection(page.targets()[1]).reached).toBe(true);
    expect(page.monthlyNet()).toBe(12000);
  });

  it('validates the form per type', () => {
    const page = createPage([]);
    page.openCreate();
    page.form.name = 'Car loan';
    page.form.amount = 30000;
    expect(page.formValid()).toBe(true); // SAVINGS needs only name + amount

    page.form.type = 'LOAN_PAYOFF';
    expect(page.formValid()).toBe(false); // loan needs rate + payment
    page.form.interestRate = 7.1;
    page.form.monthlyPayment = 450;
    expect(page.formValid()).toBe(true);
  });
});
