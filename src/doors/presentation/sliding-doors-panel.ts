import { framed } from '../../kit/presentation/section-parts';
import { SLIDING_TRACKS, type SlidingFronts } from '../../design/domain/wardrobe/front-settings';
import { takesSlidingDoors } from '../../design/domain/furniture/furniture-traits';
import { SLIDING_CARRIAGES, slides, slidingLeafCounts, slidingLeafWidth, slidingLeaves, slidingPull, slidingSetup, slidingSpan,
  type SlidingLeaf } from '../../furniture/domain/wardrobe/sliding-doors';
import { pulloutNotice, slidingAccess, slidingRemedies, type PulloutAccess } from '../../furniture/domain/geometry/wardrobe-rules/sliding-access';
import { getDecor, swatchPicture } from '../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { handleFinishDef, handleLabel } from '../../catalogue/domain/wardrobe/handles';
import { remedyButton } from '../../furniture/application/commands/sliding-commands';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { PieceDesignCommands } from '../../furniture/application/commands/piece-design-commands';
import { type StudioContext, requireStudioCtx } from '../../catalogue/domain/studio-context';
import { createSlidingDoorsChoices, type SlidingChoice, type SlidingStart } from './sliding-doors-choices';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';
import { sizeNeeded } from '../../furniture/presentation/suggestion-scores';
import { sayDoors, typeCard } from '../../furniture/presentation/front-style-cards';

export type SlidingPanelCommands = Pick<PieceDesignCommands,
  'setSlidingDoors' | 'setSlidingLeafDecor' | 'setSlidingPanels' | 'setSlidingPanelDecor' | 'applyRemedy' | 'deepenForSliding'>;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const mm = (cm: number) => Math.round(cm * 10);
/** Two leaves on their tracks, one passing the other, as the Doors card draws it. */
export const SLIDING_ART = '<path d="M5 3h20v38H5z" fill="#a49a89"/><path d="M21 6h20v35H21z" fill="#b8ae9c"/><path d="M27 22h9m-2-3 3 3-3 3"/>';

/** A front of `n` leaves, overlapping as they run on alternate tracks (the back ones darker), as a layout card draws it. */
function leavesArt(n: number): string {
  const w = 40 / n + (n - 1) * 1.6 / n, step = (40 - w) / Math.max(1, n - 1);
  const leaf = (k: number) => `<rect x="${3 + k * step}" y="4" width="${w}" height="38" rx="1" fill="${k % 2 ? '#c9c0ae' : '#a49a89'}" stroke="#77736c" stroke-width=".8"/>`;
  const order = [...Array(n).keys()].sort((a, b) => a % 2 - b % 2); // back leaves first, the front ones over them
  return `<svg viewBox="0 0 46 46" aria-hidden="true">${order.map(leaf).join('')}</svg>`;
}
/** A leaf as a plain slab or in its aluminium frame. */
const buildArt = (framed: boolean) => `<svg viewBox="0 0 46 46" aria-hidden="true"><rect x="12" y="3" width="22" height="40" rx="1" fill="#c9c0ae"`
  + (framed ? ' stroke="#3a3a3c" stroke-width="3"/>' : ' stroke="#77736c" stroke-width=".8"/><rect x="29" y="18" width="2" height="10" rx="1" fill="#77736c"/>') + '</svg>';
/** A framed leaf split into panels at `shares` of its height. */
const panelsArt = (shares: readonly number[]) => `<svg viewBox="0 0 46 46" aria-hidden="true"><rect x="12" y="3" width="22" height="40" fill="#c9c0ae" stroke="#3a3a3c" stroke-width="3"/>`
  + shares.map(s => `<path d="M12 ${43 - 40 * s}h22" stroke="#3a3a3c" stroke-width="2"/>`).join('') + '</svg>';

