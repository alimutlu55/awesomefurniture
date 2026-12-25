import type { Studio, StudioFurnishing } from '../../design/domain/studio/studio';
import { FURNISHING_FINISH_NAMES, furnishingKind } from '../../design/domain/studio/furnishings/furnishing-kinds';
import type { FurnishingFinishGroup } from '../../design/domain/studio/furnishings/furnishing-kinds';
import { furnishingPiece } from '../domain/pieces/pieces';
import type { RoomSelection } from '../../editing/application/room-selection';
import { furnishingTypeArt } from './furnishing-art';
import { finishChoices, typeChoices } from './piece-choices';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

interface FurnishingPanelPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  document: Pick<Document, 'createElement'>;
  getStudio(): Studio | undefined;
  getSelection(): RoomSelection;
  sceneCommands: Readonly<Pick<ReturnType<typeof import('../application/commands/piece-commands').createPieceCommands>, 'commitPiece'>>;
  listen(target: EventTarget, event: string, handler: (e: Event) => void): void;
}

/** A selected furnishing's Type (a bed's size, a rug's) and Finish (fabric, wood), in the fixtures' panel style: pictures
 * for types, swatches for finishes. A choice applies at once, as one undo step; a type that would not fit is refused with
 * the reason. The panel always shows what the room is now. */
export function createFurnishingPanel({ document, getStudio, getSelection, sceneCommands, listen, studioCtx }: FurnishingPanelPorts) {
  requireStudioCtx(studioCtx, 'createFurnishingPanel');
  const root = document.createElement('div');
  root.className = 'fixture-panel furnishing-panel';
  let view: 'fixture-type' | 'fixture-finish' = 'fixture-type';
  const selected = (): StudioFurnishing | undefined => {
    const s = getSelection();
    return s?.kind === 'furnishing' ? getStudio()?.furnishings?.find(f => f.id === s.id) : undefined;
  };

  const typeMarkup = (f: StudioFurnishing) => typeChoices('Type', furnishingPiece(studioCtx, f).types().map(t => (
    { attributes: `data-furnishing-type="${t.id}"`, on: t.id === f.type, art: furnishingTypeArt(f.kind, t.size, t.name), name: t.name, note: t.note })));
  const finishMarkup = (f: StudioFurnishing) => furnishingPiece(studioCtx, f).finishGroups().map(({ id: group, choices }) => {
    const chosen = f[group] ?? choices[0]!.id;
    return finishChoices(FURNISHING_FINISH_NAMES[group], choices.map(x => ({ attributes: `data-furnishing-finish="${group}:${x.id}"`, on: x.id === chosen, name: x.name, color: x.color })));
  }).join('');

  function render() {
    const f = selected();
    if (!f || !furnishingKind(f.kind)) { root.innerHTML = ''; return; }
    const html = view === 'fixture-type' ? typeMarkup(f) : finishMarkup(f);
    if (root.innerHTML !== html) root.innerHTML = html;
  }
  listen(root, 'click', e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-furnishing-type],[data-furnishing-finish]'), f = selected();
    if (!b || !f) return;
    const { furnishingType: type, furnishingFinish: look } = b.dataset;
    if (type) sceneCommands.commitPiece({ family: 'furnishing', id: f.id }, { action: 'type', id: type });
    else if (look) {
      const [group, id] = look.split(':') as [FurnishingFinishGroup, string];
      sceneCommands.commitPiece({ family: 'furnishing', id: f.id }, { action: 'finish', group, id });
    }
  });
  return { root, render, show(next: 'fixture-type' | 'fixture-finish') { view = next; render(); } };
}
