import { cornerReturnJoints } from '../../furniture/domain/kitchen/corner-widths';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { EditorModel } from '../../editing/application/projects/editor-model';
import type { Changes } from '../../editing/application/changes';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import { isFixture } from '../../design/domain/kitchen/kitchen-units';
import { sizeControlMarkup, bindSizeNumber, bindSizeSlider, syncResizeFields } from '../../kit/presentation/size-control';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';
import { syncValueButtons } from '../../kit/presentation/value-buttons';
import { PARAMETERS, applies, param } from '../../furniture/domain/construction/parameters';
import { numberField } from '../../catalogue/domain/construction/field-descriptors';
import { fieldChoices } from '../../catalogue/domain/construction/field-choices';
import type { ParameterLimits } from '../../catalogue/domain/parameter-limits-port';
import type { KitchenConstructionKey } from '../../furniture/domain/construction/kitchen-parameters';

import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
/** What the kitchen fields need of the editor, and what the business allows each setting to be on the piece (B76). */
export interface BindKitchenConstructionPorts {
  readonly dom: Pick<ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>, '$' | 'document'>;
  readonly model: Pick<EditorModel, 'activeCabinet' | 'scene'>;
  readonly sceneCommands: { setKitchenConstruction(key: KitchenConstructionKey, value: number, recordHistory?: boolean): boolean };
  readonly changes: Pick<Changes, 'together'>;
  readonly history: Pick<DesignHistory, 'begin'>;
  readonly lifetime: { listen(target: EventTarget, event: string, handler: (e: Event) => void): void };
  readonly limits: Pick<ParameterLimits, 'limitFor'>;
}

const mounted = new WeakMap<BindKitchenConstructionPorts['dom'], { root: HTMLElement; model: BindKitchenConstructionPorts['model']; limits: BindKitchenConstructionPorts['limits'] }>();

/** The Size panel's kitchen fields: one for each length parameter that has a field, in the registry's order. Board stock
 * is the business profile's and has no field. */
const FIELDS = PARAMETERS.filter(p => p.field && p.measure === 'length');
const keyOf = (p: typeof FIELDS[number]) => p.key as KitchenConstructionKey;

export function bindKitchenConstruction(ports: BindKitchenConstructionPorts & { readonly studioCtx: StudioContext }) {
  const { studioCtx, dom, model, sceneCommands, changes, history, lifetime, limits } = ports;
  const { syncKitchenConstruction } = createKitchenConstructionFields({ studioCtx });
  const root = dom.document.createElement('div');
  mounted.set(dom, { root, model, limits });
  root.id = 'kitchen-construction'; root.className = 'construction-fields'; root.hidden = true;
  dom.$('#sliders').append(root);
  root.insertAdjacentHTML('beforeend', '<p class="corner-joint-summary" role="status" hidden></p>');
  // Width, height and depth stand over it: what a workshop sets is one tap further.
  root.insertAdjacentHTML('beforeend', '<details class="size-fold bar-fold"><summary><b>Construction</b><small>Plinth, panels and thicknesses</small></summary></details>');
  const fold = root.querySelector('details')!;
  for (const parameter of FIELDS) {
    const key = keyOf(parameter), { label, min, max } = numberField(parameter);
    fold.insertAdjacentHTML('beforeend', sizeControlMarkup({ label, min, max, inputAttributes: { 'data-construction': key, 'aria-label': label } }));
    const input = root.querySelector<HTMLInputElement>('[data-construction="' + key + '"]')!, row = input.closest<HTMLElement>('.size-control')!;
    const sync = () => { syncKitchenConstruction(dom, model.activeCabinet().state); };
    // A business's list of values is offered as buttons in the row, in place of the number field and slider (B76).
    row.insertAdjacentHTML('beforeend', `<div class="door-hang" role="group" aria-label="${label}" hidden><span>${label}</span><div class="door-hang-seg"></div></div>`);
    lifetime.listen(row.querySelector('.door-hang-seg')!, 'click', (event: Event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-construction-value]');
      if (!button) return;
      sceneCommands.setKitchenConstruction(key, Number(button.dataset.constructionValue));
    });
    bindSizeNumber({ input, lifetime, commit: value => { if (!sceneCommands.setKitchenConstruction(key, value)) sync(); }, finished: sync });
    bindSizeSlider({ range: row.querySelector('input[type="range"]')!, lifetime, history, changes,
      preview: value => {
        if (sceneCommands.setKitchenConstruction(key, value, false)) return;
        const start = param(studioCtx, model.activeCabinet().state, key), dir = value > start ? 1 : -1;
        const steps = Math.min(300, Math.round(Math.abs(value - start) * 10));
        for (let s = steps - 1; s >= 1; s--) {
          if (sceneCommands.setKitchenConstruction(key, Math.round((start + dir * s * .1) * 10) / 10, false)) break;
        }
      } });
  }
}

/** The kitchen construction fields, within the studio's limits. */
export function createKitchenConstructionFields({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createKitchenConstructionFields');

  function syncKitchenConstruction(dom: BindKitchenConstructionPorts['dom'], d: EditorDesign) {
    const mountedState = mounted.get(dom);
    if (!mountedState) return;
    const { root, model, limits } = mountedState;
    root.hidden = d.product !== 'kitchen' || isFixture(d);
    if (root.hidden) return;
    const boxes = model.scene.wardrobes, selected = model.activeCabinet();
    const corners = boxes.flatMap(p => cornerReturnJoints(studioCtx, p, boxes).filter(j => p.id === selected.id || j.otherId === selected.id)), joints = corners.filter(j => j.blind);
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
      // The corner's allowance is of use only where the unit stands at one.
      row.hidden = !applies(studioCtx, d, key) || key === 'cornerStrip' && !corners.length;
      if (row.hidden) continue;
      const value = param(studioCtx, d, key), choices = fieldChoices(limits.limitFor(studioCtx, key, d), value);
      const list = choices.kind === 'list', range = row.querySelector<HTMLInputElement>('input[type="range"]');
      const label = row.querySelector<HTMLElement>('.size-row')!, group = row.querySelector<HTMLElement>('.door-hang')!;
      label.hidden = list; group.hidden = !list;
      if (range) range.hidden = list;
      input.disabled = choices.disabled;
      input.title = choices.title;
      if (choices.kind === 'list') syncValueButtons(group, { ...choices, labels: choices.values.map(lengthWithUnit) }, value, 'construction-value');
      // The fields offer only what this unit can be built with (a grille no wider than the unit), within the business's limit.
      else for (const field of [input, range]) {
        if (!field) continue;
        field.min = String(choices.min); field.max = String(choices.max);
      }
      if (dom.document.activeElement !== input) input.value = String(value);
    }
    const fold = root.querySelector('details')!;
    fold.hidden = [...fold.querySelectorAll<HTMLElement>('.size-control')].every(row => row.hidden);
    syncResizeFields(root);
  }
  return { syncKitchenConstruction };
}