/** What a swatch shows: the decor's picture where it has one, else its colour. */
function paint(mine: Pick<Mounted, 'studioCtx'>, pic: HTMLElement, id: string) {
  const sku = getDecor(mine.studioCtx, id), src = swatchPicture(sku);
  pic.style.backgroundColor = sku.pbr.baseHex;
  pic.style.backgroundImage = src ? `url("${src}")` : '';
}

type Picked = { leaf: number; panel: number | null } | null;
interface Mounted { section: HTMLElement; why: HTMLElement; commands: SlidingPanelCommands; studioCtx: StudioContext; pick: Picked; design: EditorDesign | null }
const sections = new WeakMap<HTMLElement, Mounted>();

/** The sliding doors panel, offering the studio's systems. */
export function createSlidingDoorsPanel({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSlidingDoorsPanel');

  /**
   * Sliding doors in Fronts (furniture/domain/wardrobe/sliding-doors.ts), laid out as a person decides them: the Sliding card
   * beside None, Hinged and Glass; how many leaves, as pictures of the front with each leaf's width; the leaf, plain or in
   * an aluminium frame (and then the panels it is split into); the leaves' finish on a drawing of the front itself, where a
   * tap picks every leaf, one leaf or one panel of a framed leaf, and a swatch gives it the front decor, a glass or a mirror;
   * the gear (tracks, carriage, soft close) folded under one line that says what it is; and, only when it happens, each
   * drawer the doors stand in front of with the changes that free it, one tap each
   * (geometry/wardrobe-rules/sliding-access.ts). The cards and swatches are the door layouts' (.dm-layout) and the handle
   * colours' (.hp-dot). It offers the builds, layouts, gear and glasses the business offers (`slidingChoices`), and keeps
   * the piece's own where it no longer offers them.
   */
  function appendSlidingDoors(root: HTMLElement, commands: SlidingPanelCommands) {
    const document = root.ownerDocument;
    const section = document.createElement('div');
    section.className = 'sd'; section.dataset.slidingDoors = ''; section.hidden = true;
    const seg = (label: string, name: string, values: readonly { value: string; text: string; title?: string }[]) =>
      `<div class="door-hang" role="group" aria-label="${label}"><span>${label}</span><div class="door-hang-seg">`
      + values.map(v => `<button type="button" data-${name}="${v.value}"${v.title ? ` title="${esc(v.title)}"` : ''}>${v.text}</button>`).join('') + '</div></div>';
    section.innerHTML = '<h5 class="bar-head">Leaves</h5><div class="dm-layouts bar-cards three" data-sd-leaves></div>'
      + '<h5 class="bar-head">Leaf</h5><div class="dm-layouts bar-cards three" data-sd-builds></div>'
      + '<div data-sd-row="panels"><h5 class="bar-head">Panels in each leaf</h5><div class="dm-layouts bar-cards three" data-sd-layouts></div></div>'
      + '<h5 class="bar-head">Finish <small data-sd-picked></small></h5><div class="sd-front" data-sd-front role="group" aria-label="The leaves: tap one to give it its own finish"></div>'
      + '<div class="hp-dots sd-swatches bar-cards three" data-sd-swatches></div>'
      + '<details class="sd-gear bar-fold"><summary><b>Gear</b><small data-sd-gear></small></summary>'
      + seg('Tracks', 'sd-tracks', SLIDING_TRACKS.map(t => ({ value: String(t), text: String(t), title: t === 3 ? 'Three leaves, one on each track: any one passes the other two' : 'Leaves alternate back and front' })))
      + '<div class="door-hang" role="group" aria-label="Carriage"><span>Carriage</span><div class="door-hang-seg" data-sd-carriages></div></div>'
      + seg('Soft close', 'sd-soft', [{ value: 'on', text: 'On', title: 'A damper at each end of every leaf\'s run' }, { value: 'off', text: 'Off' }])
      + '<p class="sd-note small-note" data-sd-depth></p></details>'
      + '<div class="sd-access" data-sd-access aria-live="polite"></div>';
    // Why the piece takes none as it is, and what makes it take them, one tap.
    const why = document.createElement('div');
    why.className = 'hp-note small-note hp-why sd-why'; why.hidden = true;
    const mounted: Mounted = { section, why, commands, studioCtx, pick: null, design: null };
    const set = (change: SlidingFronts) => commands.setSlidingDoors(change);
    for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-tracks]')) b.onclick = () => set(b.dataset.sdTracks === '3' ? { tracks: 3, leaves: 3 } : { tracks: 2 });
    for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-soft]')) b.onclick = () => set({ softClose: b.dataset.sdSoft === 'on' });
    root.append(why, section);
    sections.set(root, mounted);
  }
  return { appendSlidingDoors };
}

