import { type StudioContext, requireStudioCtx } from '../../domain/catalog/studio-context';
import { decorBadge, getDecor, type TargetZone } from '../../domain/materials/decor-catalog';
import { boardFinishZones, materialZoneFields, resolveMaterials } from '../../domain/materials/configured-materials';
import { chosenBoard } from '../../domain/materials/material-stocks';
import { drawerBoards } from '../../domain/make/drawer-stock';
import { isSingleBoardUnit } from '../../domain/kitchen/kitchen-units';
import { offeredPalettes } from '../../domain/materials/designer-palettes';
import { createMaterialPanel } from './material-panel';
import { createHandlesPanel } from './handles-panel';
import { appendDecorBrowser } from './decor-browser';
import { appendDoorStyle, createDoorStylePicker } from './door-style-picker';
import { appendEqualDoors } from './equal-doors-offer';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { createDesignCommands } from '../../application/commands/design-commands';
import type { PickLoad } from './piece-picker.ports';
import { createStyleCards, type StyleCardsPorts } from './style-cards';
import { handleFinishDef } from '../../domain/wardrobe/handles';
import { createDrawerRunnerRow } from './drawer-runner-row';
import { createSlidingDoorsPanel, syncSlidingDoors, type SlidingPanelCommands } from './sliding-doors-panel';

type Commands = Pick<ReturnType<typeof createDesignCommands>, 'setDecor' | 'finishCabinet' | 'setOwnDecor' | 'setLinkedDecors' | 'setHandleFinish' | 'setHandle' | 'setAccessoryFinish' | 'applyDesignerPalette'
  | 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal' | 'setDrawerSizing' | 'makeDoorsEqual' | 'setDrawerRunner'> & SlidingPanelCommands;
