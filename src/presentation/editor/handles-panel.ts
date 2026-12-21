import type { StudioContext } from '../../domain/catalog/studio-context';
import { accessoryFinishDef, resolveMaterials, type AccessoryFinish, type HandleFinish } from '../../domain/materials/configured-materials';
import type { MetalFinishDef } from '../../domain/hardware/handles-hardware';
import { PUSH_TO_OPEN, handleFinishDef, resolveHandle, handleSizeFits, type HandleSize } from '../../domain/wardrobe/handles';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { slides, slidingPull } from '../../domain/wardrobe/sliding-doors';
import { keptFirst } from './kept-choice';
import { esc } from './leaf-popover-cards';
import { handleArt, pushArt, showHandleFinish } from './handle-art';
import { madeStyle, styleGrips } from '../../domain/wardrobe/front-styles';

export interface HandlesPanelPorts {
  handleFinish(finish: HandleFinish): void;
  handle(kind: string, size?: HandleSize, finish?: HandleFinish): void;
  accessory(finish: AccessoryFinish): void;
  /** Picks the pieces that take these handles (piece-picker.ts); absent or 1 piece: no Select. */
  pick?(handles: { finish: HandleFinish; handle: string; size?: HandleSize | undefined }): void;
  pieces(): number;
  /** The business's catalog: the handles it offers. */
  studioCtx: StudioContext;
}

/**
 * Doors & handles: the doors' style (mounted in `.hp-doors` by door-style-picker.ts), the handle as pictures (push to open
 * among them), its colour as round swatches, its size, which side the doors hang (mounted in `.hp-hang` by the door
 * bindings), and the metal of the fittings inside. A tap applies at once; All gives every piece these handles.
 */
