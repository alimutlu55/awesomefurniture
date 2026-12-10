import { isKitchen } from '../../domain/furniture/furniture';
import type { ThicknessTarget } from '../../domain/make/panel-thickness';
import type { EditorState } from '../../application/projects/editor-scene';
import { validShelfThickness } from '../../domain/make/make-construction';
import { parameter } from '../../domain/construction/parameters';
import { numberField } from '../../domain/construction/field-descriptors';
import { fieldChoices } from '../../domain/construction/field-choices';
import { limitEnds, limitText } from '../../domain/construction/parameter-limit';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { createInitialDesign } from '../../domain/wardrobe/default-design';
import { wardrobeDividerThickness, wardrobePanelThickness, wardrobeShelfThickness } from '../../domain/wardrobe/carcass';
import { bindSizeNumber } from './size-control';
import type { BindCabinetDimensionsPorts } from './bindings/cabinet.ports';

type Ports = Pick<BindCabinetDimensionsPorts, 'dom' | 'model' | 'lifetime'> & {
  apply(id: number, target: ThicknessTarget, mm: number): boolean;
  changed(): void;
  report(message: string): void;
  /** What the business allows each board's thickness to be on the piece (B76): the field offers it and asks it first. */
  limits: Pick<ParameterLimits, 'limitFor' | 'refusal'>;
};

/** The setting a field sets: the whole wardrobe's stock is held to what the carcass takes; a shelf or divider to the board range. */
const keyOf = (inspector: boolean) => inspector ? 'shelfThickness' : 'carcassThickness';

/**
 * A typed or chosen thickness, decided before the command: not a whole millimetre is the field's own words; a value the
 * piece cannot be built with, or the business does not allow, is the port's refusal (B69), said once, and the command is
 * not asked; otherwise `apply`, with the field's words when the layout does not take it. Whether the piece changed.
 */
export function commitPanelThickness({ limits, key, state, value, apply, report }: {
  limits: Pick<ParameterLimits, 'limitFor' | 'refusal'>; key: 'carcassThickness' | 'shelfThickness'; state: EditorDesign; value: number;
  apply(): boolean; report(message: string): void;
}): boolean {
  if (!validShelfThickness(value)) {
    const limit = limits.limitFor(key, state), { unit } = parameter(key);
    if (limit.kind === 'list') report(`Enter a whole number: ${limitText(limit, unit)}`);
    else {
      const entry = value < limit.min ? limit.limitedBy?.min : limit.limitedBy?.max;
      report(`Enter a whole number from ${limit.min} to ${limit.max} ${unit}` + (entry ? ` (${entry})` : ''));
    }
    return false;
  }
  const refusal = limits.refusal(key, state, value);
  if (refusal) { report(refusal.message); return false; }
  if (apply()) return true;
  report('That panel thickness does not fit the current layout');
  return false;
}

const targets = (state: EditorState): readonly ThicknessTarget[] =>
  [{ kind: 'wardrobe' }, { kind: 'item', bay: state.sel, index: state.item }, { kind: 'divider', index: state.divider }];