/** A choice's button: chosen when it is the piece's own the business no longer offers, which it says in its title. */
function choiceButton(document: Document, className: string, attr: string, c: SlidingChoice, inner: string, onclick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button'; if (className) b.className = className; b.dataset[attr] = c.key; b.innerHTML = inner;
  const title = c.kept ? `${c.title ? c.title + ' ' : ''}No longer offered: kept on this piece.` : c.title;
  if (title) b.title = title;
  if (c.kept) b.dataset.sdKept = '';
  b.onclick = onclick;
  return b;
}
/** Redraws a row from its choices only when they changed (a kept choice comes or goes), as the leaves row does. */
function rowOf(section: HTMLElement, at: string, choices: readonly SlidingChoice[], draw: (c: SlidingChoice) => HTMLElement, extra: readonly HTMLElement[] = []) {
  const row = section.querySelector<HTMLElement>(`[${at}]`)!, key = JSON.stringify(choices);
  if (row.dataset.shown === key) return;
  row.dataset.shown = key;
  row.replaceChildren(...extra, ...choices.map(draw));
}
/** The build cards, the layout cards, the carriage buttons and the swatches the business offers, kept ones first. */
function syncChoices(mine: Mounted, design: EditorDesign) {
  const { section, commands } = mine, document = section.ownerDocument, choices = createSlidingDoorsChoices({ studioCtx: mine.studioCtx }).slidingChoices(design);
  const set = (change: SlidingFronts) => commands.setSlidingDoors(change);
  rowOf(section, 'data-sd-builds', choices.builds, c => choiceButton(document, 'dm-layout bar-card', 'sdBuild', c, `${framed(buildArt(c.key === 'aluminium'))}<span>${esc(c.name)}</span>`,
    () => { mine.pick = null; set({ build: c.key as 'aluminium' | 'board' }); }));
  rowOf(section, 'data-sd-layouts', choices.layouts, c => choiceButton(document, 'dm-layout bar-card', 'sdPanels', c,
    `${framed(panelsArt(choices.layouts.find(l => l.key === c.key)!.shares))}<span>${esc(c.name)}</span>`, () => { mine.pick = null; commands.setSlidingPanels(0, c.key, true); }));
  rowOf(section, 'data-sd-carriages', choices.carriages, c => choiceButton(document, '', 'sdCarriage', c, esc(c.name), () => set({ carriage: c.key as 'bottom' | 'top' })));
  const front = choiceButton(document, 'hp-dot bar-card', 'sdDecor', { key: '', name: 'Front', title: '', kept: false }, '<i class="bar-pic"></i><span data-i18n-sense="door or drawer">Front</span>', () => applyDecor(mine, null));
  rowOf(section, 'data-sd-swatches', choices.glasses, c => {
    const b = choiceButton(document, 'hp-dot bar-card', 'sdDecor', c, `<i class="bar-pic"></i><span>${esc(c.name)}</span>`, () => applyDecor(mine, c.key));
    paint(mine, b.querySelector('i')!, c.key);
    return b;
  }, [front]);
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-tracks="3"]')) b.disabled = !choices.threeTracks;
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-panels]')) mark(b, b.dataset.sdPanels === choices.layout);
  return choices;
}

