import { decorBadge, getDecor, type TargetZone } from '../../domain/materials/decor-catalog';
import { materialZoneFields, resolveMaterials, HANDLE_FINISHES, ACCESSORY_FINISHES } from '../../domain/materials/configured-materials';
import { designerPalettes } from '../../domain/materials/designer-palettes';
import { HANDLES, resolveHandle, type HandleKind, type HandleSize } from '../../domain/wardrobe/handles';
import { appendDecorBrowser } from './decor-browser';
import { appendDoorStyle, syncDoorStyle } from './door-style-picker';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { createDesignCommands } from '../../application/commands/design-commands';
import type { BrushLoad } from './paint-brush.ports';
import { HANDLE_FINISH_DEFS } from '../../domain/wardrobe/handles';

type Commands = Pick<ReturnType<typeof createDesignCommands>, 'setDecor' | 'setLinkedDecors' | 'setHandleFinish' | 'setHandle' | 'setAccessoryFinish' | 'applyDesignerPalette'
  | 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal'>;
/** The paint brush (paint-brush.ts): a finish chosen here is also picked up by the brush, to paint other pieces. */
export interface BrushPorts { take(load: BrushLoad): void; render(): void }
const brushes = new WeakMap<HTMLElement, BrushPorts>();
const zoneTitles: Record<TargetZone, string> = { carcass: 'carcass', fronts: 'fronts', drawers: 'drawer interiors', backing: 'back panels',
  worktop: 'worktop', backsplash: 'backsplash' };
const accessoryColours: Record<string, string> = { matte_black: '#242426', brushed_steel: '#b9bdc2', anodized_champagne: '#c2b69c' };
/** The swatch a decor shows on the brush: its scan, or its colour. */
const decorLook = (id: string) => { const sku = getDecor(id); return { colour: sku.pbr.baseHex, image: sku.pbr.swatchUrl ?? sku.pbr.textureUrl }; };
const finishLabels: Record<string, string> = { matte_black: 'Matte black', brushed_brass: 'Brushed brass',
  anodized_champagne: 'Anodized champagne', handleless_tip_on: 'Handleless · push-to-open', brushed_steel: 'Brushed steel' };

