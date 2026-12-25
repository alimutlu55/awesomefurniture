/** One row of choice buttons in the Size panel, as the door-hang rows are drawn. `sense`: what its words are meant in (localized-ui.ts). */
export const choiceRow = (name: string, label: string, kind = '', sense = '') =>
  `<div class="door-hang${kind && ' ' + kind}" role="group" aria-label="${label}"${sense && ` data-i18n-sense="${sense}"`} data-${name}-row hidden><span>${label}</span><div class="door-hang-seg"></div></div>`;

/** Shows a row's choices with the chosen one pressed; a row with one choice or none is hidden. `shown`: what else the labels
 * depend on (the length unit), so they are written again when it changes. */
export function syncChoiceRow(group: HTMLElement, attribute: string, values: readonly string[], labels: Readonly<Record<string, string>>, chosen: string, shown = '') {
  group.hidden = values.length < 2;
  if (group.hidden) return;
  const seg = group.querySelector<HTMLElement>('.door-hang-seg')!, key = values.join() + shown;
  if (seg.dataset.choices !== key) {
    seg.dataset.choices = key;
    seg.innerHTML = values.map(v => `<button type="button" data-${attribute}="${v}">${labels[v]}</button>`).join('');
  }
  for (const button of seg.querySelectorAll<HTMLButtonElement>('button')) {
    const on = button.getAttribute(`data-${attribute}`) === chosen;
    button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on));
  }
}

/** Dims the choices the piece cannot take now, with why; pressing one still asks, and is told the reason. */
export function markBlockedChoices(group: HTMLElement, attribute: string, blocked: Readonly<Record<string, string>>) {
  for (const button of group.querySelectorAll<HTMLButtonElement>('button')) {
    const why = blocked[button.getAttribute(`data-${attribute}`)!];
    button.setAttribute('aria-disabled', String(!!why)); button.title = why ?? '';
  }
}