/** The chosen decor on what is picked: every leaf (one undo step), one leaf, or one panel of a framed leaf. */
function applyDecor(mine: Mounted, id: string | null) {
  const { commands, pick, design, studioCtx } = mine;
  if (!design) return;
  if (!pick) {
    const n = slidingSetup(studioCtx, design).leaves;
    commands.setSlidingDoors({ decors: id ? Object.fromEntries(Array.from({ length: n }, (_, k) => [String(k), id])) : {} });
  } else if (pick.panel === null) commands.setSlidingLeafDecor(pick.leaf, id);
  else commands.setSlidingPanelDecor(pick.leaf, pick.panel, id);
}

/** The Sliding choice among the doors' type cards, right after Hinged and Glass and a card as they are: put
 * there once the row is found in the editor's own root (a shadow root when mounted in one). */
function slidingCard(root: HTMLElement, { commands, why }: Mounted): HTMLButtonElement | null {
  const scope = root.getRootNode() as ParentNode, grid = scope.querySelector<HTMLElement>('[data-d]')?.parentElement;
  if (!grid) return null;
  const had = grid.querySelector<HTMLButtonElement>('[data-d-sliding]');
  if (had) return had;
  const card = root.ownerDocument.createElement('button');
  card.type = 'button'; card.className = 'bar-card'; card.dataset.dSliding = ''; card.setAttribute('aria-label', 'Sliding doors');
  card.innerHTML = typeCard('sliding');
  card.onclick = () => commands.setSlidingDoors({});
  [...grid.querySelectorAll('[data-d]')].at(-1)?.after(card);
  grid.parentElement!.after(why);
  return card;
}
const mark = (b: HTMLElement, on: boolean) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };

/** Under the door types, while Sliding cannot be taken: why, and the depth that makes room for it, one tap. Written again only
 * when it changes, so the button pressed is still there when its click lands. */
function sayWhy({ why, commands }: Mounted, start: SlidingStart | undefined) {
  const { depth, problem } = start ?? {}, said = depth ? lengthWithUnit(depth) : problem ?? '';
  why.hidden = !start?.offered || !said;
  if (why.hidden || why.dataset.said === said) return;
  why.dataset.said = said;
  const { ownerDocument: document } = why, name = document.createElement('b'), text = document.createElement('span');
  name.textContent = 'Sliding';
  text.textContent = depth ? 'The doors run on tracks inside the piece, and it is not deep enough for them yet.' : problem!;
  why.replaceChildren(name, ' ', text);
  if (!depth) return;
  const deepen = document.createElement('button');
  deepen.type = 'button'; deepen.className = 'mp-chip'; deepen.dataset.slidingDeepen = ''; deepen.textContent = `Make it ${lengthWithUnit(depth)} deep`;
  deepen.onclick = () => commands.deepenForSliding(depth);
  why.append(deepen);
}

/** Shows the sliding settings as chosen and what the doors leave reachable; hidden unless the doors slide. The Sliding card
 * is on while they do, and offered only on a piece that can take them. */
