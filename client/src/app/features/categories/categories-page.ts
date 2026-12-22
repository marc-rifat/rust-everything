import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { FinanceApiService } from '../../core/finance-api.service';
import { Category, CategoryType } from '../../core/models';
import { Icon } from '../../shared/icons';

@Component({
  selector: 'app-categories-page',
  imports: [FormsModule, Icon, NgTemplateOutlet],
  templateUrl: './categories-page.html',
  styleUrl: './categories-page.scss',
})
export class CategoriesPage {
  private readonly api = inject(FinanceApiService);

  readonly categories = signal<Category[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly incomeCategories = computed(() => this.categories().filter((c) => c.type === 'INCOME'));
  readonly expenseCategories = computed(() => this.categories().filter((c) => c.type === 'EXPENSE'));

  readonly saving = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly confirmingDelete = signal<number | null>(null);

  newName = '';
  newType: CategoryType = 'EXPENSE';
  editName = '';

  constructor() {
    this.load();
  }

  add(): void {
    const name = this.newName.trim();
    if (!name || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api.createCategory({ name, type: this.newType }).subscribe({
      next: () => {
        this.saving.set(false);
        this.newName = '';
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not create the category.'));
      },
    });
  }

  startEdit(category: Category): void {
    this.editingId.set(category.id);
    this.editName = category.name;
    this.confirmingDelete.set(null);
  }

  cancelEdit(): void {
    this.editingId.set(null);
  }

  saveEdit(category: Category): void {
    const name = this.editName.trim();
    if (!name) {
      return;
    }
    this.api.updateCategory(category.id, { name, type: category.type }).subscribe({
      next: () => {
        this.editingId.set(null);
        this.load();
      },
      error: (error: unknown) =>
        this.error.set(apiErrorMessage(error, 'Could not rename the category.')),
    });
  }

  requestDelete(category: Category): void {
    if (this.confirmingDelete() !== category.id) {
      this.confirmingDelete.set(category.id);
      return;
    }
    this.confirmingDelete.set(null);
    this.api.deleteCategory(category.id).subscribe({
      next: () => this.load(),
      error: (error: unknown) =>
        this.error.set(apiErrorMessage(error, 'Could not delete the category.')),
    });
  }

  cancelDelete(): void {
    this.confirmingDelete.set(null);
  }

  private load(): void {
    this.loading.set(true);
    this.api.categories().subscribe({
      next: (categories) => {
        this.categories.set(categories);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Could not load categories.'));
        this.loading.set(false);
      },
    });
  }
}
