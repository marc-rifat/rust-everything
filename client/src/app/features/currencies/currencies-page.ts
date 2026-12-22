import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { FinanceApiService } from '../../core/finance-api.service';
import { Currency } from '../../core/models';
import { Icon } from '../../shared/icons';

@Component({
  selector: 'app-currencies-page',
  imports: [FormsModule, Icon],
  templateUrl: './currencies-page.html',
  styleUrl: './currencies-page.scss',
})
export class CurrenciesPage {
  private readonly api = inject(FinanceApiService);

  readonly currencies = signal<Currency[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly saving = signal(false);
  readonly confirmingDelete = signal<number | null>(null);

  newCode = '';

  constructor() {
    this.load();
  }

  codeValid(): boolean {
    return /^[A-Za-z]{3}$/.test(this.newCode.trim());
  }

  add(): void {
    if (!this.codeValid() || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api.createCurrency({ code: this.newCode.trim().toUpperCase() }).subscribe({
      next: () => {
        this.saving.set(false);
        this.newCode = '';
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not add the currency.'));
      },
    });
  }

  requestDelete(currency: Currency): void {
    if (this.confirmingDelete() !== currency.id) {
      this.confirmingDelete.set(currency.id);
      return;
    }
    this.confirmingDelete.set(null);
    this.api.deleteCurrency(currency.id).subscribe({
      next: () => this.load(),
      error: (error: unknown) =>
        this.error.set(apiErrorMessage(error, 'Could not delete the currency.')),
    });
  }

  cancelDelete(): void {
    this.confirmingDelete.set(null);
  }

  private load(): void {
    this.loading.set(true);
    this.api.currencies().subscribe({
      next: (currencies) => {
        this.currencies.set(currencies);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Could not load currencies.'));
        this.loading.set(false);
      },
    });
  }
}
