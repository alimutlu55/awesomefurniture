/** What a group of value buttons shows: the values offered, their labels, the group's title and whether nothing can be chosen. */
export interface ValueButtons {
  readonly values: readonly number[];
  readonly labels: readonly string[];
  readonly title: string;
  readonly disabled: boolean;
}

/**
 * A business's list of values as a `door-hang-seg` row of buttons (B76), shared by the kitchen construction fields and the
 * wardrobe's thickness fields: rebuilt only when the values or their labels change (a new length unit relabels them),
 * each carrying its value in `data-<attribute>`, the piece's own `value` marked chosen (`on`, `aria-pressed`).
 */
export function syncValueButtons(group: HTMLElement, { values, labels, title, disabled }: ValueButtons, value: number, attribute: string) {
  const seg = group.querySelector<HTMLElement>('.door-hang-seg')!, key = values.join() + '|' + labels.join();
  if (seg.dataset.choices !== key) {
    seg.dataset.choices = key;
    seg.innerHTML = values.map((v, i) => `<button type="button" data-${attribute}="${v}">${labels[i]}</button>`).join('');
  }
  group.title = title;
  for (const button of seg.querySelectorAll<HTMLButtonElement>(`[data-${attribute}]`)) {
    const on = Math.abs(Number(button.getAttribute(`data-${attribute}`)) - value) < 1e-9;
    button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on)); button.disabled = disabled;
  }
}
