import { Component, Signal, WritableSignal, computed, input, signal } from '@angular/core';
import { Icon } from './icons';

export const PAGE_SIZES = [10, 25, 50];

function storedSize(storageKey: string): number {
  const size = Number(localStorage.getItem(storageKey));
  return PAGE_SIZES.includes(size) ? size : PAGE_SIZES[0];
}

export class Paging<T> {
  private readonly requested = signal(0);
  private readonly chosenSize: WritableSignal<number>;

  readonly size: Signal<number>;
  readonly total = computed(() => this.rows().length);
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.size())));
  readonly page = computed(() => Math.min(this.requested(), this.pageCount() - 1));
  readonly items = computed(() => {
    const start = this.page() * this.size();
    return this.rows().slice(start, start + this.size());
  });

  constructor(
    private readonly rows: Signal<T[]>,
    private readonly storageKey: string,
  ) {
    this.chosenSize = signal(storedSize(storageKey));
    this.size = this.chosenSize.asReadonly();
  }

  goTo(page: number): void {
    this.requested.set(Math.max(0, Math.min(page, this.pageCount() - 1)));
  }

  setSize(size: number): void {
    this.chosenSize.set(size);
    localStorage.setItem(this.storageKey, String(size));
    this.requested.set(0);
  }
}

@Component({
  selector: 'app-pager',
  imports: [Icon],
  template: `
    @let p = paging();
    @if (p.total() > sizes[0]) {
      <div class="pager">
        <div class="pager-nav">
          @if (p.pageCount() > 1) {
            <button type="button" class="btn btn-ghost" [disabled]="p.page() === 0" (click)="p.goTo(p.page() - 1)">
              <app-icon name="up" [size]="14" style="transform: rotate(-90deg)" /> Previous
            </button>
            <button type="button" class="btn btn-ghost" [disabled]="p.page() >= p.pageCount() - 1"
                    (click)="p.goTo(p.page() + 1)">
              Next <app-icon name="up" [size]="14" style="transform: rotate(90deg)" />
            </button>
          }
          <span class="pager-status">Page {{ p.page() + 1 }} of {{ p.pageCount() }} · {{ p.total() }} {{ noun() }}</span>
        </div>
        <label class="pager-size">
          Per page
          <select class="select" (change)="p.setSize(+$any($event.target).value)">
            @for (size of sizes; track size) {
              <option [value]="size" [selected]="size === p.size()">{{ size }}</option>
            }
          </select>
        </label>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .pager {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 0;
      border-top: 1px solid var(--line);
    }

    .pager-nav {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .pager-status,
    .pager-size {
      font-size: 12.5px;
      color: var(--ink-3);
    }

    .pager-size {
      display: flex;
      align-items: center;
      gap: 8px;

      .select {
        width: auto;
        padding: 5px 28px 5px 10px;
        font-size: 13px;
      }
    }

    @media (pointer: coarse), (max-width: 860px) {
      .pager-size .select {
        font-size: 16px;
      }
    }

    @media (max-width: 560px) {
      .pager,
      .pager-nav {
        flex-wrap: wrap;
      }
    }
  `,
})
export class Pager {
  readonly paging = input.required<Paging<unknown>>();
  readonly noun = input.required<string>();
  protected readonly sizes = PAGE_SIZES;
}
