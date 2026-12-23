import type { Studio, StudioFurnishing } from '../../design/domain/studio/studio';
import { FURNISHING_FINISH_NAMES, furnishingKind } from '../../design/domain/studio/furnishings/furnishing-kinds';
import type { FurnishingFinishGroup } from '../../design/domain/studio/furnishings/furnishing-kinds';
import { furnishingPiece } from '../domain/pieces/pieces';
import type { RoomSelection } from '../../view-3d/presentation/studio-renderer';
import { furnishingTypeArt } from './furnishing-art';
import { esc } from '../../kit/presentation/editor-format.js';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

interface FurnishingPanelPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  document: Pick<Document, 'createElement'>;
  getStudio(): Studio | undefined;
  getSelection(): RoomSelection;
  sceneCommands: Readonly<Pick<ReturnType<typeof import('../application/commands/piece-commands').createPieceCommands>, 'commitPiece'>>;
  refresh(): void;
  listen(target: EventTarget, event: string, handler: (e: Event) => void): void;
}

/** A selected furnishing's Type (a bed's size, a rug's) and Finish (fabric, wood), in the fixtures' panel style: pictures
 * for types, swatches for finishes. A choice applies at once, as one undo step; a type that would not fit is refused with
 * the reason. The panel always shows what the room is now. */
export function createFurnishingPanel({ document, getStudio, getSelection, sceneCommands, refresh, listen, studioCtx }: FurnishingPanelPorts) {
  requireStudioCtx(studioCtx, 'createFurnishingPanel');
  const root = document.createElement('div');
  root.className = 'fixture-panel furnishing-panel';
  let view: 'fixture-type' | 'fixture-finish' = 'fixture-type';
  const selected = (): StudioFurnishing | undefined => {
    const s = getSelection();
    return s?.kind === 'furnishing' ? getStudio()?.furnishings?.find(f => f.id === s.id) : undefined;
  };
  const card = (data: string, on: boolean, art: string, name: string, note: string) =>
    `<button type="button" class="fixture-choice" ${data} aria-pressed="${on}" title="${esc(name + ' · ' + note)}">${art}<b>${esc(name)}</b><small>${esc(note)}</small></button>`;

  function typeMarkup(f: StudioFurnishing) {
    return '<div class="fixture-choices" role="group" aria-label="Type">'
      + furnishingPiece(studioCtx, f).types().map(t => card(`data-furnishing-type="${t.id}"`, t.id === f.type, furnishingTypeArt(f.kind, t.size, t.name), t.name, t.note)).join('') + '</div>';
  }
  function finishMarkup(f: StudioFurnishing) {
    return furnishingPiece(studioCtx, f).finishGroups().map(({ id: group, choices }) => {
      const chosen = f[group] ?? choices[0]!.id;
      return `<b class="fixture-label">${FURNISHING_FINISH_NAMES[group]}</b><div class="wall-paint-swatches fixture-swatches" role="group" aria-label="${FURNISHING_FINISH_NAMES[group]}">`
        + choices.map(x => `<button type="button" data-furnishing-finish="${group}:${x.id}" aria-pressed="${x.id === chosen}" title="${esc(x.name)}">`
          + `<i style="background:${x.color}"></i><span>${esc(x.name)}</span></button>`).join('') + '</div>';
    }).join('');
  }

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
    refresh();
    render();
  });
  return { root, render, show(next: 'fixture-type' | 'fixture-finish') { view = next; render(); } };
}
