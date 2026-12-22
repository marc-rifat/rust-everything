import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import type { ChartConfiguration, TooltipItem } from 'chart.js';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { ThemeService } from '../core/theme.service';

Chart.register(ArcElement, BarController, BarElement, CategoryScale, DoughnutController,
  Filler, LineController, LineElement, LinearScale, PointElement, Tooltip);

export const CHART_PALETTE = [
  '#0e7259',
  '#3d7ba3',
  '#c78f3d',
  '#9a5a50',
  '#6b8455',
  '#49707f',
  '#8b8bab',
  '#b0432d',
  '#a58a63',
  '#5c5c66',
];

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const dateFull = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const timeShort = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});
const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const moneyCompact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

@Component({
  selector: 'app-chart',
  template: '<canvas #cv></canvas>',
  styles: ':host { display: block; position: relative; } canvas { max-width: 100%; }',
})
export class ChartComponent {
  readonly type = input.required<'doughnut' | 'bar' | 'line'>();
  readonly labels = input.required<string[]>();
  readonly values = input.required<number[]>();
  /** Per-slice colors; defaults to CHART_PALETTE. */
  readonly colors = input<string[] | null>(null);
  /** Line only: epoch-ms per value — spaces points by real elapsed time. */
  readonly times = input<number[] | null>(null);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly themeService = inject(ThemeService);
  private chart?: Chart;

  constructor() {
    afterRenderEffect(() => {
      const labels = this.labels();
      const values = this.values();
      const type = this.type();
      const colors = this.colors();
      const times = this.times();
      const timeScaled = type === 'line' && times !== null && times.length === values.length;
      // Under two days of history, date-only ticks would all read the same;
      // label with times so a burst of edits is visibly minutes, not months.
      const shortSpan = timeScaled && Math.max(...times) - Math.min(...times) < TWO_DAYS_MS;
      const tickFormat = shortSpan ? timeShort : dateShort;
      const titleFormat = shortSpan ? timeShort : dateFull;
      this.themeService.theme(); // rebuild the chart whenever the theme flips

      const css = getComputedStyle(document.documentElement);
      const accent = css.getPropertyValue('--accent').trim() || '#0e7259';
      const surface = css.getPropertyValue('--surface').trim() || '#ffffff';
      const gridColor = css.getPropertyValue('--line').trim() || '#eeeee9';
      const tickColor = css.getPropertyValue('--ink-3').trim() || '#9a9aa2';
      const labelColor = css.getPropertyValue('--ink-2').trim() || '#55555c';
      const tooltipBg = css.getPropertyValue('--tooltip-bg').trim() || '#1d1d20';

      this.chart?.destroy();
      // Mixed number[] / {x,y}[] data defeats Chart.js's config-type inference,
      // so the per-type options (cutout, indexAxis, scales) are checked here as
      // a plain object and cast once.
      const config = {
        type,
        data: {
          labels,
          datasets: [
            type === 'line'
              ? {
                  data: timeScaled ? values.map((v, i) => ({ x: times[i], y: v })) : values,
                  borderColor: accent,
                  backgroundColor: `color-mix(in srgb, ${accent} 14%, transparent)`,
                  fill: true,
                  // Monotone cubic: smooth but never overshoots between
                  // points, so sparse or uneven history can't draw fake dips.
                  cubicInterpolationMode: 'monotone' as const,
                  pointRadius: values.length > 40 ? 0 : 3,
                  pointBackgroundColor: accent,
                  borderWidth: 2,
                }
              : {
                  data: values,
                  backgroundColor: colors ?? CHART_PALETTE.slice(0, Math.max(values.length, 1)),
                  borderColor: surface,
                  borderWidth: type === 'doughnut' ? 2 : 0,
                  borderRadius: type === 'bar' ? 6 : 0,
                  maxBarThickness: 26,
                },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: type === 'doughnut' ? '68%' : undefined,
          indexAxis: type === 'bar' ? 'y' : 'x',
          plugins: {
            tooltip: {
              backgroundColor: tooltipBg,
              padding: 12,
              cornerRadius: 8,
              displayColors: false,
              titleFont: { family: 'Outfit', weight: 600 },
              bodyFont: { family: 'JetBrains Mono' },
              callbacks: {
                // ctx.raw is the original datum ({x,y} on time-scaled lines);
                // ctx.parsed maps to different axes for doughnut vs horizontal bar.
                label: (ctx: TooltipItem<'doughnut' | 'bar' | 'line'>) =>
                  money.format(
                    typeof ctx.raw === 'object' && ctx.raw !== null
                      ? (ctx.raw as { y: number }).y
                      : Number(ctx.raw),
                  ),
                ...(timeScaled
                  ? { title: (items: TooltipItem<'line'>[]) => titleFormat.format(new Date(Number(items[0].parsed.x))) }
                  : {}),
              },
            },
          },
          scales:
            type === 'line'
              ? {
                  x: {
                    // Linear over epoch ms: point spacing reflects real elapsed
                    // time, so a burst of same-day edits stays a burst.
                    type: timeScaled ? ('linear' as const) : ('category' as const),
                    ...(timeScaled ? { min: Math.min(...times), max: Math.max(...times) } : {}),
                    grid: { display: false },
                    border: { display: false },
                    ticks: {
                      font: { family: 'Outfit', size: 12 },
                      color: tickColor,
                      maxTicksLimit: 8,
                      maxRotation: 0,
                      ...(timeScaled
                        ? { callback: (value: number | string) => tickFormat.format(new Date(Number(value))) }
                        : {}),
                    },
                  },
                  y: {
                    grid: { color: gridColor },
                    border: { display: false },
                    ticks: {
                      font: { family: 'JetBrains Mono', size: 11 },
                      color: tickColor,
                      callback: (value: number | string) => moneyCompact.format(Number(value)),
                      maxTicksLimit: 6,
                    },
                  },
                }
              : type === 'bar'
              ? {
                  x: {
                    grid: { color: gridColor },
                    border: { display: false },
                    ticks: {
                      font: { family: 'JetBrains Mono', size: 11 },
                      color: tickColor,
                      callback: (value: number | string) => moneyCompact.format(Number(value)),
                      maxTicksLimit: 5,
                    },
                  },
                  y: {
                    grid: { display: false },
                    border: { display: false },
                    ticks: { font: { family: 'Outfit', size: 13, weight: 500 }, color: labelColor },
                  },
                }
              : undefined,
        },
      };
      this.chart = new Chart(this.canvas().nativeElement, config as ChartConfiguration);
    });

    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }
}
