/** One row of choice buttons in the Size panel, as the door-hang rows are drawn. */
export const choiceRow = (name: string, label: string) =>
  `<div class="door-hang" role="group" aria-label="${label}" data-${name}-row hidden><span>${label}</span><div class="door-hang-seg"></div></div>`;

/** Shows a row's choices with the chosen one pressed; a row with one choice or none is hidden. */
export function syncChoiceRow(group: HTMLElement, attribute: string, values: readonly string[], labels: Readonly<Record<string, string>>, chosen: string) {
  group.hidden = values.length < 2;
  if (group.hidden) return;
  const seg = group.querySelector<HTMLElement>('.door-hang-seg')!, key = values.join();
  if (seg.dataset.choices !== key) {
    seg.dataset.choices = key;
    seg.innerHTML = values.map(v => `<button type="button" data-${attribute}="${v}">${labels[v]}</button>`).join('');
  }
  for (const button of seg.querySelectorAll<HTMLButtonElement>('button')) {
    const on = button.getAttribute(`data-${attribute}`) === chosen;
    button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on));
  }
}
