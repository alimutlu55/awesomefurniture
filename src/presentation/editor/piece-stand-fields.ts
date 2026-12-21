import { furnitureModule } from '../../domain/furniture/furniture';
import { PIECE_STANDS, STAND_LABELS, standOf, type PieceStand } from '../../domain/furniture/piece-stand';
import { DRAWER_FRONT_LABELS, drawerFrontChoices, type DrawerFrontForm } from '../../domain/wardrobe/drawer-fronts';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { BindPieceStandPorts } from './piece-stand-fields.ports';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

const mounted = new WeakMap<BindPieceStandPorts['dom'], HTMLElement>();

/** One row of choice buttons in the Size panel, as the door-hang rows are drawn. */
const row = (name: string, label: string) =>
  `<div class="door-hang" role="group" aria-label="${label}" data-${name}-row hidden><span>${label}</span><div class="door-hang-seg"></div></div>`;

/**
 * The Size panel's rows for how the chosen piece stands (on a plinth, on the floor, on the wall: the ways its kind allows,
 * FurnitureModule.stands) and how its drawers show their fronts where no door covers them (inset or overlay,
 * drawer-fronts.ts). A row with one choice or none is hidden. Each press is one command, one undo step.
 */
export function bindPieceStandFields({ dom, inspector, sceneCommands, lifetime }: BindPieceStandPorts) {
  const root = dom.document.createElement('details');
  root.className = 'construction-options';
  root.id = 'piece-stand'; root.hidden = true;
  root.insertAdjacentHTML('beforeend', '<summary>Construction</summary>' + row('stand', 'Stands') + row('drawer-fronts', 'Drawer fronts'));
  // After the size fields, as the wardrobe's panel thickness row is: shown for every kind of piece (#sliders holds only a
  // kitchen unit's fields).
  dom.$('#sliders').after(root);
  mounted.set(dom, root);
  lifetime.listen(root, 'click', (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    const stand = button.dataset.stand as PieceStand | undefined, form = button.dataset.drawerFronts as DrawerFrontForm | undefined;
    if (stand) sceneCommands.setPieceStand(stand);
    if (form) sceneCommands.setDrawerFronts(form);
    inspector.update(true);
  });
}

function syncRow(group: HTMLElement, attribute: string, values: readonly string[], labels: Readonly<Record<string, string>>, chosen: string) {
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

/** How a piece stands, as the Size panel offers it under the studio's items. */
export function createPieceStandFields({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPieceStandFields');

  /** Shows the rows for the chosen piece (resize-fields.js calls it with the Size panel's other fields). */
  function syncPieceStandFields(dom: BindPieceStandPorts['dom'], d: EditorDesign) {
    const root = mounted.get(dom);
    if (!root) return;
    const stands = PIECE_STANDS.filter(s => furnitureModule(d).stands(studioCtx, d).includes(s)), fronts = drawerFrontChoices(d);
    syncRow(root.querySelector<HTMLElement>('[data-stand-row]')!, 'stand', stands, STAND_LABELS, standOf(d));
    syncRow(root.querySelector<HTMLElement>('[data-drawer-fronts-row]')!, 'drawer-fronts', fronts, DRAWER_FRONT_LABELS, d.drawerFronts ?? 'inner');
    root.hidden = stands.length < 2 && fronts.length < 2;
  }
  return { syncPieceStandFields };
}
