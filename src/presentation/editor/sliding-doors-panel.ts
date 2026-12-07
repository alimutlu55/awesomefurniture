import { FRAME_FINISHES, PANEL_LAYOUTS, SLIDING_CARRIAGES, SLIDING_LEAF_BUILDS, slides, slidingLeafCounts, slidingLeafWidth, slidingProblem, slidingSetup, slidingSpan, type PanelLayout } from '../../domain/wardrobe/sliding-doors';
import { pulloutNotice, slidingAccess, slidingRemedies } from '../../domain/geometry/wardrobe-rules/sliding-access';
import { glassDecors } from '../../domain/materials/decor-library';
import { SLIDING_TRACKS, type SlidingFronts } from '../../domain/wardrobe/front-styles';
import { remedyButton } from '../../application/commands/sliding-commands';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { createDesignCommands } from '../../application/commands/design-commands';

export type SlidingPanelCommands = Pick<ReturnType<typeof createDesignCommands>, 'setSlidingDoors' | 'setSlidingLeafDecor' | 'setSlidingPanels' | 'applyRemedy'>;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const mm = (cm: number) => Math.round(cm * 10);
/** Two leaves on their tracks, one passing the other, as the Doors card draws it. */
export const SLIDING_ART = '<path d="M5 3h20v38H5z" fill="#a49a89"/><path d="M21 6h20v35H21z" fill="#b8ae9c"/><path d="M27 22h9m-2-3 3 3-3 3"/>';

/**
 * Sliding doors in Doors & handles (domain/wardrobe/sliding-doors.ts): a Sliding card beside None, Hinged and Glass; then,
 * while the doors slide, how many leaves, two or three tracks, the gear (bottom-running or top-hung), the leaves' build
 * (aluminium frame or board) and frame finish, soft close, the panels each aluminium leaf is split into, each leaf's
 * infill (the front decor, a glass or a mirror), and what the doors leave reachable: each section, and every drawer they
 * stand in front of with the changes that free it, one tap each (geometry/wardrobe-rules/sliding-access.ts).
 */
export function appendSlidingDoors(root: HTMLElement, commands: SlidingPanelCommands) {
  const document = root.ownerDocument;
  const section = document.createElement('div');
  section.className = 'sd'; section.dataset.slidingDoors = ''; section.hidden = true;
  const seg = (label: string, name: string, values: readonly { value: string; text: string; title?: string }[]) =>
    `<div class="door-hang" role="group" aria-label="${label}"><span>${label}</span><div class="door-hang-seg">`
    + values.map(v => `<button type="button" data-${name}="${v.value}"${v.title ? ` title="${esc(v.title)}"` : ''}>${v.text}</button>`).join('') + '</div></div>';
  section.innerHTML = '<div class="door-hang" role="group" aria-label="Leaves"><span>Leaves</span><div class="door-hang-seg" data-sd-leaves></div></div>'
    + seg('Tracks', 'sd-tracks', SLIDING_TRACKS.map(t => ({ value: String(t), text: String(t), title: t === 3 ? 'Three leaves, one on each track: any one passes the other two' : 'Leaves alternate back and front' })))
    + seg('Gear', 'sd-carriage', SLIDING_CARRIAGES.map(c => ({ value: c.key, text: c.key === 'bottom' ? 'Bottom-running' : 'Top-hung', title: c.use })))
    + seg('Leaf', 'sd-build', SLIDING_LEAF_BUILDS.map(b => ({ value: b.key, text: b.key === 'aluminium' ? 'Aluminium frame' : 'Board', title: b.use })))
    + `<div class="door-hang" role="group" aria-label="Frame" data-sd-row="finish"><span>Frame</span><div class="hp-dots">${FRAME_FINISHES.map(f =>
      `<button type="button" class="hp-dot" data-sd-finish="${f.key}" aria-label="${f.name}"><i style="background:${f.colour}" aria-hidden="true"></i><span>${f.name}</span></button>`).join('')}</div></div>`
    + seg('Soft close', 'sd-soft', [{ value: 'on', text: 'On', title: 'A damper at each end of every leaf\'s run' }, { value: 'off', text: 'Off' }])
    + `<div data-sd-row="panels">${seg('Panels', 'sd-panels', PANEL_LAYOUTS.map(l => ({ value: l.key, text: l.name.replace(/ panels?$/, ''), title: l.name + ' in every leaf' })))}</div>`
    + '<div class="sd-leaves" data-sd-infill></div>'
    + '<div class="sd-access" data-sd-access aria-live="polite"></div>';
  const set = (change: SlidingFronts) => commands.setSlidingDoors(change);
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-tracks]')) b.onclick = () => set(b.dataset.sdTracks === '3' ? { tracks: 3, leaves: 3 } : { tracks: 2 });
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-carriage]')) b.onclick = () => set({ carriage: b.dataset.sdCarriage as 'bottom' | 'top' });
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-build]')) b.onclick = () => set({ build: b.dataset.sdBuild as 'aluminium' | 'board' });
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-finish]')) b.onclick = () => set({ finish: b.dataset.sdFinish! });
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-soft]')) b.onclick = () => set({ softClose: b.dataset.sdSoft === 'on' });
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-panels]')) b.onclick = () => commands.setSlidingPanels(0, b.dataset.sdPanels as PanelLayout, true);
  root.appendChild(section);
  sections.set(root, { section, commands });
}

