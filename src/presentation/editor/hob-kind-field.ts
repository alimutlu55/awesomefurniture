import { HOB_KINDS, type HobKind, hasHob, hobKindOf } from '../../domain/kitchen/hob-kinds';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { choiceRow, syncChoiceRow } from './choice-row';
import { createHoodOffer } from './hood-offer';
import type { BindHobKindPorts } from './hob-kind-field.ports';

const mounted = new WeakMap<BindHobKindPorts['dom'], { readonly root: HTMLElement; readonly raise: () => void }>();
const LABELS = Object.fromEntries(HOB_KINDS.map(kind => [kind.key, kind.label]));

/** The Size panel's row for the kind of hob (kitchen/hob-kinds.ts), on a hob and on a cabinet with one built in: a button for
 * each the studio offers, one undo step each; under it, where its hood then hangs too low, one that raises it. Returns that offer, for the toolbar. */
export function bindHobKindField({ dom, inspector, sceneCommands, lifetime }: BindHobKindPorts) {
  const hood = createHoodOffer({ sceneCommands, refresh: () => { inspector.update(true); inspector.histUI(); } });
  const root = dom.document.createElement('div');
  root.id = 'hob-kind'; root.hidden = true;
  root.insertAdjacentHTML('beforeend', choiceRow('hob-kind', 'Kind of hob'));
  const button = dom.document.createElement('button');
  button.type = 'button'; button.className = 'fill-gap raise-hood'; button.hidden = true;
  root.append(button);
  dom.$('#sliders').after(root);
  lifetime.listen(button, 'click', () => { hood.raise(); });
  mounted.set(dom, { root, raise() {
    const offer = hood.offered();
    button.hidden = !offer;
    if (offer) { button.textContent = offer.action; button.title = offer.text; }
  } });
  lifetime.listen(root, 'click', (event: Event) => {
    const kind = (event.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.hobKind as HobKind | undefined;
    if (kind && sceneCommands.setHobKind(kind)) inspector.update(true);
  });
  return hood;
}

/** The row as the Size panel shows it under the studio's items. */
export function createHobKindField({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createHobKindField');

  /** Shows it for the chosen piece (resize-fields.js calls it with the panel's other fields). The kind a hob has is shown
   * although the studio no longer offers it. */
  function syncHobKindField(dom: BindHobKindPorts['dom'], d: EditorDesign) {
    const row = mounted.get(dom);
    if (!row) return;
    const { root } = row;
    const own = hobKindOf(d).key, kinds = hasHob(d) ? HOB_KINDS.map(kind => kind.key).filter(key => key === own || studioCtx.offered('hob-kinds').some(entry => entry.id === key)) : [];
    root.hidden = !kinds.length;
    if (!root.hidden) row.raise();
    syncChoiceRow(root.querySelector<HTMLElement>('[data-hob-kind-row]')!, 'hob-kind', kinds, LABELS, own);
  }
  return { syncHobKindField };
}
