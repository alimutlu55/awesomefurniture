import { doorBuildProblem } from '../../domain/wardrobe/door-build';
import { newSketch, type Sketch, type SketchItem, type SketchRect } from '../../domain/sketch/sketch';
import { boardOf, emptyDrawing, plinthOfDrawing, type SketchDrawing } from '../../domain/sketch/sketch-panels';
import { INK_START } from '../../domain/sketch/ink/ink-read';
import { drawingFromSketch, recognize, tidyFrame } from '../../domain/sketch/sketch-recognize';
import { builtBoards } from '../../domain/sketch/sketch-built';
import { resizeFrame } from '../../domain/sketch/sketch-edits';
import { keepStroke, setDoor, topAt } from '../../domain/sketch/sketch-carry';
import { withoutFitting } from '../../domain/sketch/sketch-place';
import { findObject, objectAt } from '../../domain/sketch/sketch-objects';
import { sketchCatalog, sketchTemplate, templateDrawing, type SketchCatalogGroup, type SketchTemplate } from '../../domain/sketch/sketch-catalog';
import { offeredSketchTemplates } from '../../domain/sketch/sketch-catalog-offer';
import { sketchCanvasMarkup, type SketchScene } from './sketch-canvas';
import { createSketchCorners } from './sketch-corners';
import { createSketchInk, createInkLimits, readStroke } from './sketch-ink';
import { createSketchHands } from './sketch-hands';
import { createSketchBar } from './sketch-bar';
import { createSketchKit } from './sketch-kit';
import { createSketchPicked } from './sketch-picked';
import { isLeafProblem, newProblem, type Picked, type SketchDesk, type SketchReading, type SketchTool } from './sketch-desk';
import { catalogMarkup } from './sketch-catalog-bar';
import { aboveKeyboard } from './sketch-keyboard';
import { createSketchView, placeBeside } from './sketch-view';
import { createSketchRulers, panelSpan, pathSpan } from './sketch-rulers';
import { onLengthUnitChange } from '../editor/length-unit-state';
import { SHEET_MARKUP } from './sketch-sheet-markup';
import type { SketchSheetPorts } from './sketch-sheet.ports';
import { createCabinetStates } from '../../application/projects/editor-state';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
import type { InkFrameLimits } from '../../domain/sketch/ink/ink-frame';

const TOOL_KEYS: Readonly<Record<string, SketchTool>> = { v: 'move', p: 'draw', e: 'erase' };
const HINTS: Readonly<Record<SketchTool, string>> = {
  draw: 'Draw a line for a shelf or an upright. Add drawers, rails and the rest, and tap anything to change it.',
  move: 'Drag anything to move it. Drag the paper to look around.',
  erase: 'Tap what should go, or rub over it.',
};

/**
 * The sketch sheet: a piece drawn from the front as on paper. With the pen (Draw, as it opens) whatever is drawn shows as
 * ink, with the board it would make faint under it; when the pen lifts it is read (`readInk`: an outline, boards across
 * spaces, curved corners, a scratch-out) and settles in, put right, and a note says what it became, with Undo. Every
 * fitting is a thing of its own: dragged in from beside the drawing (sketch-kit.ts), taken hold of and moved, made taller
 * by its edges, copied and taken out (sketch-hands.ts), and shown where it will stand while it is held. Nothing else in
 * the piece moves for it, nor when a board is drawn, moved or taken away (domain/sketch/sketch-keep.ts). A tap picks a
 * thing, and only what is picked has a panel, beside it (sketch-picked.ts). Build in 3D is one undo step in the editor.
 */
