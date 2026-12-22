import { DatePipe, formatDate } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { FinanceApiService } from '../../core/finance-api.service';
import { ActivityFeed, AuditLog } from '../../core/models';
import { Icon } from '../../shared/icons';

const ENTITY_LABELS: Record<string, string> = {
  ACCOUNT: 'account',
  ENTRY: 'entry',
  CATEGORY: 'category',
  LABEL: 'label',
  CURRENCY: 'currency',
  TARGET: 'target',
  USER: 'account',
  SESSION: 'session',
};

interface DayGroup {
  day: string;
  items: AuditLog[];
}

const SIZE_KEY = 'pf.activity-size';
const SIZE_OPTIONS = [10, 25, 50];

function storedPageSize(): number {
  const size = Number(localStorage.getItem(SIZE_KEY));
  return SIZE_OPTIONS.includes(size) ? size : SIZE_OPTIONS[0];
}

@Component({
  selector: 'app-activity-page',
  imports: [DatePipe, Icon],
  templateUrl: './activity-page.html',
  styleUrl: './activity-page.scss',
})
export class ActivityPage {
  private readonly api = inject(FinanceApiService);

  readonly feed = signal<ActivityFeed | null>(null);
  readonly pageSize = signal(storedPageSize());
  protected readonly sizeOptions = SIZE_OPTIONS;
  readonly entries = computed(() => this.feed()?.items ?? []);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  /** Newest first, grouped under one header per calendar day. */
  readonly dayGroups = computed<DayGroup[]>(() => {
    const groups: DayGroup[] = [];
    for (const entry of this.entries()) {
      const day = formatDate(entry.at, 'EEEE, MMMM d, y', 'en-US');
      const last = groups[groups.length - 1];
      if (last && last.day === day) {
        last.items.push(entry);
      } else {
        groups.push({ day, items: [entry] });
      }
    }
    return groups;
  });

  entityLabel(entry: AuditLog): string {
    return ENTITY_LABELS[entry.entityType] ?? entry.entityType.toLowerCase();
  }

  constructor() {
    this.load(0);
  }

  setPageSize(size: number): void {
    this.pageSize.set(size);
    localStorage.setItem(SIZE_KEY, String(size));
    this.load(0);
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.activity(page, this.pageSize()).subscribe({
      next: (feed) => {
        this.feed.set(feed);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Could not load the activity log.'));
        this.loading.set(false);
      },
    });
  }
}
