import { isKitchen } from '../../domain/furniture/furniture';
import type { ThicknessTarget } from '../../domain/make/panel-thickness';
import type { EditorState } from '../../application/projects/editor-scene';
import { validShelfThickness } from '../../domain/make/make-construction';
import { parameter, parameterRange } from '../../domain/construction/parameters';
import { numberField } from '../../domain/construction/field-descriptors';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { createInitialDesign } from '../../domain/wardrobe/default-design';
import { wardrobeDividerThickness, wardrobePanelThickness, wardrobeShelfThickness } from '../../domain/wardrobe/carcass';
import { bindSizeNumber } from './size-control';
import type { BindCabinetDimensionsPorts } from './bindings/cabinet.ports';

type Ports = Pick<BindCabinetDimensionsPorts, 'dom' | 'model' | 'lifetime'> & {
  apply(id: number, target: ThicknessTarget, mm: number): boolean;
  changed(): void;
  report(message: string): void;
};

/** What the field may be set to: the whole wardrobe's stock is held to what the carcass takes; a shelf or divider to the board range. */
const limits = (inspector: boolean, state: EditorDesign) => parameterRange(state, inspector ? 'shelfThickness' : 'carcassThickness');

const targets = (state: EditorState): readonly ThicknessTarget[] =>
  [{ kind: 'wardrobe' }, { kind: 'item', bay: state.sel, index: state.item }, { kind: 'divider', index: state.divider }];

/** Wardrobe Size sets every panel's stock. Item and divider Size set a local override. */
export function bindWardrobePanelThickness({ dom, model, lifetime, apply, changed, report }: Ports) {
  const fields = [dom.$('#sliders'), dom.$('#pop3').querySelector('.item-size-pair')!, dom.$('#pop4').querySelector('.item-size-pair')!]
    .map((anchor, index) => {
      const row = dom.document.createElement('div');
      const inspector = index > 0;
      const { min, max } = limits(inspector, createInitialDesign());
      if (inspector) row.className = 'item-size-pair';
      row.hidden = true;
      const { label, unit, measure } = numberField(parameter(inspector ? 'shelfThickness' : 'carcassThickness'));
      // Board stock stays in its own whole millimetres in every length unit (D4); the length inputs leave it alone.
      const fixedUnit = measure === 'stock' ? ` data-fixed-unit="${unit}"` : '';
      const [rowClass, fieldClass] = inspector ? ['item-size-label', 'item-size-field'] : ['size-row', 'size-field'];
      row.innerHTML = `<label class="${rowClass}"><span>${label}</span><span class="${fieldClass}">`
        + `<input type="number"${fixedUnit} step="1" min="${min}" max="${max}" inputmode="numeric" aria-label="${label} (${unit})"><small>${unit}</small></span></label>`;
      anchor.after(row);
      const input = row.querySelector('input')!;
      const commit = (value: number) => {
        const { id, state } = model.activeCabinet();
        if (row.hidden) return;
        const { min, max, limitedBy } = limits(inspector, state);
        const entry = value < min ? limitedBy?.min : limitedBy?.max;
        if (!validShelfThickness(value) || value < min || value > max) {
          report(`Enter a whole number from ${min} to ${max} mm` + (entry ? ` (${entry})` : ''));
        }
        else if (apply(id, targets(state)[index]!, value)) changed();
        else report('That panel thickness does not fit the current layout');
        render();
      };
      bindSizeNumber({ input, lifetime, commit, finished: () => render() });
      const all = !inspector ? dom.document.createElement('button') : null;
      if (all) {
        all.type = 'button'; all.className = 'fill-gap'; all.textContent = 'Apply to all panels';
        lifetime.listen(all, 'click', () => commit(input.valueAsNumber));
        row.append(all);
      }
      return { row, input, all };
    });

  function render() {
    const { state } = model.activeCabinet(), wardrobe = model.scene.wardrobes.length > 0 && !isKitchen(state);
    const item = state.secs[state.sel]?.[state.item], divider = state.dividers[state.divider];
    const visible = [wardrobe, wardrobe && !!item, wardrobe && !!divider];
    const values = [wardrobePanelThickness(state), wardrobeShelfThickness(state, item), divider ? wardrobeDividerThickness(state, divider) : 0];
    const mixed = state.construction?.shelfThicknessMm !== undefined || [...state.dividers, ...state.secs.flat()].some(part => part.thicknessMm !== undefined);
    fields.forEach(({ row, input, all }, i) => {
      row.hidden = !visible[i]; input.value = String(Math.round(values[i]! * 10));
      if (!visible[i]) return;
      const { min, max, limitedBy } = limits(i > 0, state);
      const entries = [...new Set([limitedBy?.min, limitedBy?.max].filter(Boolean))].join(', ');
      input.min = String(min); input.max = String(max); input.disabled = min > max;
      input.title = min > max ? `No buildable thickness (${entries})` : entries ? `Limited by ${entries}` : '';
      if (all) {
        all.hidden = !mixed && state.construction?.panelThicknessMm !== undefined;
        all.disabled = input.disabled;
      }
    });
  }
  return { render };
}