const sections = new WeakMap<HTMLElement, { section: HTMLElement; commands: SlidingPanelCommands }>();
/** The Sliding card in the doors' grid (None, Hinged, Glass), before Open / close: put there once the grid is found in the
 * editor's own root (a shadow root when mounted in one). */
function slidingCard(root: HTMLElement, commands: SlidingPanelCommands): HTMLElement | null {
  const scope = root.getRootNode() as ParentNode, grid = scope.querySelector<HTMLElement>('[data-d]')?.parentElement;
  if (!grid) return null;
  const had = grid.querySelector<HTMLElement>('[data-d-sliding]');
  if (had) return had;
  const card = root.ownerDocument.createElement('button');
  card.type = 'button'; card.dataset.dSliding = ''; card.setAttribute('aria-label', 'Sliding doors');
  card.innerHTML = `<span class="door-art"><svg viewBox="0 0 46 46" fill="none" stroke="#77736c" stroke-width="1">${SLIDING_ART}</svg></span><span>Sliding</span>`;
  card.onclick = () => commands.setSlidingDoors({});
  grid.insertBefore(card, grid.querySelector('#open'));
  return card;
}
const mark = (b: HTMLElement, on: boolean) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };

/** Shows the sliding settings as chosen and what the doors leave reachable; hidden unless the doors slide. The Sliding card
 * is on while they do, and offered only on a piece that can take them. */
