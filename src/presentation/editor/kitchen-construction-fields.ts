import { cornerReturnJoints } from '../../domain/kitchen/corner-widths';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { isFixture } from '../../domain/kitchen/kitchen-units';
import { sizeControlMarkup, bindSizeNumber, bindSizeSlider } from './size-control';
import { syncResizeFields } from './resize-fields.js';
import type { BindCabinetDimensionsPorts } from './bindings/cabinet.ports';
import { lengthWithUnit } from './length-unit-state';
import { PARAMETERS, applies, param } from '../../domain/construction/parameters';
import { numberField } from '../../domain/construction/field-descriptors';
import { fieldChoices } from '../../domain/construction/field-choices';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import type { KitchenConstructionKey } from '../../domain/kitchen/kitchen-parameters';

/** The kitchen fields' ports: the Size panel's, and what the business allows each setting to be on the piece (B76). */
export type BindKitchenConstructionPorts = BindCabinetDimensionsPorts & { readonly limits: Pick<ParameterLimits, 'limitFor'> };

const mounted = new WeakMap<BindCabinetDimensionsPorts['dom'], { root: HTMLElement; model: BindCabinetDimensionsPorts['model']; limits: BindKitchenConstructionPorts['limits'] }>();

/** The Size panel's kitchen fields: one for each length parameter that has a field, in the registry's order (the board
 * stock rows are the wardrobe's own, `wardrobe-shelf-thickness.ts`). */
const FIELDS = PARAMETERS.filter(p => p.field && p.measure === 'length');
const keyOf = (p: typeof FIELDS[number]) => p.key as KitchenConstructionKey;

export function bindKitchenConstruction({ dom, model, sceneCommands, inspector, history, lifetime, limits }: BindKitchenConstructionPorts) {
  const root = dom.document.createElement('div');
  mounted.set(dom, { root, model, limits });
  root.id = 'kitchen-construction'; root.hidden = true;
  dom.$('#sliders').append(root);
  root.insertAdjacentHTML('beforeend', '<p class="corner-joint-summary" role="status" hidden></p>');
  for (const parameter of FIELDS) {
    const key = keyOf(parameter), { label, min, max } = numberField(parameter);
    root.insertAdjacentHTML('beforeend', sizeControlMarkup({ label, min, max, inputAttributes: { 'data-construction': key, 'aria-label': label } }));
    const input = root.querySelector<HTMLInputElement>('[data-construction="' + key + '"]')!, row = input.closest<HTMLElement>('.size-control')!;
    const refresh = () => inspector.update(true);
    // A business's list of values is offered as buttons in the row, in place of the number field and slider (B76).
    row.insertAdjacentHTML('beforeend', `<div class="door-hang" role="group" aria-label="${label}" hidden><span>${label}</span><div class="door-hang-seg"></div></div>`);
    lifetime.listen(row.querySelector('.door-hang-seg')!, 'click', (event: Event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-construction-value]');
      if (!button) return;
      sceneCommands.setKitchenConstruction(key, Number(button.dataset.constructionValue)); refresh();
    });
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
  const { root, model, limits } = mountedState;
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
    const value = param(d, key), choices = fieldChoices(limits.limitFor(key, d), value);
    const list = choices.kind === 'list', range = row.querySelector<HTMLInputElement>('input[type="range"]');
    const label = row.querySelector<HTMLElement>('.size-row')!, group = row.querySelector<HTMLElement>('.door-hang')!;
    label.hidden = list; group.hidden = !list;
    if (range) range.hidden = list;
    input.disabled = choices.disabled;
    input.title = choices.title;
    if (choices.kind === 'list') syncChoices(group, choices, value);
    // The fields offer only what this unit can be built with (a grille no wider than the unit), within the business's limit.
    else for (const field of [input, range]) {
      if (!field) continue;
      field.min = String(choices.min); field.max = String(choices.max);
    }
    if (dom.document.activeElement !== input) input.value = String(value);
  }
  syncResizeFields(root);
}

/** One button per allowed value (a saved one outside the list too), rebuilt only when the values or the length unit
 * change; the piece's own value is marked chosen. */
function syncChoices(group: HTMLElement, { values, title, disabled }: { values: readonly number[]; title: string; disabled: boolean }, value: number) {
  const seg = group.querySelector<HTMLElement>('.door-hang-seg')!, labels = values.map(lengthWithUnit);
  if (seg.dataset.choices !== values.join() + '|' + labels.join()) {
    seg.dataset.choices = values.join() + '|' + labels.join();
    seg.innerHTML = values.map((v, i) => `<button type="button" data-construction-value="${v}">${labels[i]}</button>`).join('');
  }
  group.title = title;
  for (const button of seg.querySelectorAll<HTMLButtonElement>('[data-construction-value]')) {
    const on = Math.abs(Number(button.dataset.constructionValue) - value) < 1e-9;
    button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on)); button.disabled = disabled;
  }
}
