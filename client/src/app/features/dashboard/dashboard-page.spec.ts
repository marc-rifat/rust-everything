import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { FinanceApiService } from '../../core/finance-api.service';
import { DashboardSummary, SavingsPoint } from '../../core/models';
import { DashboardPage } from './dashboard-page';

const SUMMARY: DashboardSummary = {
  totalIncome: 6030,
  totalExpenses: 3079.97,
  netSavings: 2950.03,
  totalSavings: 25099.09,
  expenseByCategory: [
    { category: 'Rent', total: 1800 },
    { category: 'Groceries', total: 653 },
  ],
  incomeByCategory: [{ category: 'Salary', total: 5200 }],
  labelTotals: [
    { label: 'Liquid', color: '#0e7259', total: 28675, accountCount: 3 },
    { label: 'Debt', color: '#b0432d', total: -3732.91, accountCount: 1 },
  ],
};

const HISTORY: SavingsPoint[] = [
  { at: '2026-07-01T10:00:00Z', total: 0 },
  { at: '2026-07-10T10:00:00Z', total: 21000 },
];

describe('DashboardPage', () => {
  let calls: number;
  let page: DashboardPage;

  beforeEach(() => {
    calls = 0;
    const apiStub = {
      dashboard: () => {
        calls++;
        return of(SUMMARY);
      },
      savingsHistory: () => of(HISTORY),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: FinanceApiService, useValue: apiStub }],
    });
    page = TestBed.runInInjectionContext(() => new DashboardPage());
    TestBed.tick();
  });

  it('loads the summary once on start', () => {
    expect(calls).toBe(1);
    expect(page.loading()).toBe(false);
    expect(page.summary()?.totalIncome).toBe(6030);
  });

  it('exposes chart labels and values from the summary', () => {
    expect(page.expenseLabels()).toEqual(['Rent', 'Groceries']);
    expect(page.expenseValues()).toEqual([1800, 653]);
    expect(page.incomeLabels()).toEqual(['Salary']);
    expect(page.incomeValues()).toEqual([5200]);
  });

  it('builds the balances-by-label pie from label totals', () => {
    expect(page.labelChartLabels()).toEqual(['Liquid', 'Debt']);
    expect(page.labelChartValues()).toEqual([28675, -3732.91]);
    expect(page.labelChartColors()).toEqual(['#0e7259', '#b0432d']);
    expect(page.labelChartTotal()).toBeCloseTo(28675 - 3732.91, 2);
  });

  it('computes each category share of total income', () => {
    expect(page.percentOfIncome(5200)).toBe(`${((5200 / 6030) * 100).toFixed(1)}%`);
  });

  it('computes each category share of total expenses', () => {
    expect(page.percentOfExpenses(1800)).toBe(`${((1800 / 3079.97) * 100).toFixed(1)}%`);
  });

  it('charts savings history with a final point for right now', () => {
    const points = page.historyPoints();
    expect(points.length).toBe(3);
    expect(points[0].total).toBe(0);
    expect(points[1].total).toBe(21000);
    expect(points[2].total).toBe(SUMMARY.totalSavings); // synthetic "now" point
    expect(page.historyValues()).toEqual([0, 21000, 25099.09]);
    expect(page.historyLabels()[0]).toBe('Jul 1');
    expect(page.historyTimes().slice(0, 2)).toEqual([
      Date.parse('2026-07-01T10:00:00Z'),
      Date.parse('2026-07-10T10:00:00Z'),
    ]);
  });

  it('reports a savings trend with two or more recorded points', () => {
    expect(page.hasSavingsTrend()).toBe(true);
  });

  it('has no trend right after a reset leaves a single point', () => {
    page.history.set([{ at: '2026-07-16T20:15:00Z', total: 207216.67 }]);
    expect(page.hasSavingsTrend()).toBe(false);
  });
});
