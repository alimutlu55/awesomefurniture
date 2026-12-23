import type { createEditorModel } from '../../editing/application/projects/editor-model';
import type { createSceneCommands } from '../../layout/application/commands/scene-commands';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { standChoiceOf, type StandChoice } from '../../furniture/domain/stand-choice';
import { standChoices } from '../../furniture/domain/stand-choices';
import { takesWallStrips } from '../../furniture/domain/wardrobe/wall-strips';
import { choiceRow, syncChoiceRow } from '../../kit/presentation/choice-row';
import { createLegFields, legRows, legsEditOf } from '../../furniture/presentation/leg-fields';
import { bindPanelTabs } from '../../kit/presentation/panel-tabs';
import { createTopFields, topEditOf, topRows } from '../../furniture/presentation/top-fields';
import { createWallStripRows, type WallStripRowsPorts } from '../../layout/presentation/wall-strip-rows';

export interface LegsTopPanelPorts {
  readonly studioCtx: StudioContext;
  readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom').createEditorDom>;
  readonly model: Pick<ReturnType<typeof createEditorModel>, 'activeCabinet' | 'scene'>;
  readonly sceneCommands: Pick<ReturnType<typeof createSceneCommands>, 'setPieceStand' | 'setLegs' | 'setTop' | 'setWallStrip' | 'wallStripOffers'>;
  readonly lifetime: WallStripRowsPorts['lifetime'];
  refresh(): void;
}

/** The section of the settings panel it is shown as (furniture.css). */
export const LEGS_TOP = 'legs-top';
const STANDS: Readonly<Record<StandChoice, string>> = { plinth: 'Plinth', legs: 'Legs', floor: 'Floor', wall: 'Wall' };
const TABS = [['legs', 'Legs'], ['top', 'Top'], ['sides', 'Sides']] as const;

/**
 * Legs & top: what the chosen piece stands on and its legs (Legs), its top board (Top), and the strips that close the gap to
 * the walls and the ceiling (Sides). A tab with nothing to choose on this piece is not there. Each press is one command, one
 * undo step; what refuses it says why. A piece whose base and top are its run's (a kitchen unit) has no such tool.
 */
export function createLegsTopPanel({ studioCtx, dom, model, sceneCommands, lifetime, refresh }: LegsTopPanelPorts) {
  requireStudioCtx(studioCtx, 'createLegsTopPanel');
  const { syncTopFields } = createTopFields({ studioCtx }), { syncLegFields } = createLegFields({ studioCtx });
  const root = dom.document.createElement('section');
  root.className = 'hp legs-top';
  root.dataset.wardrobeControls = LEGS_TOP;
  root.innerHTML = '<div class="hp-head"><div class="hp-tabs" role="tablist" aria-label="Legs &amp; top">'
    + TABS.map(([key, label], i) => `<button type="button" role="tab" id="lt-tab-${key}" aria-controls="lt-${key}" aria-selected="${!i}"${i ? ' tabindex="-1"' : ''}>${label}</button>`).join('') + '</div></div>'
    + TABS.map(([key], i) => `<div id="lt-${key}" role="tabpanel" aria-labelledby="lt-tab-${key}"${i ? ' hidden' : ''}></div>`).join('');
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')], pages = [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')], [legs, top, sides] = pages as [HTMLElement, HTMLElement, HTMLElement];
  const showTab = bindPanelTabs(tabs, pages);
  legs.innerHTML = choiceRow('stand', 'Stands', 'stand-row') + legRows();
  top.innerHTML = topRows();
  const strips = createWallStripRows({ studioCtx, document: dom.document, lifetime, refresh, offers: () => sceneCommands.wallStripOffers(),
    set: (side, width) => { sceneCommands.setWallStrip(side, width); refresh(); } });
  sides.append(strips.root);
  lifetime.listen(root, 'click', (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    const stand = button.dataset.stand as StandChoice | undefined, legsEdit = legsEditOf(button), topEdit = topEditOf(button);
    if (stand) sceneCommands.setPieceStand(stand);
    else if (legsEdit) sceneCommands.setLegs(legsEdit);
    else if (topEdit) sceneCommands.setTop(topEdit);
    else return;
    refresh();
  });

  /** Shows the chosen piece's, while the panel is open: what it offers takes a design built for each choice. */
  function render() {
    const panel = dom.$('#left');
    if (panel.dataset.contextSection !== LEGS_TOP || !dom.$('#app').classList.contains('props-open') || !model.scene.wardrobes.length) return;
    if (!root.isConnected) dom.$('#left-body').append(root);
    const design = model.activeCabinet().state, stands = standChoices(studioCtx, design);
    syncChoiceRow(legs.querySelector<HTMLElement>('[data-stand-row]')!, 'stand', stands, STANDS, standChoiceOf(design));
    syncLegFields(legs, design);
    const has = [stands.length > 1, syncTopFields(top, design), takesWallStrips(design)];
    if (has[2]) strips.sync(design);
    tabs.forEach((tab, i) => { tab.hidden = !has[i]; });
    const shown = pages.findIndex(page => !page.hidden), first = has.indexOf(true);
    if (!has[shown] && first >= 0) showTab(first);
  }
  return { render };
}