/** Wardrobe Size sets every panel's stock. Item and divider Size set a local override. */
export function bindWardrobePanelThickness({ dom, model, lifetime, apply, changed, report, limits }: Ports) {
  const fields = [dom.$('#sliders'), dom.$('#pop3').querySelector('.item-size-pair')!, dom.$('#pop4').querySelector('.item-size-pair')!]
    .map((anchor, index) => {
      const row = dom.document.createElement('div');
      const inspector = index > 0;
      const { min, max } = limitEnds(limits.limitFor(keyOf(inspector), createInitialDesign()));
      if (inspector) row.className = 'item-size-pair';
      row.hidden = true;
      const { label, unit, measure } = numberField(parameter(inspector ? 'shelfThickness' : 'carcassThickness'));
      // Board stock stays in its own whole millimetres in every length unit (D4); the length inputs leave it alone.
      const fixedUnit = measure === 'stock' ? ` data-fixed-unit="${unit}"` : '';
      const [rowClass, fieldClass] = inspector ? ['item-size-label', 'item-size-field'] : ['size-row', 'size-field'];
      row.innerHTML = `<label class="${rowClass}"><span>${label}</span><span class="${fieldClass}">`
        + `<input type="number"${fixedUnit} step="1" min="${min}" max="${max}" inputmode="numeric" aria-label="${label} (${unit})"><small>${unit}</small></span></label>`;
      // A business's list of thicknesses is offered as buttons in the row; the number field stays (hidden) as the value
      // "Apply to all panels" applies.
      row.insertAdjacentHTML('beforeend', `<div class="door-hang" role="group" aria-label="${label}" hidden><span>${label}</span><div class="door-hang-seg"></div></div>`);
      anchor.after(row);
      const input = row.querySelector('input')!, field = row.querySelector('label')!, group = row.querySelector<HTMLElement>('.door-hang')!;
      const commit = (value: number) => {
        const { id, state } = model.activeCabinet();
        if (row.hidden) return;
        if (commitPanelThickness({ limits, key: keyOf(inspector), state, value, report, apply: () => apply(id, targets(state)[index]!, value) })) changed();
        render();
      };
      bindSizeNumber({ input, lifetime, commit, finished: () => render() });
      lifetime.listen(group, 'click', (event: Event) => {
        const button = (event.target as HTMLElement).closest<HTMLElement>('[data-thickness-value]');
        if (button) commit(Number(button.dataset.thicknessValue));
      });
      const all = !inspector ? dom.document.createElement('button') : null;
      if (all) {
        all.type = 'button'; all.className = 'fill-gap'; all.textContent = 'Apply to all panels';
        lifetime.listen(all, 'click', () => commit(input.valueAsNumber));
        row.append(all);
      }
      return { row, input, all, field, group };
    });

  function render() {
    const { state } = model.activeCabinet(), wardrobe = model.scene.wardrobes.length > 0 && !isKitchen(state);
    const item = state.secs[state.sel]?.[state.item], divider = state.dividers[state.divider];
    const visible = [wardrobe, wardrobe && !!item, wardrobe && !!divider];
    const values = [wardrobePanelThickness(state), wardrobeShelfThickness(state, item), divider ? wardrobeDividerThickness(state, divider) : 0];
    const mixed = state.construction?.shelfThicknessMm !== undefined || [...state.dividers, ...state.secs.flat()].some(part => part.thicknessMm !== undefined);
    fields.forEach(({ row, input, all, field, group }, i) => {
      const value = Math.round(values[i]! * 10);
      row.hidden = !visible[i]; input.value = String(value);
      if (!visible[i]) return;
      const choices = fieldChoices(limits.limitFor(keyOf(i > 0), state), value);
      field.hidden = choices.kind === 'list'; group.hidden = choices.kind !== 'list';
      input.disabled = choices.disabled; input.title = choices.title;
      if (choices.kind === 'range') { input.min = String(choices.min); input.max = String(choices.max); }
      else syncChoices(group, choices, value);
      if (all) {
        all.hidden = !mixed && state.construction?.panelThicknessMm !== undefined;
        all.disabled = input.disabled;
      }
    });
  }
  return { render };
}

/** One "<n> mm" button per allowed thickness (a saved one outside the list too), rebuilt only when the values change;
 * the board's own thickness is marked chosen. */
function syncChoices(group: HTMLElement, { values, title, disabled }: { values: readonly number[]; title: string; disabled: boolean }, value: number) {
  const seg = group.querySelector<HTMLElement>('.door-hang-seg')!;
  if ([...seg.querySelectorAll<HTMLElement>('[data-thickness-value]')].map(b => b.dataset.thicknessValue).join() !== values.join()) {
    seg.innerHTML = values.map(v => `<button type="button" data-thickness-value="${v}">${v} mm</button>`).join('');
  }
  group.title = title;
  for (const button of seg.querySelectorAll<HTMLButtonElement>('[data-thickness-value]')) {
    const on = Number(button.dataset.thicknessValue) === value;
    button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on)); button.disabled = disabled;
  }
}