export function syncSlidingDoors(root: HTMLElement, design: EditorDesign) {
  const mine = sections.get(root);
  if (!mine) return;
  const { section, commands } = mine, on = slides(design);
  mine.design = design;
  const card = slidingCard(root, mine);
  // On a piece that could have them the card stays: what stands in the way is said, never left to be guessed.
  const start = on || !takesSlidingDoors(design) ? undefined : createSlidingDoorsChoices({ studioCtx: mine.studioCtx }).slidingStartOf(design);
  if (card) {
    mark(card, on);
    card.hidden = !on && !start?.offered;
    card.disabled = !!start?.offered && !!(start.depth || start.problem);
  }
  sayWhy(mine, start);
  if (card) sayDoors(card, on ? slidingLeaves(mine.studioCtx, design).map(leaf => leaf.x1 - leaf.x0) : undefined,
    start?.depth ? sizeNeeded(start.depth, 'depth') : undefined);
  section.hidden = !on;
  if (!on) { mine.pick = null; return; }
  const setup = slidingSetup(mine.studioCtx, design), { x0, x1 } = slidingSpan(mine.studioCtx, design), counts = slidingLeafCounts(mine.studioCtx, design);
  const leavesRow = section.querySelector<HTMLElement>('[data-sd-leaves]')!;
  if (leavesRow.dataset.counts !== counts.join() + '/' + (x1 - x0)) {
    leavesRow.dataset.counts = counts.join() + '/' + (x1 - x0);
    leavesRow.replaceChildren(...counts.map(n => {
      const b = root.ownerDocument.createElement('button'); b.type = 'button'; b.className = 'dm-layout bar-card'; b.dataset.sdLeaves = String(n);
      b.innerHTML = `${framed(leavesArt(n))}<span>${n} leaves<small>${mm(slidingLeafWidth(x1 - x0, n))} mm</small></span>`;
      b.title = `${n} leaves, each ${mm(slidingLeafWidth(x1 - x0, n))} mm wide`;
      b.onclick = () => { mine.pick = null; commands.setSlidingDoors({ leaves: n }); };
      return b;
    }));
  }
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-leaves]>button')) mark(b, Number(b.dataset.sdLeaves) === setup.leaves);
  syncChoices(mine, design);
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-tracks]')) mark(b, Number(b.dataset.sdTracks) === setup.system.tracks);
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-carriage]')) mark(b, b.dataset.sdCarriage === setup.system.carriage);
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-build]')) mark(b, b.dataset.sdBuild === setup.build);
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-soft]')) mark(b, (b.dataset.sdSoft === 'on') === setup.softClose);
  section.querySelector<HTMLElement>('[data-sd-row="panels"]')!.hidden = setup.build !== 'aluminium';
  const carriage = SLIDING_CARRIAGES.find(c => c.key === setup.system.carriage)?.name ?? setup.system.carriage;
  const pull = handleLabel(mine.studioCtx, slidingPull(mine.studioCtx, design));
  section.querySelector<HTMLElement>('[data-sd-gear]')!.textContent = `${carriage} · ${setup.system.tracks} tracks · ${setup.softClose ? 'soft close' : 'no soft close'} · ${pull}`;
  syncFinish(mine, design, slidingLeaves(mine.studioCtx, design));
  syncAccess(mine, design);
}

/** The front as drawn for picking: each leaf as wide as it is, a framed leaf in its panels (top first); what is picked
 * is ringed, and the swatch of its decor is on. */
