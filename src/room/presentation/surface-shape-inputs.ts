import { esc } from '../../kit/presentation/editor-format.js';
import type { ShapeField } from './surface-shape-fields';

const input = (f: ShapeField) => `<label class="surface-shape-field bar-setting"><span>${esc(f.label)}</span><span class="size-field">`
  + `<input type="number" inputmode="decimal" step="0.1" data-shape-field="${esc(f.key)}"><small>${esc(f.unit ?? 'cm')}</small></span></label>`;
const folded = (f: ShapeField) => f.fold ? `<details class="surface-shape-fold bar-fold"><summary><b>${esc(f.fold.title)}</b><small>${esc(f.fold.note)}</small></summary>${input(f)}</details>` : '';

/** Keep focused inputs intact across geometry updates. Only furniture has a separate placement row.
 * `of`: whose sizes they are. A fold opens by itself for another part, or when its size comes into use; else a person's own
 * opening and closing stands. */
export function renderShapeInputs(root: HTMLElement, fields: HTMLElement, of: string, list: readonly ShapeField[]) {
  const signature = list.map(f => [f.key,f.label,f.unit,f.fold?.title].join(':')).join();
  if (fields.dataset.keys !== signature) {
    fields.innerHTML = list.filter(f => !f.fold).map(input).join('') + list.map(folded).join('');
    const placement = root.querySelector('.surface-shape-placement');
    const floor = fields.querySelector('[data-shape-field="floor"]')?.closest('label');
    if (placement) placement.replaceChildren(...(floor ? [floor] : []));
    fields.dataset.keys = signature;
    delete fields.dataset.of;
  }
  for (const { key, fold } of list) {
    const box = fold && fields.querySelector<HTMLDetailsElement>(`details:has([data-shape-field="${key}"])`);
    if (!box) continue;
    if (fields.dataset.of !== of) box.open = fold.open;
    else if (fold.open && box.dataset.used !== 'true') box.open = true;
    box.dataset.used = String(fold.open);
  }
  fields.dataset.of = of;
  const active = (root.getRootNode() as Document | ShadowRoot).activeElement;
  for (const f of list) {
    const field = root.querySelector<HTMLInputElement>(`[data-shape-field="${f.key}"]`);
    if (field && field !== active) field.value = String(Math.round(f.value * 10) / 10);
  }
}
