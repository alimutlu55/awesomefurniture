import type { AccessoryFinish, HandleFinish, HandleSize } from '../../design/domain/wardrobe/material-choices';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { accessoryFinishDef, resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import type { MetalFinishDef } from '../../catalogue/domain/hardware/handles-hardware';
import { PUSH_TO_OPEN, handleFinishDef, resolveHandle, handleSizeFits } from '../../catalogue/domain/wardrobe/handles';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { slides, slidingPull } from '../domain/wardrobe/sliding-doors';
import { showsFronts } from '../domain/drawings/drawer-fronts';
import { bindPanelTabs } from '../../kit/presentation/panel-tabs';
import { foldCards } from '../../kit/presentation/folded-cards';
import { keptFirst } from '../../kit/presentation/kept-choice';
import { icon } from '../../kit/presentation/editor-format.js';
import { lowCard } from '../../kit/presentation/section-parts';
import { esc } from './leaf-popover-cards';
import { handleArt, pushArt, showHandleFinish } from './handle-art';
import { madeStyle, styleGrips } from '../domain/wardrobe/front-styles';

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

/** What a handle's size is called; one without sizes is a knob, on one screw. */
const sizeName = (size: HandleSize | undefined) => size === undefined ? 'One screw' : size === 'full' ? 'Full height' : `${size} mm`;

/** Fronts: where the doors go and their type, the drawers' fronts, how all of them look, and their handles, a tab for each. Every tab stays mounted, so
 * changing tabs keeps the choices and the door layout bindings. Beside the room all of it is on one page, and a tab goes to
 * its part. */
export function createHandlesPanel(document: Document, ports: HandlesPanelPorts) {
  const offeredHandles = ports.studioCtx.offered('handles').map(entry => entry.item);
  // The finishes the business offers (B82): push to open is a card among the handles, only where it is offered; the
  // others are colours. A handle comes back from push to open in the first colour.
  const finishes = ports.studioCtx.offered('handle-finishes').map(entry => entry.item);
  const colours = finishes.filter(f => f.key !== PUSH_TO_OPEN), pushOffered = finishes.length > colours.length;
  const firstColour = colours[0]?.key;
  const fittings = ports.studioCtx.offered('accessory-finishes').map(entry => entry.item);
  const panel = document.createElement('div');
  panel.className = 'hp all-beside';
  const dot = (attr: string, f: MetalFinishDef, on?: boolean) => {
    const name = esc(f.name), look = f.swatch ? `${f.colour} url(&quot;${esc(f.swatch)}&quot;) center/cover` : f.colour;
    const state = on === undefined ? '' : on ? ' on" aria-pressed="true' : '" aria-pressed="false';
    return `<button type="button" class="hp-dot bar-card${state}" data-${attr}="${esc(f.key)}" aria-label="${name}"><i class="bar-pic" style="background:${look}" aria-hidden="true"></i><span>${name}</span></button>`;
  };
  const handleCard = (h: typeof offeredHandles[number]) => {
    const pic = handleArt(h);
    return `<button type="button" class="mp-card mp-handle bar-card" data-handle-kind="${esc(h.key)}">${pic}<b>${esc(h.name)}</b>${h.code ? `<small class="mp-hcode">${esc(h.code)}</small>` : ''}<small class="bar-only" data-comes-in></small></button>`;
  };
  panel.innerHTML = `<div class="hp-head bar-top"><div class="hp-tabs bar-tabs" role="tablist" aria-label="Fronts">
      <button type="button" role="tab" id="hp-tab-doors" data-doors-tab aria-controls="hp-doors" aria-selected="true">Doors</button>
      <button type="button" role="tab" id="hp-tab-drawers" data-drawers-tab aria-controls="hp-drawers" aria-selected="false" tabindex="-1" hidden>Drawers</button>
      <button type="button" role="tab" id="hp-tab-style" data-style-tab aria-controls="hp-style" aria-selected="false" tabindex="-1">Style</button>
      <button type="button" role="tab" id="hp-tab-handles" aria-controls="hp-handles" aria-selected="false" tabindex="-1">Handles</button>
    </div></div>
    <div class="hp-doors" id="hp-doors" role="tabpanel" aria-labelledby="hp-tab-doors">
    </div>
    <div class="hp-drawers" id="hp-drawers" role="tabpanel" aria-labelledby="hp-tab-drawers" hidden></div>
    <div class="hp-style" id="hp-style" role="tabpanel" aria-labelledby="hp-tab-style" hidden></div>
    <div class="hp-handles" id="hp-handles" role="tabpanel" aria-labelledby="hp-tab-handles" hidden>
      <section class="mp-row" data-row="style">
        <div class="hp-handle-heading bar-head"><h4>Handle</h4><button type="button" class="mp-pick sheet-only" data-hp-pick hidden>Select</button></div>
        <p class="door-style-note" data-grip-note hidden></p><div class="mp-cards bar-cards">${offeredHandles.map(handleCard).join('')}
        <button type="button" class="mp-card mp-handle bar-card" data-handle-none${pushOffered ? '' : ' hidden'}>${pushArt}<b>Push to open</b></button></div></section>
      <section class="mp-row" data-row="colour"><h4 class="bar-head">Colour</h4><div class="hp-dots bar-cards three">${colours.map(f => dot('handle-finish', f)).join('')}</div></section>
      <section class="mp-row" data-row="size"><h4 class="bar-head">Size</h4><div class="hp-chips bar-options"></div></section>
      <div class="hp-hang bar-group"></div>
      <section class="mp-row" data-row="fittings"><h4 class="bar-head">Fittings inside</h4><div class="hp-dots bar-cards three">${fittings.map(f => dot('accessory-finish', f)).join('')}</div></section>
      <div data-hp-others hidden>${lowCard({ attributes: 'data-hp-give', art: icon('several'), title: 'Use them on other pieces', text: 'Choose them in the room' })}</div>
    </div>`;
  const $ = <T extends HTMLElement>(s: string) => panel.querySelector<T>(s)!;
  const all = <T extends HTMLElement>(s: string) => [...panel.querySelectorAll<T>(s)];
  const tabs = all<HTMLButtonElement>('[role="tab"]');
  const pages = all('[role="tabpanel"]');
  const showTab = bindPanelTabs(tabs, pages);
  let design: EditorDesign | null = null, sizesShown = '', takesDoors = true, hasDrawers = false;
  const [doorsTab, drawersTab, styleTab] = tabs as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  foldCards($('.hp-handle-heading'), $('[data-row="style"] .mp-cards'));
  const mark = (b: HTMLElement, on: boolean) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };
  const current = () => design && slides(design) ? slidingPull(ports.studioCtx, design) : resolveHandle(ports.studioCtx, resolveMaterials(design ?? {}));
  const restoreColour = () => resolveMaterials(design ?? {}).handleFinish === PUSH_TO_OPEN ? firstColour : undefined;

  /** The size a handle is taken in: the one the piece has, where it comes in it. */
  const keptSize = (def: typeof offeredHandles[number]) => { const { size } = current(); return handleSizeFits(ports.studioCtx, def, size) ? size : undefined; };
  for (const b of all('[data-handle-kind]')) b.onclick = () => {
    const def = offeredHandles.find(k => k.key === b.dataset.handleKind)!;
    // From push to open, the handle comes back in the first colour.
    ports.handle(def.key, keptSize(def), restoreColour());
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
  for (const b of all('[data-hp-pick], [data-hp-give]')) b.onclick = () => {
    const h = current();
    if (design && ports.pick) ports.pick({ finish: h.finish, handle: h.kind.key, size: h.size });
  };

  function render() {
    if (!design) return;
    // Sliding leaves have no style: their look is set with them, under Doors. A piece its drawers close takes no doors.
    // For several pieces their fronts are read together, and the tabs with them (doors-scope.ts).
    if (!panel.dataset.scope) { doorsTab.hidden = !takesDoors; drawersTab.hidden = !hasDrawers; styleTab.hidden = slides(design); }
    if (tabs.find(tab => tab.getAttribute('aria-selected') === 'true')?.hidden) showTab(tabs.findIndex(tab => !tab.hidden));
    const m = resolveMaterials(design), slid = slides(design), h = slid ? slidingPull(ports.studioCtx, design) : resolveHandle(ports.studioCtx, m);
    const grip = !slid && showsFronts(design) && styleGrips(madeStyle(ports.studioCtx, { ...design, materials: m }));
    const help = $<HTMLElement>('[data-grip-note]');
    help.hidden = !slid && !grip;
    help.textContent = slid ? 'Sliding doors need a flush pull.' : 'Fronts with a built-in grip don’t use a separate handle.';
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
      if (kind) b.querySelector('[data-comes-in]')!.textContent = sizeName(keptSize(kind) ?? kind.sizes[0]);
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
        b.textContent = sizeName(size);
        b.onclick = () => ports.handle(h.kind.key, size, restoreColour());
        return b;
      }));
    }
    for (const b of all('[data-handle-size]')) mark(b, b.dataset.handleSize === String(h.size));
    $('[data-hp-pick]').hidden = $('[data-hp-others]').hidden = !ports.pick || ports.pieces() < 2;
  }
  return {
    element: panel,
    doors: $<HTMLElement>('.hp-doors'),
    drawers: $<HTMLElement>('.hp-drawers'),
    style: $<HTMLElement>('.hp-style'),
    enter() { showTab(tabs.findIndex(tab => !tab.hidden)); },
    /** Whether the piece takes doors at all: without, there is no Doors tab (door-panel.ts tells). */
    offerDoors(takes: boolean) { if (takes !== takesDoors) { takesDoors = takes; render(); } },
    /** Shows the piece; `drawers`: whether its drawers have fronts to set (drawers-tab.ts), else there is no Drawers tab. */
    sync(next: EditorDesign, drawers = false) { design = next; hasDrawers = drawers; render(); },
  };
}
