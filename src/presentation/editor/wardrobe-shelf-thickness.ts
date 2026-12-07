import { isKitchen } from '../../domain/furniture/furniture';
import { SHELF_THICKNESS_MM, validShelfThickness } from '../../domain/make/make-construction';
import { wardrobeShelfThickness } from '../../domain/wardrobe/carcass';
import { hasTrait } from '../../domain/wardrobe/fittings';
import { bindSizeNumber } from './size-control';
import type { BindCabinetDimensionsPorts } from './bindings/cabinet.ports';

type Ports = Pick<BindCabinetDimensionsPorts, 'dom' | 'model' | 'lifetime'> & {
  apply(id: number, mm: number): boolean;
  changed(): void;
  report(message: string): void;
};

/** The shelf catalogue and Size panels edit the same stock choice. */
export function bindWardrobeShelfThickness({ dom, model, lifetime, apply, changed, report }: Ports) {
  const { min, max } = SHELF_THICKNESS_MM;
  const add = dom.$('#pop2').querySelector('.mobile-add-categories')!;
  const fields = [dom.$('#sliders'), add, dom.$('#pop3').querySelector('.item-size-pair')!, dom.$('#pop4').querySelector('.item-size-pair')!]
    .map((anchor, index) => {
      const row = dom.document.createElement('div');
      const inspector = index >= 2;
      row.className = inspector ? 'item-size-pair' : index === 1 ? 'add-shelf-stock' : 'wardrobe-shelf-stock';
      row.hidden = true;
      const label = inspector ? 'Shelf thickness for this wardrobe' : 'Shelf thickness';
      const [rowClass, fieldClass] = inspector ? ['item-size-label', 'item-size-field'] : ['size-row', 'size-field'];
      row.innerHTML = `<label class="${rowClass}"><span>${label}</span><span class="${fieldClass}">`
        + `<input type="number" step="1" min="${min}" max="${max}" inputmode="numeric" aria-label="${label} (mm)"><small>mm</small></span></label>`;
      anchor.after(row);
      const input = row.querySelector('input')!;
      bindSizeNumber({ input, lifetime, commit: value => {
        const { id, state } = model.activeCabinet();
        if (row.hidden || value === wardrobeShelfThickness(state) * 10) return;
        if (!validShelfThickness(value)) report(`Enter a whole number from ${min} to ${max} mm`);
        else if (apply(id, value)) changed();
        else report('That shelf thickness does not fit the current layout');
        render();
      }, finished: () => render() });
      return { row, input };
    });

  function render() {
    const { state } = model.activeCabinet(), wardrobe = model.scene.wardrobes.length > 0 && !isKitchen(state);
    const item = state.secs[state.sel]?.[state.item], divider = state.dividers[state.divider];
    const visible = [wardrobe, wardrobe, wardrobe && hasTrait(item?.k, 'openShelf'), wardrobe && divider?.orientation === 'horizontal'];
    const mm = String(wardrobeShelfThickness(state) * 10);
    fields.forEach(({ row, input }, i) => { row.hidden = !visible[i]; input.value = mm; });
  }
  return { render };
}
