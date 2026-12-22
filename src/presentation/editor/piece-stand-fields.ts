import { furnitureModule } from '../../domain/furniture/furniture';
import { PIECE_STANDS, STAND_LABELS, standOf, type PieceStand } from '../../domain/furniture/piece-stand';
import { DRAWER_FRONT_LABELS, drawerFrontChoices, type DrawerFrontForm } from '../../domain/wardrobe/drawer-fronts';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { choiceRow, syncChoiceRow } from './choice-row';
import type { BindPieceStandPorts } from './piece-stand-fields.ports';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

const mounted = new WeakMap<BindPieceStandPorts['dom'], Pick<BindPieceStandPorts, 'sceneCommands'> & { readonly root: HTMLElement }>();

/**
 * The Size panel's rows for how the chosen piece stands (on a plinth, on the floor, on the wall: the ways its kind allows,
 * FurnitureModule.stands), what happens to the skirting board behind it where there is one (construction/skirting-methods.ts)
 * and how its drawers show their fronts where no door covers them (inset or overlay, drawer-fronts.ts). A row with one
 * choice or none is hidden. Each press is one command, one undo step.
 */
export function bindPieceStandFields({ dom, inspector, sceneCommands, lifetime }: BindPieceStandPorts) {
  const root = dom.document.createElement('details');
  root.className = 'construction-options';
  root.id = 'piece-stand'; root.hidden = true;
  root.insertAdjacentHTML('beforeend', '<summary>Construction</summary>' + choiceRow('stand', 'Stands') + choiceRow('skirting', 'Skirting') + choiceRow('drawer-fronts', 'Drawers sit'));
  // After the size fields, as the wardrobe's panel thickness row is: shown for every kind of piece (#sliders holds only a
  // kitchen unit's fields).
  dom.$('#sliders').after(root);
  mounted.set(dom, { root, sceneCommands });
  lifetime.listen(root, 'click', (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    const stand = button.dataset.stand as PieceStand | undefined, form = button.dataset.drawerFronts as DrawerFrontForm | undefined;
    if (stand) sceneCommands.setPieceStand(stand);
    if (button.dataset.skirting) sceneCommands.setSkirtingBehind(button.dataset.skirting);
    if (form) sceneCommands.setDrawerFronts(form);
    inspector.update(true);
  });
}

/** How a piece stands, as the Size panel offers it under the studio's items. */
export function createPieceStandFields({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPieceStandFields');

  /** Shows the rows for the chosen piece (resize-fields.js calls it with the Size panel's other fields). */
  function syncPieceStandFields(dom: BindPieceStandPorts['dom'], d: EditorDesign) {
    const held = mounted.get(dom);
    if (!held) return;
    const { root, sceneCommands } = held, skirting = sceneCommands.skirtingOffer(), ways = skirting?.methods.map(m => m.key) ?? [];
    const stands = PIECE_STANDS.filter(s => furnitureModule(d).stands(d, studioCtx).includes(s)), fronts = drawerFrontChoices(d);
    syncChoiceRow(root.querySelector<HTMLElement>('[data-stand-row]')!, 'stand', stands, STAND_LABELS, standOf(d));
    syncChoiceRow(root.querySelector<HTMLElement>('[data-skirting-row]')!, 'skirting', ways, Object.fromEntries(skirting?.methods.map(m => [m.key, m.short ?? m.label]) ?? []), skirting?.chosen ?? '');
    syncChoiceRow(root.querySelector<HTMLElement>('[data-drawer-fronts-row]')!, 'drawer-fronts', fronts, DRAWER_FRONT_LABELS, d.drawerFronts ?? 'inner');
    root.hidden = stands.length < 2 && fronts.length < 2 && ways.length < 2;
  }
  return { syncPieceStandFields };
}
