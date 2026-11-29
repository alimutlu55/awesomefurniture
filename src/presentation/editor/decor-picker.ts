import { decorBadge, getDecor, type TargetZone } from '../../domain/materials/decor-catalog';
import { materialZoneFields, resolveMaterials } from '../../domain/materials/configured-materials';
import { designerPalettes } from '../../domain/materials/designer-palettes';
import { HANDLES } from '../../domain/wardrobe/handles';
import { createMaterialPanel } from './material-panel';
import { createHandlesPanel, ACCESSORY_LOOKS } from './handles-panel';
import { appendDecorBrowser } from './decor-browser';
import { appendDoorStyle, syncDoorStyle } from './door-style-picker';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { createDesignCommands } from '../../application/commands/design-commands';
import type { BrushLoad } from './paint-brush.ports';
import { HANDLE_FINISH_DEFS } from '../../domain/wardrobe/handles';

type Commands = Pick<ReturnType<typeof createDesignCommands>, 'setDecor' | 'setOwnDecor' | 'setLinkedDecors' | 'setHandleFinish' | 'setHandle' | 'setAccessoryFinish' | 'applyDesignerPalette'
  | 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal'>;
/** The paint brush (paint-brush.ts): a finish chosen here is also picked up by the brush, to paint other pieces. */
export interface BrushPorts { take(load: BrushLoad): void; render(): void; everyPiece(load: BrushLoad): void; pieces(): number }
const brushes = new WeakMap<HTMLElement, BrushPorts>();
const panels = new WeakMap<HTMLElement, ReturnType<typeof createMaterialPanel>>();
const handlePanels = new WeakMap<HTMLElement, { panel: ReturnType<typeof createHandlesPanel>; root: HTMLElement }>();
const zoneTitles: Record<TargetZone, string> = { carcass: 'carcass', fronts: 'fronts', drawers: 'drawer interiors', backing: 'back panels',
  worktop: 'worktop', backsplash: 'backsplash' };
/** The swatch a decor shows on the brush: its scan, or its colour. */
const decorLook = (id: string) => { const sku = getDecor(id); return { colour: sku.pbr.baseHex, image: sku.pbr.swatchUrl ?? sku.pbr.textureUrl }; };
const finishLabels: Record<string, string> = { matte_black: 'Matte black', brushed_brass: 'Brushed brass',
  anodized_champagne: 'Anodized champagne', handleless_tip_on: 'Handleless · push-to-open', brushed_steel: 'Brushed steel' };

/** What the brush carries for a finish. */
const decorLoad = (zone: TargetZone, id: string): BrushLoad => ({ change: { kind: 'decor', zone, id }, ...decorLook(id), name: `${getDecor(id).name} ${zoneTitles[zone]}` });

/**
 * The Finish panel: the boards of the piece with their finishes and large real samples (material-panel.ts) first; the
 * rarer choices under More: designer palettes, drawer interiors and back panels. Given `handles`, the Doors & handles panel
 * (handles-panel.ts) is mounted there: the doors' style, the handle, its colour and size, the fittings' metal. Every finish
 * chosen is also picked up by the brush, to paint other pieces with a tap (paint-brush.ts).
 */
export function bindDecorPicker(root: HTMLElement, piece: Commands, brush?: BrushPorts, handles?: HTMLElement | null) {
  const document = root.ownerDocument;
  root.classList.add('decor-picker');
  root.replaceChildren();
  // A finish chosen goes on the selected piece at once, and the brush picks it up to paint other pieces with a tap.
  const loaded = <A extends unknown[]>(one: (...a: A) => unknown, load: (...a: A) => BrushLoad) => (...args: A) => {
    const result = one(...args);
    if (brush && result !== false) brush.take(load(...args));
    return result;
  };
  if (brush) brushes.set(root, brush);
  const commands = { ...piece,
    setDecor: loaded(piece.setDecor, decorLoad),
    setOwnDecor: loaded(piece.setOwnDecor, decorLoad),
    applyDesignerPalette: loaded(piece.applyDesignerPalette, id => {
      const palette = designerPalettes.find(p => p.id === id);
      return { change: { kind: 'palette', id }, ...decorLook(palette?.materials.frontDecorId ?? 'egger-h1318-st10'), name: palette?.name ?? 'Palette' };
    }),
    setHandleFinish: loaded(piece.setHandleFinish, finish => ({ change: { kind: 'handleFinish', finish },
      colour: HANDLE_FINISH_DEFS.find(f => f.key === finish)?.colour ?? '#888', name: `${finishLabels[finish] ?? finish} handles` })),
    setHandle: loaded(piece.setHandle, (handle, size) => ({ change: { kind: 'handle', handle, size }, colour: '#9a958c',
      name: `${HANDLES.find(h => h.key === handle)?.name ?? handle} handles` })),
    setAccessoryFinish: loaded(piece.setAccessoryFinish, finish => ({ change: { kind: 'accessory', finish },
      colour: ACCESSORY_LOOKS[finish].colour, name: `${finishLabels[finish] ?? finish} fittings` })),
  } as Commands;
  const panel = createMaterialPanel(document, {
    decor: (zone, id) => commands.setOwnDecor(zone, id),
    pieces: () => brush?.pieces() ?? 1,
    ...(brush ? { everyPiece: part => brush.everyPiece(decorLoad(part.zone, part.id)) } : {}),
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
    pieces: () => brush?.pieces() ?? 1,
    ...(brush ? { everyPiece: h => brush.everyPiece({ change: { kind: 'handles', ...h },
      colour: HANDLE_FINISH_DEFS.find(f => f.key === h.finish)?.colour ?? '#888', name: 'these handles' }) } : {}),
  });
  handles.replaceChildren(doors.element);
  appendDoorStyle(doors.doors, commands);
  handlePanels.set(root, { panel: doors, root: handles });
}

export function syncDecorPicker(root: HTMLElement, design: EditorDesign) {
  brushes.get(root)?.render();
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