function syncFinish(mine: Mounted, design: EditorDesign, leaves: readonly SlidingLeaf[]) {
  const { section } = mine, document = section.ownerDocument, front = resolveMaterials(design).frontDecorId;
  if (mine.pick && (mine.pick.leaf >= leaves.length || (mine.pick.panel ?? 0) >= (leaves[mine.pick.leaf]?.panels.length ?? 0))) mine.pick = null;
  const metal = handleFinishDef(mine.studioCtx, slidingPull(mine.studioCtx, design).finish).colour;
  const pick = mine.pick, span = leaves.length ? leaves.at(-1)!.x1 - leaves[0]!.x0 : 1, own = design.fronts?.sliding?.decors ?? {};
  const strip = section.querySelector<HTMLElement>('[data-sd-front]')!;
  strip.replaceChildren(...leaves.map(leaf => {
    const box = document.createElement('div');
    box.className = 'sd-leaf' + (leaf.build === 'aluminium' ? ' framed' : '') + (leaf.track === 0 ? ' fore' : '');
    box.style.flexGrow = String((leaf.x1 - leaf.x0) / span);
    if (leaf.build === 'aluminium') box.style.background = metal;
    const parts = leaf.build === 'aluminium' && leaf.panels.length > 1 ? [...leaf.panels.keys()].reverse() : [null];
    for (const p of parts) {
      const b = document.createElement('button'), id = p === null ? leaf.decorId ?? own[String(leaf.index)] ?? front : leaf.panels[p]!.decorId;
      b.type = 'button'; b.className = 'sd-part'; b.dataset.sdLeaf = String(leaf.index); if (p !== null) b.dataset.sdPanel = String(p);
      if (p !== null) b.style.flexGrow = String(leaf.panels[p]!.y1 - leaf.panels[p]!.y0);
      paint(mine, b, id);
      const name = `Leaf ${leaf.index + 1}` + (p === null ? '' : `, panel ${p + 1} from the bottom`);
      b.setAttribute('aria-label', `${name}: ${getDecor(mine.studioCtx, id).name}`); b.title = `${name}: ${getDecor(mine.studioCtx, id).name}`;
      mark(b, !!pick && pick.leaf === leaf.index && (pick.panel === null || pick.panel === p));
      b.onclick = () => {
        const same = pick && pick.leaf === leaf.index && pick.panel === p;
        mine.pick = same ? null : { leaf: leaf.index, panel: p };
        if (mine.design) syncFinish(mine, mine.design, leaves);
      };
      box.append(b);
    }
    return box;
  }));
  // The decor of what is picked, for its swatch; every leaf alike, or none on when they differ.
  const leafDecor = (k: number) => own[String(k)] ?? null;
  const current = !pick ? (leaves.every(l => leafDecor(l.index) === leafDecor(0)) ? leafDecor(0) : undefined)
    : pick.panel === null ? leafDecor(pick.leaf) : (split(design, pick.leaf)[pick.panel] ?? leafDecor(pick.leaf));
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-decor]')) mark(b, current !== undefined && (b.dataset.sdDecor || null) === current);
  const frontPic = section.querySelector<HTMLElement>('[data-sd-decor=""] i');
  if (frontPic) paint(mine, frontPic, front);
  section.querySelector<HTMLElement>('[data-sd-picked]')!.textContent = !pick ? 'every leaf · tap a leaf for its own'
    : `leaf ${pick.leaf + 1}${pick.panel === null ? '' : `, panel ${pick.panel + 1}`} · tap it again for every leaf`;
}
const split = (design: EditorDesign, leaf: number) => design.fronts?.sliding?.panels?.[String(leaf)]?.decors ?? [];

/** Only when something is wrong: each section whose drawers the doors keep shut, once, with the changes that free them. */
function syncAccess(mine: Mounted, design: EditorDesign) {
  const { section, commands, studioCtx } = mine;
  const access = slidingAccess(studioCtx, design), box = section.querySelector<HTMLElement>('[data-sd-access]')!, document = section.ownerDocument;
  box.replaceChildren();
  const depth = section.querySelector<HTMLElement>('[data-sd-depth]')!;
  depth.textContent = access ? `The tracks take ${mm(access.trackDepth)} mm at the front; fittings have ${mm(access.fittingDepth)} mm behind them. The widest opening is ${mm(access.widest)} mm.` : '';
  if (!access) return;
  const byBay = new Map<number, PulloutAccess[]>();
  for (const p of access.pullouts.filter(q => !q.opens)) byBay.set(p.bay, [...byBay.get(p.bay) ?? [], p]);
  for (const [bay, shut] of byBay) {
    const worst = shut.reduce((a, b) => (b.blocked > a.blocked ? b : a)), item = document.createElement('div');
    item.className = 'sd-blocked'; item.dataset.sdBlocked = shut.map(p => p.bay + '.' + p.item).join(' ');
    const text = document.createElement('p'), what = shut.length > 1 ? `${shut.length} ${worst.name.toLowerCase()}s` : worst.name.toLowerCase();
    text.innerHTML = `<b>Section ${bay + 1}, ${esc(what)}</b> ${esc(pulloutNotice(worst))}`;
    item.append(text);
    for (const r of slidingRemedies(studioCtx, design, worst).slice(0, 3)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mp-chip'; b.textContent = remedyButton(r); b.title = r.label;
      b.onclick = () => commands.applyRemedy(r);
      item.append(b);
    }
    box.append(item);
  }
}
