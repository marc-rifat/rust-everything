import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { FinanceApiService } from '../../core/finance-api.service';
import { LABEL_COLORS, Label } from '../../core/models';
import { Icon } from '../../shared/icons';

@Component({
  selector: 'app-labels-page',
  imports: [FormsModule, Icon],
  templateUrl: './labels-page.html',
  styleUrl: './labels-page.scss',
})
export class LabelsPage {
  private readonly api = inject(FinanceApiService);

  protected readonly colors = LABEL_COLORS;

  readonly labels = signal<Label[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly saving = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly confirmingDelete = signal<number | null>(null);

  newName = '';
  newColor = LABEL_COLORS[0];
  editName = '';
  editColor = LABEL_COLORS[0];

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
    this.api.createLabel({ name, color: this.newColor }).subscribe({
      next: () => {
        this.saving.set(false);
        this.newName = '';
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not create the label.'));
      },
    });
  }

  startEdit(label: Label): void {
    this.editingId.set(label.id);
    this.editName = label.name;
    this.editColor = label.color;
    this.confirmingDelete.set(null);
  }

  cancelEdit(): void {
    this.editingId.set(null);
  }

  saveEdit(label: Label): void {
    const name = this.editName.trim();
    if (!name) {
      return;
    }
    this.api.updateLabel(label.id, { name, color: this.editColor }).subscribe({
      next: () => {
        this.editingId.set(null);
        this.load();
      },
      error: (error: unknown) =>
        this.error.set(apiErrorMessage(error, 'Could not update the label.')),
    });
  }

  requestDelete(label: Label): void {
    if (this.confirmingDelete() !== label.id) {
      this.confirmingDelete.set(label.id);
      return;
    }
    this.confirmingDelete.set(null);
    this.api.deleteLabel(label.id).subscribe({
      next: () => this.load(),
      error: (error: unknown) =>
        this.error.set(apiErrorMessage(error, 'Could not delete the label.')),
    });
  }

  cancelDelete(): void {
    this.confirmingDelete.set(null);
  }

  private load(): void {
    this.loading.set(true);
    this.api.labels().subscribe({
      next: (labels) => {
        this.labels.set(labels);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Could not load labels.'));
        this.loading.set(false);
      },
    });
  }
}
