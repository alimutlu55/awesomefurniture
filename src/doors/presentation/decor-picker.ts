import type { TargetZone } from '../../design/domain/wardrobe/material-choices';
import { type StudioContext, requireStudioCtx } from '../../catalogue/domain/studio-context';
import { decorBadge, getDecor, swatchPicture } from '../../catalogue/domain/materials/decor-catalog';
import { boardFinishZones, materialZoneFields, resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { chosenBoard } from '../../catalogue/domain/materials/material-stocks';
import { drawerBoards } from '../../furniture/domain/make/drawer-stock';
import { isSingleBoardUnit } from '../../design/domain/kitchen/kitchen-units';
import { offeredPalettes } from '../../catalogue/domain/materials/designer-palettes';
import { createMaterialPanel, type MaterialPanelPorts } from '../../furniture/presentation/material-panel';
import { createHandlesPanel } from '../../furniture/presentation/handles-panel';
import { appendDecorBrowser } from '../../furniture/presentation/decor-browser';
import { appendDoorStyle, createDoorStylePicker } from './door-style-picker';
import { appendEqualDoors } from '../../furniture/presentation/equal-doors-offer';
import { frontStyle } from '../../furniture/domain/wardrobe/front-styles';
import { madeIn } from '../../catalogue/domain/wardrobe/front-style-items';
import { appendDrawers, createDrawersTab } from './drawers-tab';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { PieceDesignCommands } from '../../furniture/application/commands/piece-design-commands';
import type { DoorCommands } from '../application/commands/door-commands';
import type { PickLoad } from '../../furniture/presentation/piece-picker.ports';
import { handleFinishDef } from '../../catalogue/domain/wardrobe/handles';
import { createSlidingDoorsPanel, syncSlidingDoors, type SlidingPanelCommands } from './sliding-doors-panel';

type Commands = Pick<PieceDesignCommands & DoorCommands, 'setDecor' | 'finishCabinet' | 'setOwnDecor' | 'setLinkedDecors' | 'setHandleFinish' | 'setHandle' | 'setAccessoryFinish' | 'applyDesignerPalette'
  | 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal' | 'setDrawerSizing' | 'setDrawerFronts' | 'makeDoorsEqual'> & SlidingPanelCommands;
/** Select in the panels: the pieces a person picks take the shown finish (piece-picker.ts). */
export interface AllPorts extends Pick<MaterialPanelPorts, 'pieces' | 'several'> {
  pick(load: PickLoad): void;
  /** Opens the Finish panel, from another panel. */
  openFinish(): void;
}
/** The Finish panel's decor picker, offering the studio's materials. */
export function createDecorPicker({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDecorPicker');
  const { appendSlidingDoors } = createSlidingDoorsPanel({ studioCtx });
  const { syncDoorStyle } = createDoorStylePicker({ studioCtx }), { syncDrawers } = createDrawersTab({ studioCtx });
  const decorPick = (zone: TargetZone, id: string): PickLoad => {
    const sku = getDecor(studioCtx, id);
    return { change: { kind: 'decor', zone, id }, colour: sku.pbr.baseHex, image: swatchPicture(sku), name: sku.name };
  };

  /**
   * The Finish panel: the boards of the piece with their finishes and large real samples (material-panel.ts) first; the
   * rarer choices under More: designer palettes, drawer interiors and back panels. Given `handles`, the Fronts panel
   * (handles-panel.ts) is mounted there: the doors' style, the handle, its colour and size, the fittings' metal. A finish
   * chosen goes on the selected piece; All puts it on every piece.
   */
  function bindDecorPicker(root: HTMLElement, piece: Commands, all: AllPorts | undefined, handles: HTMLElement | null | undefined) {
    const document = root.ownerDocument;
    root.classList.add('decor-picker');
    root.replaceChildren();
    const commands = piece;
    const materials = studioCtx.offered('materials').map(entry => entry.item);
    const visiblePalettes = offeredPalettes(materials);
    const panel = createMaterialPanel(studioCtx, document, {
      decor: (zone, id) => commands.setOwnDecor(zone, id),
      whole: id => commands.finishCabinet(id),
      palette: id => commands.applyDesignerPalette(id),
      palettes: visiblePalettes,
      pieces: () => all?.pieces() ?? 1,
      several: () => all?.several() ?? null,
      materials,
      ...(all ? { pick: part => all.pick(decorPick(part.zone, part.id)) } : {}),
    });
    panels.set(root, panel);
    root.append(panel.element);
    // More: what is chosen less often. Beside the room it all stands in the section itself (material-panel.ts).
    const more = document.createElement('details');
    more.className = 'mp-more-section sheet-only';
    more.innerHTML = '<summary>More</summary>';
    root.append(more);
    const palettes = document.createElement('div'); palettes.className = 'decor-palettes';
    palettes.setAttribute('role', 'group'); palettes.setAttribute('aria-label', 'Designer palettes');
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
      // A drawer's box is cut from what the piece's own runners take.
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
    appendDrawers(doors.drawers, commands);
    appendDoorStyle(doors.style, commands, studioCtx, key => {
      const style = frontStyle(studioCtx, key);
      if (!style) return;
      panel.only(style.name, sku => madeIn(style, sku));
      all?.openFinish();
    });
    appendSlidingDoors(doors.doors, commands);
    appendEqualDoors(doors.doors, commands);
    handlePanels.set(root, { panel: doors, root: handles, limits: studioCtx.limits });
  }

  function syncDecorPicker(root: HTMLElement, design: EditorDesign) {
    panels.get(root)?.sync(design);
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
    if (doors) { doors.panel.sync(design, syncDrawers(doors.panel.drawers, design)); syncDoorStyle(doors.root, design, doors.limits); syncSlidingDoors(doors.panel.doors, design); }
  }
  return { bindDecorPicker, syncDecorPicker };
}
const panels = new WeakMap<HTMLElement, ReturnType<typeof createMaterialPanel>>();
/** Each picker's lists of boards under More, and the piece they are for. */
const boardLists = new WeakMap<HTMLElement, readonly ReturnType<typeof appendDecorBrowser>[]>();
const shown = new WeakMap<HTMLElement, EditorDesign>();
/** Each picker's Fronts panel, and what its catalog allows the doors' gap to be (B69). */
const handlePanels = new WeakMap<HTMLElement, { panel: ReturnType<typeof createHandlesPanel>; root: HTMLElement; limits: StudioContext['limits'] }>();

export function enterFinish(root: HTMLElement) { panels.get(root)?.enter(); }
export function enterDoors(root: HTMLElement) { handlePanels.get(root)?.panel.enter(); }
export function offerDoors(root: HTMLElement, takes: boolean) { handlePanels.get(root)?.panel.offerDoors(takes); }
