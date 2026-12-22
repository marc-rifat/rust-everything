import { Directive, ElementRef, afterNextRender, inject } from '@angular/core';

@Directive({ selector: 'dialog[appModal]', host: { tabindex: '-1' } })
export class Modal {
  constructor() {
    const dialog = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      dialog.showModal();
      dialog.focus();
    });
  }
}
