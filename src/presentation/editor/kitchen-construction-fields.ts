import { cornerReturnJoints } from '../../domain/kitchen/corner-widths';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { isFixture } from '../../domain/kitchen/kitchen-units';
import { sizeControlMarkup, bindSizeNumber, bindSizeSlider } from './size-control';
import { syncResizeFields } from './resize-fields.js';
import type { BindCabinetDimensionsPorts } from './bindings/cabinet.ports';
import { lengthWithUnit } from './length-unit-state';
import { PARAMETERS, applies, param, parameterRange } from '../../domain/construction/parameters';
import { numberField } from '../../domain/construction/field-descriptors';
import type { KitchenConstructionKey } from '../../domain/kitchen/kitchen-parameters';

const mounted = new WeakMap<BindCabinetDimensionsPorts['dom'], { root: HTMLElement; model: BindCabinetDimensionsPorts['model'] }>();

/** The Size panel's kitchen fields: one for each length parameter that has a field, in the registry's order (the board
 * stock rows are the wardrobe's own, `wardrobe-shelf-thickness.ts`). */
const FIELDS = PARAMETERS.filter(p => p.field && p.measure === 'length');
const keyOf = (p: typeof FIELDS[number]) => p.key as KitchenConstructionKey;

export function bindKitchenConstruction({ dom, model, sceneCommands, inspector, history, lifetime }: BindCabinetDimensionsPorts) {
  const root = dom.document.createElement('div');
  mounted.set(dom, { root, model });
  root.id = 'kitchen-construction'; root.hidden = true;
  dom.$('#sliders').append(root);
  root.insertAdjacentHTML('beforeend', '<p class="corner-joint-summary" role="status" hidden></p>');
  for (const parameter of FIELDS) {
    const key = keyOf(parameter), { label, min, max } = numberField(parameter);
    root.insertAdjacentHTML('beforeend', sizeControlMarkup({ label, min, max, inputAttributes: { 'data-construction': key, 'aria-label': label } }));
    const input = root.querySelector<HTMLInputElement>('[data-construction="' + key + '"]')!, row = input.closest<HTMLElement>('.size-control')!;
    const refresh = () => inspector.update(true);
    bindSizeNumber({ input, lifetime, commit: value => { sceneCommands.setKitchenConstruction(key, value); refresh(); }, finished: refresh });
    bindSizeSlider({ range: row.querySelector('input[type="range"]')!, lifetime, model, history,
      preview: value => {
        if (sceneCommands.setKitchenConstruction(key, value, false)) return;
        const start = param(model.activeCabinet().state, key), dir = value > start ? 1 : -1;
        const steps = Math.min(300, Math.round(Math.abs(value - start) * 10));
        for (let s = steps - 1; s >= 1; s--) {
          if (sceneCommands.setKitchenConstruction(key, Math.round((start + dir * s * .1) * 10) / 10, false)) break;
        }
      }, refresh });
  }
}

export function syncKitchenConstruction(dom: BindCabinetDimensionsPorts['dom'], d: EditorDesign) {
  const mountedState = mounted.get(dom);
  if (!mountedState) return;
  const { root, model } = mountedState;
  root.hidden = d.product !== 'kitchen' || isFixture(d);
  if (root.hidden) return;
  const boxes = model.scene.wardrobes, selected = model.activeCabinet();
  const joints = boxes.flatMap(p => cornerReturnJoints(p, boxes).filter(j => j.blind && (p.id === selected.id || j.otherId === selected.id)));
  const summary = root.querySelector<HTMLElement>('.corner-joint-summary')!;
  summary.hidden = !joints.length;
  summary.textContent = joints.map(j => {
    const equation = lengthWithUnit(j.requiredGap) + ' corner = ' + lengthWithUnit(j.frontProjection) + ' overlap + '
      + lengthWithUnit(Math.max(0, j.stripWidth)) + ' return strip.';
    return equation + (Math.abs(j.bodyGap - j.requiredGap) > .05 ? ' Check spacing: ' + lengthWithUnit(j.bodyGap) + ' in the layout.' : '');
  }).join(' ');
  for (const parameter of FIELDS) {
    const key = keyOf(parameter), input = root.querySelector<HTMLInputElement>('[data-construction="' + key + '"]')!;
    const row = input.closest<HTMLElement>('.size-control')!;
    row.hidden = !applies(d, key);
    if (row.hidden) continue;
    const value = param(d, key), range = parameterRange(d, key);
    const entries = [...new Set([range.limitedBy?.min, range.limitedBy?.max].filter(Boolean))].join(', ');
    input.disabled = range.min > range.max;
    input.title = input.disabled ? `No buildable thickness (${entries})` : entries ? `Limited by ${entries}` : '';
    // The fields offer only what this unit can be built with (a grille no wider than the unit).
    for (const field of [input, row.querySelector<HTMLInputElement>('input[type="range"]')]) {
      if (!field) continue;
      field.min = String(range.min); field.max = String(range.max);
    }
    if (dom.document.activeElement !== input) input.value = String(value);
  }
  syncResizeFields(root);
}