export function createSketchSheet({ dom, lifetime, check, finish, shown, offer, startOf, boardsOf, cornerOffer, studioCtx }: SketchSheetPorts) {
  requireStudioCtx(studioCtx, 'createSketchSheet');
  const { frameLimits } = createInkLimits({ studioCtx }), { openingLayout } = createCabinetStates({ studioCtx });
  const root = dom.document.createElement('div');
  root.className = 'sketch-sheet';
  root.hidden = true;
  for (const [name, value] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', 'Sketch']] as const) root.setAttribute(name, value);
  root.innerHTML = SHEET_MARKUP;
  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const svg = q<SVGSVGElement>('.sk-svg'), stage = q<HTMLElement>('.sk-stage'), pop = q<HTMLElement>('.sk-pop'), shelf = q<HTMLElement>('.sk-catalog');
  const view = createSketchView(svg, fn => lifetime.frame(fn));
  const { offersFitting } = offer;
  /** The ready pieces the business shows, at the sizes they start at: built when the catalogue opens, for each time Sketch does. */
  let shownTemplates: readonly SketchTemplate[] | undefined;
  const templates = () => shownTemplates ??= offeredSketchTemplates(studioCtx, offer, sketchCatalog(startOf, offer.storagePresets, openingLayout));

  let drawing: SketchDrawing = emptyDrawing(), past: SketchDrawing[] = [], future: SketchDrawing[] = [], label = 'Build in 3D';
  let picked: Picked = {}, laid = false, tool: SketchTool = 'draw', hideFronts = false, framing = false;
  /** While something is held: the drawing it would make, what is drawn over it, and what to say. */
  let live: SketchDrawing | null = null, preview: SketchScene['preview'], note: { message: string; bad: boolean } | undefined;
  let popMarkup = '', catalog: { group: SketchCatalogGroup; open: boolean } = { group: 'wardrobes', open: false };
  /** The outer sizes a piece drawn here may have: a frame drawn outside them is made the nearest it can be. */
  let limits: InkFrameLimits | undefined;
  /** The last thing the sheet had to say about what was just tried (a board that cannot go there, a piece that does not fit
   * in the room), in its own status line: the editor's toast is under the sheet. Kept until the drawing next changes. */
  let empty: SketchReading['design'] = null, notice: { message: string; bad: boolean } | null = null, clipboard: SketchItem | undefined;
  /** Each drawing read and built once. */
  let readings = new WeakMap<SketchDrawing, SketchReading>();
  function read(d: SketchDrawing = drawing): SketchReading {
    const known = readings.get(d);
    if (known) return known;
    const seen = recognize(d), made = seen.sketch ? check(seen.sketch) : null;
    const reading: SketchReading = { seen, problems: made?.problems ?? [], design: made?.design ?? null, piece: made ? { drawing: d, seen, design: made.design, offers: offersFitting } : null };
    readings.set(d, reading);
    return reading;
  }
  const narrow = () => stage.getBoundingClientRect().width <= 640;
  const focused = () => (root.getRootNode() as Document | ShadowRoot).activeElement;

  const desk: SketchDesk = {
    drawing: () => drawing, read, tool: () => tool, picked: () => picked, quiet: () => laid, commit, fit: next => corners.fit(next), say, redraw: () => render(),
    show(next, over, saying) {
      const still = !live && !preview && !note && !next && !over && !saying;
      live = next; preview = over; note = saying;
      if (still) updateRulers(); else render();
    },
    pick(next) { picked = next; laid = false; ink.hush(); if (next.panel || next.item || next.cell !== undefined) corners.unpick(); render(); },
    insideShown: () => hideFronts,
    showInside() { hideFronts = true; },
  };
  const corners = createSketchCorners({ offer: cornerOffer, drawing: () => drawing, designOf: d => read(d).design, seen: () => read().seen, commit: next => commit(next), lifetime, root, redraw: () => render() });
  const ink = createSketchInk({ stage, lifetime }), rulers = createSketchRulers({ stage }), chosen = createSketchPicked({ studioCtx, desk, offers: offersFitting });
  const hands = createSketchHands({ studioCtx, svg, lifetime, desk, view, corners, ink, inked, foresee, inHand: () => kit.inHand, putBack: () => kit.putBack(), looked: () => { framing = false; } });
  hands.onErasedDoor(path => commit(setDoor(drawing, read().seen, path, { front: 'open', hinge: undefined, glass: undefined })));
  const bar = createSketchBar({ root, lifetime, opening: () => { picked = {}; corners.unpick(); ink.hush(); } });
  const kit = createSketchKit({ studioCtx, root, lifetime, hold: hands.holdOver, drop: hands.dropOver, cancel: () => desk.show(null),
    armed: thing => { if (thing) { picked = {}; corners.unpick(); } svg.style.cursor = ''; desk.show(null); render(); },
    taken: () => { bar.shut(); } });

  function updateRulers() {
    const h = hands.held, span = h?.kind === 'ink' ? pathSpan(h.path) : h?.kind === 'board' ? panelSpan(h.last.drawing.panels.find(p => p.id === h.id)) : undefined;
    rulers.update({ view: view.visible(), scale: 1 / view.px(), cursor: hands.hover, span, active: !!span });
  }

  function render() {
    if (root.hidden) return;
    const { piece } = read(), over = live ?? drawing, { seen, problems, design } = read(over);
    if (picked.cell !== undefined && !read().seen.cells.some(c => c.path === picked.cell) || picked.panel && !drawing.panels.some(p => p.id === picked.panel)
      || picked.item && !(piece && findObject(studioCtx, piece, picked.item))) picked = {};
    view.apply();
    const badCells = new Set(problems.map(p => p.path).filter(p => p !== 'frame')), thing = live ? undefined : chosen.thing();
    const built = design && seen.box ? builtBoards(studioCtx, design, seen.box) : undefined;
    svg.innerHTML = sketchCanvasMarkup({ drawing: over, seen, built, px: view.px(), view: view.visible(), picked: live ? undefined : picked, preview, badCells, hideFronts: hideFronts || !!preview?.ghost,
      thing: thing && { rect: thing.rect, edges: !!thing.item } }) + corners.render({ drawing: over, seen, design }, view.px());
    updateRulers();
    for (const b of root.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
    for (const b of root.querySelectorAll<HTMLButtonElement>('.sk-rail-btn[data-act="undo"]')) b.disabled = !past.length;
    for (const b of root.querySelectorAll<HTMLButtonElement>('.sk-rail-btn[data-act="redo"]')) b.disabled = !future.length;
    q('[data-act="fronts"]').setAttribute('aria-pressed', String(hideFronts));
    root.classList.toggle('has-doors', seen.cells.some(c => c.cell.front !== 'open'));
    q<HTMLElement>('.sk-size').hidden = !seen.sketch;
    field('w', seen.sketch?.w); field('h', seen.sketch?.h); field('d', drawing.d);
    kit.render(read().design ?? (empty ??= check(newSketch(100, 200, drawing.d)).design), !piece, offersFitting);
    const now = read(), first = now.seen.problems[0]?.message ?? now.problems[0]?.message, status = q<HTMLElement>('.sk-status');
    // Before there is a piece nothing is wrong: the lines drawn so far are on their way to one.
    const wrong = now.seen.sketch ? first : undefined, said = note ?? notice;
    status.textContent = said?.message || wrong || (kit.inHand ? `${kit.inHandName}: tap where it goes.` : now.seen.sketch ? HINTS[tool] : drawing.panels.length ? 'Keep going: two sides and a top make the piece.' : INK_START);
    // A hint is the desk's alone: on a phone only what has to be said shows.
    status.classList.toggle('is-hint', !said?.message && !wrong && !kit.inHand);
    status.classList.toggle('is-bad', said?.message ? said.bad : !!wrong);
    const build = q<HTMLButtonElement>('[data-act="build"]');
    build.lastChild!.textContent = label; build.disabled = !now.seen.sketch || !!first;
    q<HTMLElement>('.sk-empty').hidden = drawing.panels.length > 0; renderPop();
  }
  function field(key: 'w' | 'h' | 'd', value: number | undefined) { const input = q<HTMLInputElement>(`[data-frame="${key}"]`); if (value !== undefined && input !== focused()) input.value = String(value); }
  function renderCatalog() { shelf.hidden = !catalog.open; q<HTMLElement>('.sk-start').setAttribute('aria-expanded', String(catalog.open)); if (catalog.open) shelf.innerHTML = catalogMarkup(catalog.group, templates()); }
  /** The panel for what is picked, beside it (in the bar on a phone), and nothing when nothing is, or while
   * something is held. */
  function renderPop() {
    const markup = hands.busy || kit.pulling ? null : corners.panel() ?? (laid ? null : chosen.markup());
    pop.hidden = markup === null;
    if (markup === null) { popMarkup = ''; return; }
    bar.shut();
    // Rewritten only when it changes, so a button pressed is still there when its click lands, and a field being typed in
    // keeps its text.
    if (markup !== popMarkup && !(pop.contains(focused()) && focused()?.tagName === 'INPUT')) { pop.innerHTML = markup; popMarkup = markup; }
    if (narrow()) { pop.style.left = pop.style.top = ''; return; }
    const r: SketchRect | null = corners.rect() ?? chosen.rect();
    if (r) placeBeside(pop, stage, view, read().seen.box ?? r, r);
  }

  /** Room round a framed piece: its sizes below and to the left, clear of the pieces to start from when they are open. */
  function room() {
    const box = stage.getBoundingClientRect(), beside = !shelf.hidden && shelf.offsetHeight > box.height * .6;
    return { top: 24, bottom: 82, right: beside ? shelf.offsetWidth + 12 : 0 };
  }
  /** How many sections are open to the floor, as the drawing now reads. */
  const openSections = () => read().seen.cells.filter(c => c.cell.floor === 'open').length;
  function say(message: string, bad = true) { notice = message ? { message, bad } : null; render(); }
  /** A drawing kept, as one undo step: its frame tidied, and a door too wide for one leaf made two. The view stays as the
   * user left it. */
  function commit(next: SketchDrawing, pick: Picked = {}) {
    live = null; preview = undefined; note = undefined;
    let kept = tidyFrame(next), paired = false;
    for (const p of read(kept).problems.filter(isLeafProblem)) {
      const { seen } = read(kept), c = seen.cells.find(x => x.cell.front === 'door' && (x.path === p.path || x.parent === p.path));
      const two = c && setDoor(kept, seen, c.path, { front: 'pair', hinge: undefined });
      const candidate = two && read(two);
      if (two && candidate?.design && !candidate.problems.some(x => x.path === p.path) && !doorBuildProblem(studioCtx, candidate.design)) { kept = two; paired = true; }
    }
    const opened = openSections();
    // On a phone the panel takes the tools' place: what was just put or moved is lit, and a tap on it opens its panel.
    laid = narrow() && !picked.cell && JSON.stringify(pick) !== JSON.stringify(picked); picked = pick;
    notice = null; ink.hush();
    if (JSON.stringify(kept) !== JSON.stringify(drawing)) { past.push(drawing); if (past.length > 200) past.shift(); future = []; drawing = kept; }
    if (paired) notice = { message: 'Too wide for one door: made it two doors.', bad: false };
    else if (opened > openSections() && read().seen.sketch) notice = { message: 'This section has its floor board back, for what stands in it.', bad: false };
    render();
  }

  const strokeOf = (path: readonly { x: number; y: number }[], touch: boolean) => {
    limits ??= frameLimits(check, drawing.d);
    return readStroke(path, drawing, { scale: view.px(), touch, corners: corners.ink, frame: limits }, check, read().problems);
  };
  /** The board a stroke would put in if the pen lifted now, faint under the ink. */
  function foresee(path: readonly { x: number; y: number }[], touch: boolean): SketchScene['preview'] {
    const { piece } = read(), meant = piece && strokeOf(path, touch);
    if (!piece || meant?.kind !== 'drawing' || meant.made.corners.length) return undefined;
    const put = keepStroke(studioCtx, piece, meant.drawing);
    return put?.kept.ok && put.added.length === 1 ? { panel: put.added[0], faint: true } : undefined;
  }
  /** A stroke drawn: read, and what it means put on the drawing, settling in where the ink was. What it cannot be is said
   * plainly beside it, never as something wrong. */
  function inked(path: readonly { x: number; y: number }[], touch: boolean) {
    const meant = strokeOf(path, touch), { piece, seen } = read(), before = drawing;
    const nothing = (said: string) => { ink.end(false); ink.say(said, false); updateRulers(); };
    if (meant.kind === 'none') {
      const thing = piece && meant.scratched && objectAt(studioCtx, piece, meant.scratched.x, meant.scratched.y, 2);
      if (!piece || !thing?.item) { nothing(meant.said); return; }
      ink.end(true); commit(withoutFitting(studioCtx, piece, thing).drawing); ink.say('Taken out', true);
      return;
    }
    if (meant.kind === 'front') {
      const c = seen.cells.find(x => x.rect.x0 === meant.rect.x0 && x.rect.y0 === meant.rect.y0);
      ink.end(true);
      if (c) chosen.setCell(c.path, meant.cell);
      if (drawing !== before && !notice) ink.say(meant.said, true);
      return;
    }
    const put = piece && keepStroke(studioCtx, piece, meant.drawing);
    if (piece && !put) { nothing('There is a board there already.'); return; }
    if (put && put.kept.ok === false) { nothing(put.kept.message); return; }
    ink.end(true);
    // Drawing begun by hand: the pieces to start from make way.
    if (catalog.open) { catalog = { ...catalog, open: false }; renderCatalog(); }
    corners.unpick(); commit(put?.kept.ok ? put.kept.drawing : meant.drawing);
    // A corner just curved is picked, so How curved is at hand: its panel says what it became, no note over it.
    const curved = meant.made.corners.find(at => drawing.corners?.[at]), panels = put ? put.added.map(p => p.id) : meant.made.panels;
    if (curved) { corners.pick(curved); render(); }
    ink.settle(svg, panels, meant.made.corners.length > 0);
    if (!curved || panels.length) ink.say(meant.note ? [meant.said, meant.note].filter(Boolean).join(' · ') : meant.said, true);
  }

  lifetime.listen(svg, 'wheel', (e: Event) => { const ev = e as WheelEvent; ev.preventDefault(); framing = false; view.zoomAt(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * .0015)); render(); }, { passive: false });
  const ResizeWatch = root.ownerDocument.defaultView?.ResizeObserver;
  if (ResizeWatch) lifetime.observe(new ResizeWatch(() => { if (framing) view.fit(drawing, room()); render(); }), stage);
  aboveKeyboard({ root, lifetime, narrow, typing });
  /** Framed whole while a size is typed; then as it was, or whole again where the piece is no longer the same. */
  function typing() {
    const back = view.keep(), before = drawing;
    view.fit(drawing, room()); render();
    return () => { if (drawing === before) back(); else view.fit(drawing, room()); render(); };
  }
  lifetime.cleanup(onLengthUnitChange(() => render()));
  lifetime.listen(pop, 'pointerdown', () => hands.untapped());
  lifetime.listen(root, 'click', (e: Event) => click(e.target as HTMLElement, (e as MouseEvent).detail));
  function click(target: HTMLElement, detail: number) {
    if (bar.click(target)) { render(); return; }
    const act = target.closest<HTMLElement>('[data-act]')?.dataset.act, use = target.closest<HTMLElement>('[data-tool]')?.dataset.tool as SketchTool | undefined;
    if (act) return action(act);
    if (use) return take(use);
    if (kit.click(target)) return;
    if (pop.contains(target)) {
      if (detail && hands.justTapped()) return;
      if (corners.click(target)) render(); else chosen.click(target);
      return;
    }
    const group = target.closest<HTMLElement>('[data-catalog-group]')?.dataset.catalogGroup as SketchCatalogGroup | undefined;
    if (group) { catalog = { group, open: true }; renderCatalog(); return; }
    if (target.closest('[data-catalog-toggle]')) { catalog = { ...catalog, open: !catalog.open }; picked = {}; renderCatalog(); render(); return; }
    const template = sketchTemplate(target.closest<HTMLElement>('[data-sketch-template]')?.dataset.sketchTemplate ?? '', templates());
    if (!template) return;
    catalog = { ...catalog, open: false }; renderCatalog();
    const boards = boardsOf(template.preset); // a new piece of its preset's (B75)
    commit(templateDrawing(template, boards.boardThickness, boards.plinthHeight)); view.fit(drawing, room()); render();
  }
  function take(next: SketchTool) { tool = next; kit.putBack(); svg.style.cursor = ''; notice = null; render(); }
  function action(act: string) {
    if (act === 'close') return close();
    if (act === 'undo' && past.length) { future.push(drawing); drawing = past.pop()!; notice = null; picked = {}; }
    else if (act === 'redo' && future.length) { past.push(drawing); drawing = future.pop()!; notice = null; picked = {}; }
    else if (act === 'fronts') hideFronts = !hideFronts;
    else if (act === 'fit') view.fit(drawing, room());
    else if (act === 'clear' && drawing.panels.length) { commit(emptyDrawing(drawing.d, drawing.boardThickness, drawing.plinthHeight)); return; }
    else if (act === 'build') return build();
    render();
  }
  lifetime.listen(root, 'change', (e: Event) => {
    const input = e.target as HTMLInputElement, value = Number(input.value), { seen } = read();
    if (!Number.isFinite(value) || corners.change(input) || chosen.change(input, value)) return;
    const key = input.dataset.frame as 'w' | 'h' | 'd' | undefined;
    if (!key) return;
    if (key === 'd') { commit({ ...drawing, d: value }); return; }
    const { piece } = read(), taller = key === 'h' && piece ? topAt(studioCtx, piece, value, next => newProblem(desk, next)) : null;
    if (taller) { commit(taller); return; }
    if (!seen.sketch || !seen.box) return;
    const resized = resizeFrame(seen.sketch, { [key]: value }, boardOf(drawing), boardOf(drawing), plinthOfDrawing(drawing));
    if ('message' in resized) { say(resized.message); return; }
    commit(corners.fit(drawingFromSketch(resized.sketch, { x: seen.box.x0 }, drawing.boardThickness, drawing.plinthHeight)));
  });
  // While the sheet is open the keys are its own, wherever the last click left the focus.
  lifetime.listen(root.ownerDocument, 'keydown', (e: Event) => {
    const ev = e as KeyboardEvent, at = ev.composedPath()[0] as HTMLElement | undefined;
    if (root.hidden || q('.intro-card:not([hidden])')) return;
    const typing = !!at && ['INPUT', 'SELECT', 'TEXTAREA'].includes(at.tagName), key = ev.key.toLowerCase(), command = ev.metaKey || ev.ctrlKey;
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      if (typing) at!.blur();
      if (bar.shut()) return;
      if (hands.giveUp()) return;
      if (kit.inHand || kit.pulling) kit.putBack(); else { corners.unpick(); desk.pick({}); }
      return;
    }
    if (typing) return;
    const done = () => { ev.preventDefault(); ev.stopPropagation(); }, step = ev.shiftKey ? 10 : 1;
    const arrow = ({ arrowup: [0, step], arrowdown: [0, -step], arrowleft: [-step, 0], arrowright: [step, 0] } as const)[key as 'arrowup'];
    if (command && (key === 'z' || key === 'y')) { done(); action(key === 'y' || ev.shiftKey ? 'redo' : 'undo'); }
    else if (command && key === 'd') { done(); chosen.duplicate(); }
    else if (command && key === 'c' && chosen.copied()) { done(); clipboard = chosen.copied(); }
    else if (command && key === 'v' && clipboard) { done(); if (!hands.pasteAt(clipboard)) say('Point at the space to paste it into.', false); }
    else if (command || ev.altKey) return;
    else if (key === 'delete' || key === 'backspace') { done(); chosen.remove(); }
    else if (arrow && (picked.panel || picked.item)) { done(); chosen.nudge(arrow[0], arrow[1]); }
    else if (TOOL_KEYS[key]) { done(); take(TOOL_KEYS[key]!); }
  }, { capture: true });
  function build() { const { seen } = read(); if (!seen.sketch) return; const left = finish(seen.sketch); if (left.length) { say(left[0]!.message); return; } close(); }
  function open(start: SketchDrawing, buildLabel: string) {
    if (!root.isConnected) dom.$('#app').append(root);
    readings = new WeakMap(); hands.reset(); live = null; preview = undefined; note = undefined; tool = 'draw';
    drawing = start; past = []; future = []; picked = {}; notice = null; label = buildLabel; hideFronts = false; bar.shut(); framing = true; limits = undefined; ink.fresh();
    root.hidden = false; shownTemplates = undefined; shown?.(true); catalog = { ...catalog, open: false }; renderCatalog();
    view.later(() => { view.fit(drawing, room()); render(); svg.focus({ preventScroll: true }); });
  }
  function close() { kit.putBack(); hands.reset(); live = null; preview = undefined; root.hidden = true; shown?.(false); }
  return { open, close, get active() { return !root.hidden; }, get drawing() { return drawing; }, root };
}

export type { Sketch };
