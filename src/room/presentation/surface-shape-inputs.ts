import { esc } from '../../kit/presentation/editor-format.js';
import type { ShapeField } from './surface-shape-fields';

/** Keep focused inputs intact across geometry updates. Only furniture has a separate placement row. */
export function renderShapeInputs(root: HTMLElement, fields: HTMLElement, list: readonly ShapeField[]) {
  const signature = list.map(f => [f.key,f.label,f.unit].join(':')).join();
  if (fields.dataset.keys !== signature) {
    fields.innerHTML = list.map(f => `<label class="surface-shape-field bar-setting"><span>${esc(f.label)}</span><span class="size-field">`
      + `<input type="number" inputmode="decimal" step="0.1" data-shape-field="${esc(f.key)}"><small>${esc(f.unit ?? 'cm')}</small></span></label>`).join('');
    const placement = root.querySelector('.surface-shape-placement');
    const floor = fields.querySelector('[data-shape-field="floor"]')?.closest('label');
    if (placement) placement.replaceChildren(...(floor ? [floor] : []));
    fields.dataset.keys = signature;
  }
  const active = (root.getRootNode() as Document | ShadowRoot).activeElement;
  for (const f of list) {
    const input = root.querySelector<HTMLInputElement>(`[data-shape-field="${f.key}"]`);
    if (input && input !== active) input.value = String(Math.round(f.value * 10) / 10);
  }
}
