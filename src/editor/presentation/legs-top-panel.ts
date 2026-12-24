import type { EditorModel } from '../../editing/application/projects/editor-model';
import type { createSceneCommands } from '../../layout/application/commands/scene-commands';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { standChoiceOf, type StandChoice } from '../../furniture/domain/stand-choice';
import { standChoices } from '../../furniture/domain/stand-choices';
import { takesWallStrips } from '../../furniture/domain/wardrobe/wall-strips';
import { plinthOf } from '../../furniture/domain/wardrobe/plinth-values';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { catalogPhoto } from '../../furniture/presentation/catalog-art';
import { choiceRow, syncChoiceRow } from '../../kit/presentation/choice-row';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';
import { card, cardGrid, groupHeading } from '../../kit/presentation/section-parts';
import { createLegFields, legRows, legsEditOf } from '../../furniture/presentation/leg-fields';
import { bindPanelTabs } from '../../kit/presentation/panel-tabs';
import { createTopFields, topEditOf, topRows } from '../../furniture/presentation/top-fields';
import { createWallStripRows, type WallStripRowsPorts } from '../../layout/presentation/wall-strip-rows';

export interface LegsTopPanelPorts {
  readonly studioCtx: StudioContext;
  readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom').createEditorDom>;
  readonly model: Pick<EditorModel, 'activeCabinet' | 'scene'>;
  readonly sceneCommands: Pick<ReturnType<typeof createSceneCommands>, 'setPieceStand' | 'setLegs' | 'setTop' | 'setWallStrip' | 'wallStripOffers' | 'wallsAround'>;
  readonly lifetime: WallStripRowsPorts['lifetime'];
}

/** The section of the settings panel it is shown as (furniture.css). */
export const LEGS_TOP = 'legs-top';
const STANDS: Readonly<Record<StandChoice, string>> = { plinth: 'Plinth', legs: 'Legs', floor: 'Floor', wall: 'Wall' };
/** Beside the room each way is a card: its picture, and what it means. */
const STAND_CARDS: Readonly<Record<StandChoice, { readonly picture: string; readonly note: string }>> = {
  plinth: { picture: 'shape-regular', note: 'A closed base' }, legs: { picture: 'kitchen-base-empty', note: 'The floor in sight' },
  floor: { picture: 'piece-dressing-hanging-empty', note: 'Nothing under it' }, wall: { picture: 'kitchen-shelf', note: 'Hangs free' },
};
const TABS = [['legs', 'Legs'], ['top', 'Top'], ['sides', 'Sides']] as const;

/**
 * Legs & top: what the chosen piece stands on and its legs (Legs), its top board (Top), and the strips that close the gap to
 * the walls and the ceiling (Sides). A tab with nothing to choose on this piece is not there. Each press is one command, one
 * undo step; what refuses it says why. Beside the room it is one page without tabs, how the piece stands in cards. A piece whose base and top are its run's (a kitchen unit) has no such tool.
 */
export function createLegsTopPanel({ studioCtx, dom, model, sceneCommands, lifetime }: LegsTopPanelPorts) {
  requireStudioCtx(studioCtx, 'createLegsTopPanel');
  const { syncTopFields } = createTopFields({ studioCtx }), { syncLegFields } = createLegFields({ studioCtx });
  const root = dom.document.createElement('section');
  root.className = 'hp legs-top';
  root.dataset.wardrobeControls = LEGS_TOP;
  root.innerHTML = '<div class="hp-head sheet-only"><div class="hp-tabs" role="tablist" aria-label="Legs &amp; top">'
    + TABS.map(([key, label], i) => `<button type="button" role="tab" id="lt-tab-${key}" aria-controls="lt-${key}" aria-selected="${!i}"${i ? ' tabindex="-1"' : ''}>${label}</button>`).join('') + '</div></div>'
    + TABS.map(([key], i) => `<div id="lt-${key}" role="tabpanel" aria-labelledby="lt-tab-${key}"${i ? ' hidden' : ''}></div>`).join('');
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')], pages = [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')], [legs, top, sides] = pages as [HTMLElement, HTMLElement, HTMLElement];
  const showTab = bindPanelTabs(tabs, pages, { allBeside: true });
  legs.innerHTML = groupHeading('Stands on') + '<div class="bar-only" data-stand-cards></div>' + choiceRow('stand', 'Stands', 'stand-row sheet-only') + legRows();
  top.innerHTML = groupHeading('Its top') + topRows();
  const cards = legs.querySelector<HTMLElement>('[data-stand-cards]')!, headings = [legs, top].map(page => page.querySelector<HTMLElement>('.bar-head')!);
  const strips = createWallStripRows({ studioCtx, document: dom.document, lifetime, render, offers: () => sceneCommands.wallStripOffers(), around: () => sceneCommands.wallsAround(),
    set: (side, width) => sceneCommands.setWallStrip(side, width) });
  sides.append(strips.root);
  lifetime.listen(root, 'click', (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    const stand = button.dataset.stand as StandChoice | undefined, legsEdit = legsEditOf(button), topEdit = topEditOf(button);
    if (stand) sceneCommands.setPieceStand(stand);
    else if (legsEdit) sceneCommands.setLegs(legsEdit);
    else if (topEdit) sceneCommands.setTop(topEdit);
  });

  let drawn = '';
  function syncStandCards(design: EditorDesign, stands: readonly StandChoice[]) {
    const now = standChoiceOf(design), raised = plinthOf(design);
    const markup = stands.length < 2 ? '' : cardGrid(stands.map(stand => card({ attributes: `data-stand="${stand}"`, art: catalogPhoto(STAND_CARDS[stand].picture), name: STANDS[stand],
      note: stand === now && raised ? `${lengthWithUnit(raised)} high` : STAND_CARDS[stand].note, on: stand === now })));
    if (markup === drawn) return;
    // A press draws the cards again: the person stays on the one they pressed.
    const at = (cards.getRootNode() as Document | ShadowRoot).activeElement?.closest<HTMLElement>('[data-stand]')?.dataset.stand;
    cards.innerHTML = drawn = markup;
    if (at) cards.querySelector<HTMLElement>(`[data-stand="${at}"]`)?.focus({ preventScroll: true });
  }

  /** Shows the chosen piece's, while the panel is open: what it offers takes a design built for each choice. */
  function render() {
    const panel = dom.$('#left');
    if (panel.dataset.contextSection !== LEGS_TOP || !dom.$('#app').classList.contains('props-open') || !model.scene.wardrobes.length) return;
    if (!root.isConnected) dom.$('#left-body').append(root);
    const design = model.activeCabinet().state, stands = standChoices(studioCtx, design);
    syncChoiceRow(legs.querySelector<HTMLElement>('[data-stand-row]')!, 'stand', stands, STANDS, standChoiceOf(design));
    syncStandCards(design, stands);
    syncLegFields(legs, design);
    const has = [stands.length > 1, syncTopFields(top, design), takesWallStrips(design)];
    if (has[2]) strips.sync(design);
    tabs.forEach((tab, i) => { tab.hidden = !has[i]; });
    [...headings, strips.root].forEach((part, i) => { part.hidden = !has[i]; });
    const shown = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true'), first = has.indexOf(true);
    if (!has[shown] && first >= 0) showTab(first);
  }
  return { render };
}