export function syncSlidingDoors(root: HTMLElement, design: EditorDesign) {
  const mine = sections.get(root);
  if (!mine) return;
  const { section, commands } = mine, document = root.ownerDocument, on = slides(design);
  const card = slidingCard(root, commands);
  if (card) { mark(card, on); card.hidden = design.product === 'kitchen'; card.title = on ? '' : slidingProblem({ ...design, doors: design.doors === 'none' ? 'hinged' : design.doors, fronts: { ...design.fronts, sliding: {} } }) ?? ''; }
  section.hidden = !on;
  if (!on) return;
  const setup = slidingSetup(design), { x0, x1 } = slidingSpan(design), counts = slidingLeafCounts(design);
  const leaves = section.querySelector<HTMLElement>('[data-sd-leaves]')!;
  if (leaves.dataset.counts !== counts.join()) {
    leaves.dataset.counts = counts.join();
    leaves.replaceChildren(...counts.map(n => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.sdLeaves = String(n); b.textContent = String(n);
      b.title = `${n} leaves, each ${mm(slidingLeafWidth(x1 - x0, n))} mm wide`;
      b.onclick = () => commands.setSlidingDoors({ leaves: n });
      return b;
    }));
  }
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-leaves]>button')) mark(b, Number(b.dataset.sdLeaves) === setup.leaves);
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-sd-tracks]')) { mark(b, Number(b.dataset.sdTracks) === setup.system.tracks); b.disabled = b.dataset.sdTracks === '3' && !counts.includes(3); }
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-carriage]')) mark(b, b.dataset.sdCarriage === setup.system.carriage);
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-build]')) mark(b, b.dataset.sdBuild === setup.build);
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-finish]')) mark(b, b.dataset.sdFinish === setup.finish);
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-soft]')) mark(b, (b.dataset.sdSoft === 'on') === setup.softClose);
  const framed = setup.build === 'aluminium', split = design.fronts?.sliding?.panels ?? {};
  section.querySelector<HTMLElement>('[data-sd-row="finish"]')!.hidden = !framed;
  section.querySelector<HTMLElement>('[data-sd-row="panels"]')!.hidden = !framed;
  const layoutOf = (k: number) => PANEL_LAYOUTS.find(l => l.shares.length === (split[String(k)]?.at.length ?? 0))?.key;
  const shared = Array.from({ length: setup.leaves }, (_, k) => layoutOf(k)).every((l, _, all) => l === all[0]) ? layoutOf(0) : undefined;
  for (const b of section.querySelectorAll<HTMLElement>('[data-sd-panels]')) mark(b, b.dataset.sdPanels === shared);
  // Each leaf's infill: the front decor, or a glass or mirror of the catalogue's.
  const infill = section.querySelector<HTMLElement>('[data-sd-infill]')!, own = design.fronts?.sliding?.decors ?? {};
  infill.replaceChildren(...Array.from({ length: setup.leaves }, (_, k) => {
    const row = document.createElement('div'); row.className = 'door-hang'; row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `Leaf ${k + 1}`);
    const label = document.createElement('span'); label.textContent = `Leaf ${k + 1}`;
    const segs = document.createElement('div'); segs.className = 'door-hang-seg';
    for (const choice of [{ id: null as string | null, name: 'Front' }, ...glassDecors.map(g => ({ id: g.id, name: g.name.replace(/ Glass$/, '') }))]) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = choice.name; b.dataset.sdLeafDecor = choice.id ?? '';
      mark(b, (own[String(k)] ?? null) === choice.id);
      b.onclick = () => commands.setSlidingLeafDecor(k, choice.id);
      segs.append(b);
    }
    row.append(label, segs);
    return row;
  }));
  // What the doors leave reachable, and each drawer they stand in front of, with its fixes.
  const access = slidingAccess(design), box = section.querySelector<HTMLElement>('[data-sd-access]')!;
  box.replaceChildren();
  if (!access) return;
  const say = (text: string, cls = 'sd-note') => { const p = document.createElement('p'); p.className = cls; p.textContent = text; box.append(p); return p; };
  say(`Tracks take ${mm(access.trackDepth)} mm at the front; fittings have ${mm(access.fittingDepth)} mm behind them. The widest opening is ${mm(access.widest)} mm.`);
  const bays = access.bays.map(b => b.full ? `section ${b.bay + 1} whole` : `section ${b.bay + 1} ${Math.round(b.reach / (b.x1 - b.x0) * 100)}% at once`);
  say('Reached with the doors open: ' + bays.join(', ') + '.');
  for (const p of access.pullouts.filter(q => !q.opens)) {
    const item = document.createElement('div'); item.className = 'sd-blocked'; item.dataset.sdBlocked = p.bay + '.' + p.item;
    const text = document.createElement('p'); text.textContent = `Section ${p.bay + 1}, ${p.name.toLowerCase()}: ${pulloutNotice(p)}`;
    item.append(text);
    for (const r of slidingRemedies(design, p).slice(0, 3)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mp-chip'; b.textContent = remedyButton(r); b.title = r.label;
      b.onclick = () => commands.applyRemedy(r);
      item.append(b);
    }
    box.append(item);
  }
}