export function createHandlesPanel(document: Document, ports: HandlesPanelPorts) {
  const offeredHandles = ports.studioCtx.offered('handles').map(entry => entry.item);
  // The finishes the business offers (B82): push to open is a card among the handles, only where it is offered; the
  // others are colours. A handle comes back from push to open in the first colour.
  const finishes = ports.studioCtx.offered('handle-finishes').map(entry => entry.item);
  const colours = finishes.filter(f => f.key !== PUSH_TO_OPEN), pushOffered = finishes.length > colours.length;
  const firstColour = colours[0]?.key;
  const fittings = ports.studioCtx.offered('accessory-finishes').map(entry => entry.item);
  const panel = document.createElement('div');
  panel.className = 'hp';
  const dot = (attr: string, f: MetalFinishDef, on?: boolean) => {
    const name = esc(f.name), look = f.swatch ? `${f.colour} url(&quot;${esc(f.swatch)}&quot;) center/cover` : f.colour;
    const state = on === undefined ? '' : on ? ' on" aria-pressed="true' : '" aria-pressed="false';
    return `<button type="button" class="hp-dot${state}" data-${attr}="${esc(f.key)}" aria-label="${name}"><i style="background:${look}" aria-hidden="true"></i><span>${name}</span></button>`;
  };
  const handleCard = (h: typeof offeredHandles[number]) => {
    const pic = handleArt(h);
    return `<button type="button" class="mp-card mp-handle" data-handle-kind="${esc(h.key)}">${pic}<b>${esc(h.name)}</b>${h.code ? `<small class="mp-hcode">${esc(h.code)}</small>` : ''}</button>`;
  };
  panel.innerHTML = `<div class="hp-head"><nav class="hp-jump" aria-label="Doors &amp; handles">
      <button type="button" data-hp-jump="doors" aria-current="location">Doors</button>
      <button type="button" data-hp-jump="style">Style</button>
      <button type="button" data-hp-jump="handles">Handles</button>
    </nav><button type="button" class="mp-pick" data-hp-pick hidden>Select</button></div>
    <div class="hp-doors"><h4 class="hp-title" data-doors-title>Doors</h4></div>
    <section class="mp-row" data-row="style"><h4>Handle</h4><p class="door-style-note" data-grip-note hidden></p><div class="mp-cards">${offeredHandles.map(handleCard).join('')}
      <button type="button" class="mp-card mp-handle" data-handle-none${pushOffered ? '' : ' hidden'}>${pushArt}<b>Push to open</b></button></div></section>
    <section class="mp-row" data-row="colour"><h4>Colour</h4><div class="hp-dots">${colours.map(f => dot('handle-finish', f)).join('')}</div></section>
    <section class="mp-row" data-row="size"><h4>Size</h4><div class="hp-chips"></div></section>
    <div class="hp-hang"></div>
    <section class="mp-row" data-row="fittings"><h4>Fittings inside</h4><div class="hp-dots">${fittings.map(f => dot('accessory-finish', f)).join('')}</div></section>`;
  const $ = <T extends Element>(s: string) => panel.querySelector<T>(s)!;
  const all = <T extends HTMLElement>(s: string) => [...panel.querySelectorAll<T>(s)];
  let design: EditorDesign | null = null, sizesShown = '';
  const mark = (b: HTMLElement, on: boolean) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };
  const current = () => design && slides(design) ? slidingPull(ports.studioCtx, design) : resolveHandle(ports.studioCtx, resolveMaterials(design ?? {}));
  const restoreColour = () => resolveMaterials(design ?? {}).handleFinish === PUSH_TO_OPEN ? firstColour : undefined;

  for (const b of all('[data-handle-kind]')) b.onclick = () => {
    const kind = b.dataset.handleKind!, now = current();
    // From push to open, the handle comes back in the first colour.
    const def = offeredHandles.find(k => k.key === kind)!;
    ports.handle(kind, handleSizeFits(ports.studioCtx, def, now.size) ? now.size : undefined, restoreColour());
  };
  $<HTMLButtonElement>('[data-handle-none]').onclick = () => ports.handleFinish(PUSH_TO_OPEN);
  const bindFinishes = () => {
    for (const b of all('[data-handle-finish]')) b.onclick = () => ports.handleFinish(b.dataset.handleFinish as HandleFinish);
    for (const b of all('[data-accessory-finish]')) b.onclick = () => ports.accessory(b.dataset.accessoryFinish as AccessoryFinish);
  };
  bindFinishes();
  /**
   * The piece's own finish stays shown and chosen when the business no longer offers it (D3): its dot comes first, drawn
   * from the known item, then the offered ones. A row is redrawn only when that dot comes or goes.
   */
  const rowsShown = { colour: '', fittings: '' };
  function syncRow(row: 'colour' | 'fittings', attr: string, offered: readonly MetalFinishDef[], current: string | undefined, lookup: (id: string) => MetalFinishDef) {
    const { items: shown, kept } = keptFirst(offered, current, f => f.key, id => ({ ...lookup(id), key: id }));
    if ((kept ?? '') === rowsShown[row]) return;
    rowsShown[row] = kept ?? '';
    $<HTMLElement>(`[data-row="${row}"] .hp-dots`).innerHTML = shown.map(f => dot(attr, f, f.key === current)).join('');
    bindFinishes();
  }
  $<HTMLButtonElement>('[data-hp-pick]').onclick = () => {
    const h = current();
    if (design && ports.pick) ports.pick({ finish: h.finish, handle: h.kind.key, size: h.size });
  };

  function render() {
    if (!design) return;
    const m = resolveMaterials(design), slid = slides(design), h = slid ? slidingPull(ports.studioCtx, design) : resolveHandle(ports.studioCtx, m);
    const grip = !slid && design.doors !== 'none' && styleGrips(madeStyle(ports.studioCtx, { ...design, materials: m }));
    const help = $<HTMLElement>('[data-grip-note]');
    help.hidden = !slid && !grip;
    help.textContent = slid ? 'Sliding doors need a flush pull.' : 'Doors with a built-in grip don’t use a separate handle.';
    const displayFinish = h.none ? firstColour : h.finish;
    showHandleFinish(panel, displayFinish);
    const colour = handleFinishDef(ports.studioCtx, displayFinish).colour;
    for (const b of all('[data-handle-kind]')) {
      const art = b.querySelector<HTMLElement>('.mp-hpic');
      if (art) art.style.color = colour;
      mark(b, !h.none && b.dataset.handleKind === h.kind.key);
    }
    $<HTMLElement>('[data-row="colour"]').hidden = h.none;
    mark($('[data-handle-none]'), h.none);
    // A piece already on push to open keeps its card when the business no longer offers it (D3).
    $<HTMLButtonElement>('[data-handle-none]').hidden = !pushOffered && !h.none;
    // Sliding leaves pass each other: only a flush pull is offered, and the one they carry is shown on.
    for (const b of all<HTMLButtonElement>('[data-handle-kind]')) {
      const kind = offeredHandles.find(k => k.key === b.dataset.handleKind);
      b.disabled = slid && (kind?.projectionMm ?? 0) > 0;
      b.title = b.disabled ? 'Sliding doors need a flush pull.' : '';
    }
    $<HTMLButtonElement>('[data-handle-none]').disabled = slid;

    syncRow('colour', 'handle-finish', colours, h.none ? undefined : h.finish, id => handleFinishDef(ports.studioCtx, id));
    syncRow('fittings', 'accessory-finish', fittings, m.internalAccessoryFinish, id => accessoryFinishDef(ports.studioCtx, id));
    for (const b of all('[data-handle-finish]')) mark(b, !h.none && b.dataset.handleFinish === h.finish);
    for (const b of all('[data-accessory-finish]')) mark(b, b.dataset.accessoryFinish === m.internalAccessoryFinish);
    // Sizes the chosen handle comes in; none for push to open or a handle made in one size.
    const sizes = h.none ? [] : h.kind.sizes as readonly HandleSize[], chips = $<HTMLElement>('.hp-chips');
    $<HTMLElement>('[data-row="size"]').hidden = !sizes.length;
    const sizeKey = h.kind.key + ':' + sizes.join();
    if (sizeKey !== sizesShown) {
      sizesShown = sizeKey;
      chips.replaceChildren(...sizes.map(size => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'mp-chip'; b.dataset.handleSize = String(size);
        b.textContent = size === 'full' ? 'Full height' : `${size} mm`;
        b.onclick = () => ports.handle(h.kind.key, size, restoreColour());
        return b;
      }));
    }
    for (const b of all('[data-handle-size]')) mark(b, b.dataset.handleSize === String(h.size));
    $<HTMLButtonElement>('[data-hp-pick]').hidden = !ports.pick || ports.pieces() < 2;
  }
  return {
    element: panel,
    /** Where the door style and the doors' hanging side are mounted. */
    doors: $<HTMLElement>('.hp-doors'), hang: $<HTMLElement>('.hp-hang'),
    sync(next: EditorDesign) { design = next; render(); },
  };
}

/** Jump within the same scrollable sheet. Keep both the header and the 3D preview in view. */
export function bindHandleSections(panel: HTMLElement) {
  const scroller = panel.closest<HTMLElement>('[data-editor-id="left"]');
  const head = panel.querySelector<HTMLElement>('.hp-head')!;
  const sections = ([
    ['doors', '.hp-doors'], ['style', '.door-style'], ['handles', '[data-row="style"]'],
  ] as const).map(([key, target]) => ({
    button: head.querySelector<HTMLButtonElement>(`[data-hp-jump="${key}"]`)!,
    section: panel.querySelector<HTMLElement>(target)!,
  }));
  function highlight() {
    if (!head.offsetHeight) return;
    const top = head.getBoundingClientRect().bottom + 16;
    const active = sections.filter(s => s.button.offsetWidth && s.section.getBoundingClientRect().top <= top).at(-1) ?? sections[0];
    for (const item of sections) {
      if (item === active) item.button.setAttribute('aria-current', 'location');
      else item.button.removeAttribute('aria-current');
    }
  }
  for (const { button, section } of sections) button.onclick = () => {
    section.scrollIntoView({ block: 'start' });
    highlight();
  };
  scroller?.addEventListener('scroll', highlight, { passive: true });
}
