import type { SketchSheetPorts } from './sketch-sheet.ports';

/**
 * The bar under the drawing on a phone: one row, of tools until Fittings, Size or More opens in their place. Which one is
 * open is kept here and nowhere else; sketch-phone.css shows it by the sheet's `data-bar`. A button with `data-bar-show`
 * opens what it names, and again, or with nothing named, brings the tools back. A desk has room for all of it at once and
 * shows none of these buttons.
 */
export type BarRow = '' | 'fittings' | 'size' | 'more';
export interface SketchBarPorts {
  readonly root: HTMLElement;
  readonly lifetime: Pick<SketchSheetPorts['lifetime'], 'listen'>;
  /** A row is about to open: what else has the bar, what is picked, makes way. */
  opening(): void;
}

export function createSketchBar({ root, lifetime, opening }: SketchBarPorts) {
  let row: BarRow = '';
  const openers = [...root.querySelectorAll<HTMLElement>('[data-bar-show][aria-expanded]')], cards = root.querySelector<HTMLElement>('.sk-kit')!;

  function show(next: BarRow) {
    if (next === row) return;
    if (next) opening();
    row = next;
    root.dataset.bar = row;
    for (const b of openers) b.setAttribute('aria-expanded', String(b.dataset.barShow === row));
  }
  // A press anywhere else puts the fittings away, and does what it does there.
  lifetime.listen(root, 'pointerdown', (e: Event) => {
    const at = e.target as HTMLElement;
    if (row === 'fittings' && !cards.contains(at) && !at.closest('[data-bar-show]')) show('');
  }, { capture: true });

  return {
    /** A click on what opens or closes a row. One of More's own closes it and is still to be done. */
    click(target: HTMLElement): boolean {
      const to = target.closest<HTMLElement>('[data-bar-show]')?.dataset.barShow as BarRow | undefined;
      if (to !== undefined) { show(to === row ? '' : to); return true; }
      if (target.closest('.sk-more button')) show('');
      return false;
    },
    /** The tools again; whether a row was open. */
    shut(): boolean { const was = !!row; show(''); return was; },
  };
}
