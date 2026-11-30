import { decorBadge, getDecor, type TargetZone } from '../../domain/materials/decor-catalog';
import { materialZoneFields, resolveMaterials } from '../../domain/materials/configured-materials';
import { designerPalettes } from '../../domain/materials/designer-palettes';
import { createMaterialPanel } from './material-panel';
import { createHandlesPanel } from './handles-panel';
import { appendDecorBrowser } from './decor-browser';
import { appendDoorStyle, syncDoorStyle } from './door-style-picker';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { createDesignCommands } from '../../application/commands/design-commands';
import type { PaintChange } from '../../application/commands/paint-commands';

type Commands = Pick<ReturnType<typeof createDesignCommands>, 'setDecor' | 'setOwnDecor' | 'setLinkedDecors' | 'setHandleFinish' | 'setHandle' | 'setAccessoryFinish' | 'applyDesignerPalette'
  | 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal'>;
/** All in the panels: the shown finish on every piece of the scene, in one undo step. */
export interface AllPorts { everyPiece(change: PaintChange): void; pieces(): number }
const panels = new WeakMap<HTMLElement, ReturnType<typeof createMaterialPanel>>();
const handlePanels = new WeakMap<HTMLElement, { panel: ReturnType<typeof createHandlesPanel>; root: HTMLElement }>();

/**
 * The Finish panel: the boards of the piece with their finishes and large real samples (material-panel.ts) first; the
 * rarer choices under More: designer palettes, drawer interiors and back panels. Given `handles`, the Doors & handles panel
 * (handles-panel.ts) is mounted there: the doors' style, the handle, its colour and size, the fittings' metal. A finish
 * chosen goes on the selected piece; All puts it on every piece.
 */
export function bindDecorPicker(root: HTMLElement, piece: Commands, all?: AllPorts, handles?: HTMLElement | null) {
  const document = root.ownerDocument;
  root.classList.add('decor-picker');
  root.replaceChildren();
  const commands = piece;
  const panel = createMaterialPanel(document, {
    decor: (zone, id) => commands.setOwnDecor(zone, id),
    pieces: () => all?.pieces() ?? 1,
    ...(all ? { everyPiece: part => all.everyPiece({ kind: 'decor', ...part }) } : {}),
  });
  panels.set(root, panel);
  root.append(panel.element);
  // More: what is chosen less often.
  const more = document.createElement('details');
  more.className = 'mp-more-section';
  more.innerHTML = '<summary>More</summary>';
  root.append(more);
  const palettes = document.createElement('div'); palettes.className = 'decor-palettes';
  palettes.setAttribute('role', 'group'); palettes.setAttribute('aria-label', 'Designer palettes');
  for (const palette of designerPalettes) {
    const button = document.createElement('button'); button.type = 'button'; button.dataset.designerPalette = palette.id;
    button.textContent = palette.name; button.onclick = () => commands.applyDesignerPalette(palette.id); palettes.appendChild(button);
  }
  more.append(palettes);
  for (const [zone, title] of [['drawers', 'Drawer interiors'], ['backing', 'Back panels']] as const) {
    const section = document.createElement('details');
    section.dataset.decorSection = zone;
    section.innerHTML = `<summary>${title}<small data-decor-summary="${zone}"></small></summary>`;
    appendDecorBrowser(section, zone, title, commands.setOwnDecor);
    more.appendChild(section);
  }
  if (!handles) return;
  const doors = createHandlesPanel(document, {
    handleFinish: finish => commands.setHandleFinish(finish),
    handle: (kind, size) => commands.setHandle(kind, size),
    accessory: finish => commands.setAccessoryFinish(finish),
    pieces: () => all?.pieces() ?? 1,
    ...(all ? { everyPiece: h => all.everyPiece({ kind: 'handles', ...h }) } : {}),
  });
  handles.replaceChildren(doors.element);
  appendDoorStyle(doors.doors, commands);
  handlePanels.set(root, { panel: doors, root: handles });
}

export function syncDecorPicker(root: HTMLElement, design: EditorDesign) {
  panels.get(root)?.sync(design);
  const materials = resolveMaterials(design);
  const ids = Object.fromEntries(Object.entries(materialZoneFields).map(([zone, field]) => [zone, materials[field]])) as Record<TargetZone, string | undefined>;
  for (const section of root.querySelectorAll<HTMLElement>('[data-decor-section]')) {
    const zone = section.dataset.decorSection as TargetZone;
    section.dataset.selectedDecor = ids[zone] ?? '';
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-decor-id]')) {
    const selected = ids[button.dataset.decorZone as keyof typeof ids] === button.dataset.decorId;
    button.classList.toggle('on', selected); button.setAttribute('aria-pressed', String(selected));
  }
  for (const summary of root.querySelectorAll<HTMLElement>('[data-decor-summary]')) {
    const id = ids[summary.dataset.decorSummary as keyof typeof ids];
    summary.textContent = id ? decorBadge(getDecor(id)) : 'Same as the inside';
  }
  const doors = handlePanels.get(root);
  if (doors) { doors.panel.sync(design); syncDoorStyle(doors.root, design); }
}