export function bindDecorPicker(root: HTMLElement, piece: Commands, brush?: BrushPorts) {
  const document = root.ownerDocument;
  root.classList.add('decor-picker');
  root.innerHTML = '<label class="decor-link"><input type="checkbox" data-decor-link> Match fronts to carcass</label>';
  // A finish chosen goes on the selected piece at once, and the brush picks it up to paint other pieces with a tap.
  const loaded = <A extends unknown[]>(one: (...a: A) => unknown, load: (...a: A) => BrushLoad) => (...args: A) => {
    const result = one(...args);
    if (brush && result !== false) brush.take(load(...args));
    return result;
  };
  if (brush) brushes.set(root, brush);
  const commands = { ...piece,
    setDecor: loaded(piece.setDecor, (zone, id) => ({ change: { kind: 'decor', zone, id }, ...decorLook(id), name: `${getDecor(id).name} ${zoneTitles[zone]}` })),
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
  const palettes = document.createElement('div'); palettes.className = 'decor-palettes';
  palettes.setAttribute('role', 'group'); palettes.setAttribute('aria-label', 'Designer palettes');
  for (const palette of designerPalettes) {
    const button = document.createElement('button'); button.type = 'button'; button.dataset.designerPalette = palette.id;
    button.textContent = palette.name; button.onclick = () => commands.applyDesignerPalette(palette.id); palettes.appendChild(button);
  }
  root.prepend(palettes);
  for (const [zone, title] of [['carcass', 'Inside / Carcass'], ['fronts', 'Exterior Fronts'], ['drawers', 'Drawer interiors'],
    ['backing', 'Back panels'], ['worktop', 'Worktop'], ['backsplash', 'Backsplash']] as const) {
    const section = document.createElement('details');
    section.dataset.decorSection = zone; section.open = zone === 'carcass';
    section.innerHTML = `<summary>${title}<small data-decor-summary="${zone}"></small></summary>`;
    appendDecorBrowser(section, zone, title, commands.setDecor);
    root.appendChild(section);
  }
  const linked = root.querySelector<HTMLInputElement>('[data-decor-link]')!;
  linked.onchange = () => commands.setLinkedDecors(linked.checked);
  // The doors' style, gap and overlay, before their handle.
  appendDoorStyle(root, commands);
  // The handle: its kind and size (from the handle registry), then its finish, in the same fields as the finishes.
  const handleField = (label: string, name: string) => {
    const field = document.createElement('label'); field.className = 'decor-finish-field'; field.textContent = label;
    const select = document.createElement('select'); select.dataset.handle = name; select.setAttribute('aria-label', label);
    field.appendChild(select); root.appendChild(field);
    return select;
  };
  const kind = handleField('Handle', 'kind'), size = handleField('Handle size', 'size');
  for (const h of HANDLES) { const option = document.createElement('option'); option.value = h.key; option.textContent = h.name; kind.appendChild(option); }
  const sizeOf = (value: string): HandleSize => value === 'full' ? 'full' : Number(value);
  kind.onchange = () => commands.setHandle(kind.value as HandleKind, sizeOf(size.value));
  size.onchange = () => commands.setHandle(kind.value as HandleKind, sizeOf(size.value));
  for (const [key, label, values] of [['handle', 'Handle finish', HANDLE_FINISHES], ['accessory', 'Internal accessories', ACCESSORY_FINISHES]] as const) {
    const field = document.createElement('label'); field.className = 'decor-finish-field'; field.textContent = label;
    const select = document.createElement('select'); select.dataset.materialFinish = key; select.setAttribute('aria-label', label);
    for (const value of values) { const option = document.createElement('option'); option.value = value; option.textContent = finishLabels[value]!; select.appendChild(option); }
    select.onchange = () => key === 'handle' ? commands.setHandleFinish(select.value as typeof HANDLE_FINISHES[number])
      : commands.setAccessoryFinish(select.value as typeof ACCESSORY_FINISHES[number]);
    field.appendChild(select); root.appendChild(field);
  }
}

export function syncDecorPicker(root: HTMLElement, design: EditorDesign) {
  brushes.get(root)?.render();
  const materials = resolveMaterials(design);
  const ids = Object.fromEntries(Object.entries(materialZoneFields).map(([zone, field]) => [zone, materials[field]])) as Record<TargetZone, string | undefined>;
  for (const section of root.querySelectorAll<HTMLElement>('[data-decor-section]')) {
    const zone = section.dataset.decorSection as TargetZone;
    section.dataset.selectedDecor = ids[zone] ?? '';
    section.hidden = (zone === 'worktop' || zone === 'backsplash') && design.product !== 'kitchen';
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-decor-id]')) {
    const selected = ids[button.dataset.decorZone as keyof typeof ids] === button.dataset.decorId;
    button.classList.toggle('on', selected); button.setAttribute('aria-pressed', String(selected));
  }
  for (const summary of root.querySelectorAll<HTMLElement>('[data-decor-summary]')) {
    const id = ids[summary.dataset.decorSummary as keyof typeof ids];
    summary.textContent = id ? decorBadge(getDecor(id)) : 'Match carcass';
  }
  const linked = root.querySelector<HTMLInputElement>('[data-decor-link]');
  if (linked) linked.checked = materials.linkedDecors ?? false;
  const handle = root.querySelector<HTMLSelectElement>('[data-material-finish="handle"]');
  const accessory = root.querySelector<HTMLSelectElement>('[data-material-finish="accessory"]');
  if (handle) handle.value = materials.handleFinish;
  const current = resolveHandle(materials), kind = root.querySelector<HTMLSelectElement>('[data-handle="kind"]'), size = root.querySelector<HTMLSelectElement>('[data-handle="size"]');
  if (kind) { kind.value = current.kind.key; kind.disabled = current.none; }
  if (size) {
    // Only the sizes this kind comes in; a knob has none, so the field hides.
    size.replaceChildren(...(current.kind.sizes as readonly HandleSize[]).map(s => {
      const option = root.ownerDocument.createElement('option'); option.value = String(s); option.textContent = s === 'full' ? 'Full height' : s + ' mm'; return option;
    }));
    size.value = String(current.size ?? ''); size.disabled = current.none;
    size.closest<HTMLElement>('.decor-finish-field')!.hidden = current.kind.sizes.length === 0;
  }
  if (accessory) accessory.value = materials.internalAccessoryFinish;
  syncDoorStyle(root, design);
}