/** Select in the panels: the pieces a person picks take the shown finish (piece-picker.ts). */
export interface AllPorts { pick(load: PickLoad): void; pieces(): number }
/** The Finish panel's decor picker, offering the studio's materials. */
export function createDecorPicker({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDecorPicker');
  const { appendSlidingDoors } = createSlidingDoorsPanel({ studioCtx });
  const { syncDoorStyle } = createDoorStylePicker({ studioCtx });
  const { appendDrawerRunners, syncDrawerRunners } = createDrawerRunnerRow({ studioCtx });
  const decorPick = (zone: TargetZone, id: string): PickLoad => {
    const sku = getDecor(studioCtx, id);
    return { change: { kind: 'decor', zone, id }, colour: sku.pbr.baseHex, image: sku.pbr.swatchUrl ?? sku.pbr.textureUrl, name: sku.name };
  };

  /**
   * The Finish panel: the finished styles (style-cards.ts), then the boards of the piece with their finishes and large real
   * samples (material-panel.ts); the rarer choices under More: designer palettes, drawer interiors and back panels. Given `handles`, the Fronts panel
   * (handles-panel.ts) is mounted there: the doors' style, the handle, its colour and size, the fittings' metal. A finish
   * chosen goes on the selected piece; All puts it on every piece.
   */
  function bindDecorPicker(root: HTMLElement, piece: Commands, all: AllPorts | undefined, handles: HTMLElement | null | undefined, style?: Omit<StyleCardsPorts, 'studioCtx'>) {
    const document = root.ownerDocument;
    root.classList.add('decor-picker');
    root.replaceChildren();
    const commands = piece;
    const materials = studioCtx.offered('materials').map(entry => entry.item);
    const panel = createMaterialPanel(studioCtx, document, {
      decor: (zone, id) => commands.setOwnDecor(zone, id),
      whole: id => commands.finishCabinet(id),
      pieces: () => all?.pieces() ?? 1,
      materials,
      ...(all ? { pick: part => all.pick(decorPick(part.zone, part.id)) } : {}),
    });
    panels.set(root, panel);
    if (style) {
      const cards = createStyleCards(document, { studioCtx, ...style });
      styleCards.set(root, cards);
      root.append(cards.element);
    }
    root.append(panel.element);
    // More: what is chosen less often.
    const more = document.createElement('details');
    more.className = 'mp-more-section';
    more.innerHTML = '<summary>More</summary>';
    root.append(more);
    const palettes = document.createElement('div'); palettes.className = 'decor-palettes';
    palettes.setAttribute('role', 'group'); palettes.setAttribute('aria-label', 'Designer palettes');
    const visiblePalettes = offeredPalettes(materials);
    for (const palette of visiblePalettes) {
      const button = document.createElement('button'); button.type = 'button'; button.dataset.designerPalette = palette.id;
      button.textContent = palette.name; button.onclick = () => commands.applyDesignerPalette(palette.id); palettes.appendChild(button);
    }
    if (visiblePalettes.length) more.append(palettes);
    const browsers: ReturnType<typeof appendDecorBrowser>[] = [];
    boardLists.set(root, browsers);
    for (const [zone, title] of [['drawers', 'Drawer interiors'], ['backing', 'Back panels']] as const) {
      const section = document.createElement('details');
      section.dataset.decorSection = zone;
      section.innerHTML = `<summary>${title}<small data-decor-summary="${zone}"></small></summary>`;
      // A drawer's box is cut from what the piece's own runners take: another runner, another list.
      const listed = () => { const design = shown.get(root); return zone === 'drawers' && design ? drawerBoards(studioCtx, design, materials) : materials; };
      browsers.push(appendDecorBrowser(section, zone, title, commands.setOwnDecor, listed));
      more.appendChild(section);
    }
    if (!handles) return;
    const doors = createHandlesPanel(document, {
      studioCtx,
      handleFinish: finish => commands.setHandleFinish(finish),
      handle: (kind, size, finish) => commands.setHandle(kind, size, finish),
      accessory: finish => commands.setAccessoryFinish(finish),
      pieces: () => all?.pieces() ?? 1,
      ...(all ? { pick: h => all.pick({ change: { kind: 'handles', ...h },
        colour: handleFinishDef(studioCtx, h.finish).colour, name: 'these handles' }) } : {}),
    });
    handles.replaceChildren(doors.element);
    appendEqualDoors(doors.doors, commands);
    appendDoorStyle(doors.style, commands, studioCtx);
    appendDrawerRunners(doors.style, id => commands.setDrawerRunner(id));
    appendSlidingDoors(doors.doors, commands);
    handlePanels.set(root, { panel: doors, root: handles, limits: studioCtx.limits });
  }

  function syncDecorPicker(root: HTMLElement, design: EditorDesign) {
    panels.get(root)?.sync(design);
    styleCards.get(root)?.sync();
    shown.set(root, design);
    const materials = resolveMaterials(design), zones = boardFinishZones(design), single = isSingleBoardUnit(design);
    const more = root.querySelector<HTMLElement>('.mp-more-section');
    if (more) more.hidden = single;
    const ids = Object.fromEntries(Object.entries(materialZoneFields).map(([zone, field]) => [zone, materials[field] && chosenBoard(studioCtx, materials[field]!)])) as Record<TargetZone, string | undefined>;
    for (const section of root.querySelectorAll<HTMLElement>('[data-decor-section]')) {
      const zone = section.dataset.decorSection as TargetZone;
      section.hidden = !zones.includes(zone);
      section.dataset.selectedDecor = ids[zone] ?? '';
    }
    for (const list of boardLists.get(root) ?? []) list.sync();
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-decor-id]')) {
      const selected = ids[button.dataset.decorZone as keyof typeof ids] === button.dataset.decorId;
      button.classList.toggle('on', selected); button.setAttribute('aria-pressed', String(selected));
    }
    for (const summary of root.querySelectorAll<HTMLElement>('[data-decor-summary]')) {
      const id = materials[materialZoneFields[summary.dataset.decorSummary as TargetZone]];
      summary.textContent = id ? decorBadge(getDecor(studioCtx, id)) : 'Same as the inside';
    }
    const doors = handlePanels.get(root);
    if (doors) { doors.panel.sync(design); syncDoorStyle(doors.root, design, doors.limits); syncDrawerRunners(doors.panel.doors, design); syncSlidingDoors(doors.panel.doors, design); }
  }
  return { bindDecorPicker, syncDecorPicker };
}
const panels = new WeakMap<HTMLElement, ReturnType<typeof createMaterialPanel>>();
const styleCards = new WeakMap<HTMLElement, ReturnType<typeof createStyleCards>>();
/** Each picker's lists of boards under More, and the piece they are for. */
const boardLists = new WeakMap<HTMLElement, readonly ReturnType<typeof appendDecorBrowser>[]>();
const shown = new WeakMap<HTMLElement, EditorDesign>();
/** Each picker's Fronts panel, and what its catalog allows the doors' gap to be (B69). */
const handlePanels = new WeakMap<HTMLElement, { panel: ReturnType<typeof createHandlesPanel>; root: HTMLElement; limits: StudioContext['limits'] }>();

export function enterFinish(root: HTMLElement) { panels.get(root)?.enter(); styleCards.get(root)?.sync(); }
export function enterDoors(root: HTMLElement) { handlePanels.get(root)?.panel.enter(); }
export function offerDoors(root: HTMLElement, takes: boolean) { handlePanels.get(root)?.panel.offerDoors(takes); }
