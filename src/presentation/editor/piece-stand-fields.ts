import { DRAWER_FRONT_LABELS, drawerFrontChoices, type DrawerFrontForm } from '../../domain/wardrobe/drawer-fronts';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { choiceRow, syncChoiceRow } from './choice-row';
import type { BindPieceStandPorts } from './piece-stand-fields.ports';

const mounted = new WeakMap<BindPieceStandPorts['dom'], HTMLElement>();

/** The Size panel's row for how the chosen piece's drawers show their fronts where no door covers them (inset or overlay,
 * drawer-fronts.ts). Hidden with one choice or none. Each press is one command, one undo step. */
export function bindPieceStandFields({ dom, inspector, sceneCommands, lifetime }: BindPieceStandPorts) {
  const root = dom.document.createElement('details');
  root.className = 'construction-options';
  root.id = 'piece-stand'; root.hidden = true;
  root.insertAdjacentHTML('beforeend', '<summary>Construction</summary>' + choiceRow('drawer-fronts', 'Drawers sit'));
  dom.$('#sliders').after(root);
  mounted.set(dom, root);
  lifetime.listen(root, 'click', (event: Event) => {
    const form = (event.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.drawerFronts as DrawerFrontForm | undefined;
    if (!form) return;
    sceneCommands.setDrawerFronts(form);
    inspector.update(true);
  });
}

/** Shows the row for the chosen piece (resize-fields.js calls it with the Size panel's other fields). */
export function syncPieceStandFields(dom: BindPieceStandPorts['dom'], d: EditorDesign) {
  const root = mounted.get(dom);
  if (!root) return;
  const fronts = drawerFrontChoices(d);
  syncChoiceRow(root.querySelector<HTMLElement>('[data-drawer-fronts-row]')!, 'drawer-fronts', fronts, DRAWER_FRONT_LABELS, d.drawerFronts ?? 'inner');
  root.hidden = fronts.length < 2;
}
