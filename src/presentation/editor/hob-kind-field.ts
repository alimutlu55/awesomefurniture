import { HOB_KINDS, type HobKind, hasHob, hobKindOf } from '../../domain/kitchen/hob-kinds';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { choiceRow, syncChoiceRow } from './choice-row';
import type { BindHobKindPorts } from './hob-kind-field.ports';

const mounted = new WeakMap<BindHobKindPorts['dom'], HTMLElement>();
const LABELS = Object.fromEntries(HOB_KINDS.map(kind => [kind.key, kind.label]));

/** The Size panel's row for the kind of hob (kitchen/hob-kinds.ts), on a hob and on a cabinet with one built in: a button for
 * each the studio offers, one undo step each. */
export function bindHobKindField({ dom, inspector, sceneCommands, lifetime }: BindHobKindPorts) {
  const root = dom.document.createElement('div');
  root.id = 'hob-kind'; root.hidden = true;
  root.insertAdjacentHTML('beforeend', choiceRow('hob-kind', 'Kind of hob'));
  dom.$('#sliders').after(root);
  mounted.set(dom, root);
  lifetime.listen(root, 'click', (event: Event) => {
    const kind = (event.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.hobKind as HobKind | undefined;
    if (kind && sceneCommands.setHobKind(kind)) inspector.update(true);
  });
}

/** The row as the Size panel shows it under the studio's items. */
export function createHobKindField({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createHobKindField');

  /** Shows it for the chosen piece (resize-fields.js calls it with the panel's other fields). The kind a hob has is shown
   * although the studio no longer offers it. */
  function syncHobKindField(dom: BindHobKindPorts['dom'], d: EditorDesign) {
    const root = mounted.get(dom);
    if (!root) return;
    const own = hobKindOf(d).key, kinds = hasHob(d) ? HOB_KINDS.map(kind => kind.key).filter(key => key === own || studioCtx.offered('hob-kinds').some(entry => entry.id === key)) : [];
    root.hidden = !kinds.length;
    syncChoiceRow(root.querySelector<HTMLElement>('[data-hob-kind-row]')!, 'hob-kind', kinds, LABELS, own);
  }
  return { syncHobKindField };
}
