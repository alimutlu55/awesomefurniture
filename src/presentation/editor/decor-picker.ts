import { decorBadge, getDecor, type TargetZone } from '../../domain/materials/decor-catalog';
import { materialZoneFields, resolveMaterials, ACCESSORY_FINISHES } from '../../domain/materials/configured-materials';
import { designerPalettes } from '../../domain/materials/designer-palettes';
import { HANDLES } from '../../domain/wardrobe/handles';
import { createMaterialPanel } from './material-panel';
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
const zoneTitles: Record<TargetZone, string> = { carcass: 'carcass', fronts: 'fronts', drawers: 'drawer interiors', backing: 'back panels',
  worktop: 'worktop', backsplash: 'backsplash' };
const accessoryColours: Record<string, string> = { matte_black: '#242426', brushed_steel: '#b9bdc2', anodized_champagne: '#c2b69c' };
/** The swatch a decor shows on the brush: its scan, or its colour. */
const decorLook = (id: string) => { const sku = getDecor(id); return { colour: sku.pbr.baseHex, image: sku.pbr.swatchUrl ?? sku.pbr.textureUrl }; };
const finishLabels: Record<string, string> = { matte_black: 'Matte black', brushed_brass: 'Brushed brass',
  anodized_champagne: 'Anodized champagne', handleless_tip_on: 'Handleless · push-to-open', brushed_steel: 'Brushed steel' };

/** What the brush carries for a finish. */
const decorLoad = (zone: TargetZone, id: string): BrushLoad => ({ change: { kind: 'decor', zone, id }, ...decorLook(id), name: `${getDecor(id).name} ${zoneTitles[zone]}` });

/**
 * The Finish panel: the parts of the piece with their finishes and large real samples (material-panel.ts) first; the
 * rarer choices under More: designer palettes, fronts matching the carcass, drawer interiors, back panels, a kitchen's
 * backsplash, the doors' style, and the interior fittings' finish. Every finish chosen is also picked up by the brush, to
 * paint other pieces with a tap (paint-brush.ts).
 */
export function bindDecorPicker(root: HTMLElement, piece: Commands, brush?: BrushPorts) {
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
      colour: accessoryColours[finish] ?? '#888', name: `${finishLabels[finish] ?? finish} fittings` })),
  } as Commands;
  const panel = createMaterialPanel(document, {
    decor: (zone, id) => commands.setOwnDecor(zone, id),
    handleFinish: finish => commands.setHandleFinish(finish),
    handle: (kind, size) => commands.setHandle(kind, size),
    pieces: () => brush?.pieces() ?? 1,
    ...(brush ? { everyPiece: part => brush.everyPiece('zone' in part ? decorLoad(part.zone, part.id)
      : { change: { kind: 'handles', ...part }, colour: HANDLE_FINISH_DEFS.find(f => f.key === part.finish)?.colour ?? '#888', name: 'these handles' }) } : {}),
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
  const link = document.createElement('label'); link.className = 'decor-link';
  link.innerHTML = '<input type="checkbox" data-decor-link> Fronts match the inside';
  more.append(palettes, link);
  for (const [zone, title] of [['drawers', 'Drawer interiors'], ['backing', 'Back panels'], ['backsplash', 'Backsplash']] as const) {
    const section = document.createElement('details');
    section.dataset.decorSection = zone;
    section.innerHTML = `<summary>${title}<small data-decor-summary="${zone}"></small></summary>`;
    appendDecorBrowser(section, zone, title, commands.setOwnDecor);
    more.appendChild(section);
  }
  const linked = link.querySelector<HTMLInputElement>('[data-decor-link]')!;
  linked.onchange = () => commands.setLinkedDecors(linked.checked);
  // The doors' style, gap and overlay.
  appendDoorStyle(more, commands);
  const field = document.createElement('label'); field.className = 'decor-finish-field'; field.textContent = 'Interior fittings';
  const select = document.createElement('select'); select.dataset.materialFinish = 'accessory'; select.setAttribute('aria-label', 'Interior fittings finish');
  for (const value of ACCESSORY_FINISHES) { const option = document.createElement('option'); option.value = value; option.textContent = finishLabels[value]!; select.appendChild(option); }
  select.onchange = () => commands.setAccessoryFinish(select.value as typeof ACCESSORY_FINISHES[number]);
  field.appendChild(select); more.appendChild(field);
}

export function syncDecorPicker(root: HTMLElement, design: EditorDesign) {
  brushes.get(root)?.render();
  panels.get(root)?.sync(design);
  const materials = resolveMaterials(design);
  const ids = Object.fromEntries(Object.entries(materialZoneFields).map(([zone, field]) => [zone, materials[field]])) as Record<TargetZone, string | undefined>;
  for (const section of root.querySelectorAll<HTMLElement>('[data-decor-section]')) {
    const zone = section.dataset.decorSection as TargetZone;
    section.dataset.selectedDecor = ids[zone] ?? '';
    section.hidden = zone === 'backsplash' && design.product !== 'kitchen';
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-decor-id]')) {
    const selected = ids[button.dataset.decorZone as keyof typeof ids] === button.dataset.decorId;
    button.classList.toggle('on', selected); button.setAttribute('aria-pressed', String(selected));
  }
  for (const summary of root.querySelectorAll<HTMLElement>('[data-decor-summary]')) {
    const id = ids[summary.dataset.decorSummary as keyof typeof ids];
    summary.textContent = id ? decorBadge(getDecor(id)) : 'Same as the inside';
  }
  const linked = root.querySelector<HTMLInputElement>('[data-decor-link]');
  if (linked) linked.checked = materials.linkedDecors ?? false;
  const accessory = root.querySelector<HTMLSelectElement>('[data-material-finish="accessory"]');
  if (accessory) accessory.value = materials.internalAccessoryFinish;
  syncDoorStyle(root, design);
}
