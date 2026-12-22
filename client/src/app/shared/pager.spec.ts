import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Pager, Paging } from './pager';

const KEY = 'pf.test-size';

function numbers(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index + 1);
}

describe('Paging', () => {
  beforeEach(() => localStorage.clear());

  it('shows the first ten rows by default', () => {
    const paging = new Paging(signal(numbers(23)), KEY);
    expect(paging.size()).toBe(10);
    expect(paging.pageCount()).toBe(3);
    expect(paging.items()).toEqual(numbers(10));
  });

  it('moves between pages and ends on a short last page', () => {
    const paging = new Paging(signal(numbers(23)), KEY);
    paging.goTo(2);
    expect(paging.page()).toBe(2);
    expect(paging.items()).toEqual([21, 22, 23]);
  });

  it('falls back to the last page when rows disappear', () => {
    const rows = signal(numbers(21));
    const paging = new Paging(rows, KEY);
    paging.goTo(2);
    rows.set(numbers(20));
    expect(paging.page()).toBe(1);
    expect(paging.items()).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  });

  it('keeps the page when the rows are reloaded', () => {
    const rows = signal(numbers(23));
    const paging = new Paging(rows, KEY);
    paging.goTo(1);
    rows.set(numbers(23));
    expect(paging.page()).toBe(1);
  });

  it('never goes before the first page or past the last', () => {
    const paging = new Paging(signal(numbers(23)), KEY);
    paging.goTo(-1);
    expect(paging.page()).toBe(0);
    paging.goTo(99);
    expect(paging.page()).toBe(2);
  });

  it('has one empty page when there are no rows', () => {
    const paging = new Paging(signal<number[]>([]), KEY);
    expect(paging.pageCount()).toBe(1);
    expect(paging.items()).toEqual([]);
  });

  it('remembers the page size and returns to the first page when it changes', () => {
    const rows = signal(numbers(60));
    const paging = new Paging(rows, KEY);
    paging.goTo(3);
    paging.setSize(25);
    expect(paging.page()).toBe(0);
    expect(paging.items().length).toBe(25);
    expect(new Paging(rows, KEY).size()).toBe(25);
  });

  it('ignores a stored page size that is not offered', () => {
    localStorage.setItem(KEY, '7');
    expect(new Paging(signal(numbers(5)), KEY).size()).toBe(10);
  });
});

describe('Pager', () => {
  beforeEach(() => localStorage.clear());

  function render(count: number) {
    const paging = new Paging(signal(numbers(count)), KEY);
    const fixture = TestBed.createComponent(Pager);
    fixture.componentRef.setInput('paging', paging);
    fixture.componentRef.setInput('noun', 'entries');
    fixture.detectChanges();
    return { paging, fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('stays hidden when everything fits on the smallest page', () => {
    expect(render(10).element.querySelector('.pager')).toBeNull();
  });

  it('shows the position and steps through the pages', () => {
    const { paging, fixture, element } = render(23);
    const status = () => element.querySelector('.pager-status')!.textContent!.trim();
    const [previous, next] = Array.from(element.querySelectorAll<HTMLButtonElement>('.pager-nav button'));
    expect(status()).toBe('Page 1 of 3 · 23 entries');
    expect(previous.disabled).toBe(true);

    next.click();
    fixture.detectChanges();
    expect(status()).toBe('Page 2 of 3 · 23 entries');
    expect(paging.items()[0]).toBe(11);

    next.click();
    fixture.detectChanges();
    expect(next.disabled).toBe(true);
  });

  it('offers the page size but no buttons when one page holds everything', () => {
    const { paging, fixture, element } = render(12);
    const select = element.querySelector<HTMLSelectElement>('.pager-size select')!;
    select.value = '25';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(paging.size()).toBe(25);
    expect(element.querySelector('.pager-nav button')).toBeNull();
    expect(element.querySelector('.pager-status')!.textContent!.trim()).toBe('Page 1 of 1 · 12 entries');
  });
});
