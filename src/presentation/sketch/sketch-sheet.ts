import type { Sketch, SketchCell, SketchRect } from '../../domain/sketch/sketch';
import { boardOf, emptyDrawing, markFront, markSpace, movePanel, panelEndNear, panelGaps, panelNear, plinthOfDrawing, removePanel, setPanelGap, stretchPanel, type SketchDrawing } from '../../domain/sketch/sketch-panels';
import { INK_START } from '../../domain/sketch/ink/ink-read';
import { drawingFromSketch, recognize, tidyFrame, type Recognition } from '../../domain/sketch/sketch-recognize';
import { resizeFrame } from '../../domain/sketch/sketch-edits';
import { defaultCount, fillRange, type SketchProblem } from '../../domain/sketch/sketch-rules';
import { addFitting, fittingChoices, quickFills, type QuickFills } from '../../domain/sketch/sketch-fittings';
import { itemIndexAt, moveCellFill, repositionCellFill } from '../../domain/sketch/sketch-move-fill';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { FittingKind } from '../../domain/wardrobe/fittings';
import { sketchCatalog, sketchTemplate, templateDrawing, type SketchCatalogGroup, type SketchTemplate } from '../../domain/sketch/sketch-catalog';
import { offeredSketchTemplates } from '../../domain/sketch/sketch-catalog-offer';
import { snapToleranceCm } from '../../domain/geometry/alignment';
import { sketchCanvasMarkup, type SketchScene } from './sketch-canvas';
import { createSketchCorners } from './sketch-corners';
import { createSketchInk, frameLimits, readStroke } from './sketch-ink';
import { boardMenuMarkup, spaceChoice, spaceMenuMarkup } from './sketch-front-menu';
import { catalogMarkup } from './sketch-catalog-bar';
import { createSketchView, placeBeside } from './sketch-view';
import { createSketchRulers, panelSpan, pathSpan } from './sketch-rulers';
import { onLengthUnitChange } from '../editor/length-unit-state';
import { SHEET_MARKUP } from './sketch-sheet-markup';
import type { SketchSheetPorts } from './sketch-sheet.ports';

/** No quick fill while the drawing is not yet a piece: nothing could be built into it. */
const NO_FILLS: QuickFills = { shelves: false, drawers: false, rail: false };

type Gesture =
  | { kind: 'ink'; touch: boolean; path: { x: number; y: number }[] }
  | { kind: 'move'; id: string; from: SketchDrawing; offset: number; moved: boolean; touch: boolean }
  | { kind: 'stretch'; id: string; end: 'from' | 'to'; from: SketchDrawing; touch: boolean }
  | { kind: 'move-fill'; path: string; from: SketchDrawing; start: { x: number; y: number }; moved: boolean; touch: boolean; item: number }
  | { kind: 'pan'; client: { x: number; y: number } } | { kind: 'pinch' };

/**
 * The sketch sheet: a piece drawn from the front as on paper, with a pen. There are no
 * modes and nothing to learn. Whatever is drawn shows as ink as the hand makes it; when the pen lifts it is read
 * (`readInk`: a whole outline or lines that make one, boards across spaces, curved corners, a scratch-out) and settles in,
 * put right, and a note says what it became, with Undo. A stroke that means nothing here changes nothing and is no error:
 * the note says what can be drawn. Everything is put right afterwards by tapping it: a tap picks a space, a board or a
 * corner, and only what is picked gets a panel, beside it: for a space what is in front and inside, for a board its gaps
 * and Remove, for a corner Curved and How curved. A picked board drags to move (the boards resting on it follow) and its
 * ends drag to lengthen or shorten it. Two fingers, the wheel or the middle button move the view. Build in 3D is one undo step.
 */
export function createSketchSheet({ dom, lifetime, check, finish, shown, offer, startOf, boardsOf, cornerOffer }: SketchSheetPorts) {
  const root = dom.document.createElement('div');
  root.className = 'sketch-sheet';
  root.hidden = true;
  for (const [name, value] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', 'Sketch']] as const) root.setAttribute(name, value);
  root.innerHTML = SHEET_MARKUP;
  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const svg = q<SVGSVGElement>('.sk-svg'), stage = q<HTMLElement>('.sk-stage'), pop = q<HTMLElement>('.sk-pop'), shelf = q<HTMLElement>('.sk-catalog');
  const view = createSketchView(svg, fn => lifetime.frame(fn));
  const { offersFitting } = offer;
  /** The ready pieces the business shows, at its sizes: built when the catalogue first opens. */
  let shownTemplates: readonly SketchTemplate[] | undefined;
  const templates = () => shownTemplates ??= offeredSketchTemplates(offer, sketchCatalog(startOf, offer.storagePresets));

  let drawing: SketchDrawing = emptyDrawing(), past: SketchDrawing[] = [], future: SketchDrawing[] = [], label = 'Build in 3D';
  let seen: Recognition = recognize(drawing), problems: readonly SketchProblem[] = [], picked: { panel?: string; cell?: string } = {};
  /** The piece the drawing makes, as built: what its spaces can take. `more`: Inside shows every fitting, not just the
   * quick fills. */
  let design: EditorDesign | null = null, more = false;
  let popMarkup = '', preview: SketchScene['preview'], hideFronts = false, catalog: { group: SketchCatalogGroup; open: boolean } = { group: 'wardrobes', open: false };
  let gesture: Gesture | null = null, checked: SketchDrawing | null = null, framing = false;
  /** The outer sizes a piece drawn here may have: a frame drawn outside them is made the nearest it can be. */
  let limits: ReturnType<typeof frameLimits> | undefined;
  /** When the drawing was last tapped. A tap is read from its pointer events; the click a touch makes after them lands
   * where the finger was, which can be the panel the tap just opened (a phone's rises from the bottom): dropped there. */
  let tapped = -Infinity;
  /** The last thing the sheet had to say about what was just tried (a board that cannot go there, a piece that does not fit
   * in the room), in its own status line: the editor's toast is under the sheet. Kept until the drawing next changes. */
  let notice: { message: string; bad: boolean } | null = null, hover: { x: number; y: number } | undefined;
  const pointers = new Map<number, { x: number; y: number }>();
  const tolerance = (touch = false) => snapToleranceCm(1 / view.px(), touch);
  const reach = (touch = false) => (touch ? 26 : 10) * view.px();
  const hit = (touch = false) => Math.max(tolerance(touch), reach(touch) / 2);
  const narrow = () => stage.getBoundingClientRect().width <= 640;
  const designOf = (d: SketchDrawing) => { const s = recognize(d).sketch; return s ? check(s).design : null; };
  const corners = createSketchCorners({ offer: cornerOffer, drawing: () => drawing, designOf, seen: () => seen, commit: next => commit(next), lifetime, root, redraw: () => render() });
  const ink = createSketchInk({ stage, lifetime }), rulers = createSketchRulers({ stage });
  const focused = () => (root.getRootNode() as Document | ShadowRoot).activeElement;
  function updateRulers() {
    const g = gesture, span = g?.kind === 'ink' ? pathSpan(g.path) : g?.kind === 'stretch' || (g?.kind === 'move' && g.moved) ? panelSpan(drawing.panels.find(p => p.id === g.id)) : undefined;
    rulers.update({ view: view.visible(), scale: 1 / view.px(), cursor: hover, span, active: !!span });
  }

  function render() {
    if (root.hidden) return;
    // Read and checked once per drawing: a board being drawn only previews.
    if (checked !== drawing) {
      seen = recognize(drawing);
      const made = seen.sketch ? check(seen.sketch) : null;
      problems = made?.problems ?? [];
      design = made?.design ?? null;
      checked = drawing;
      if (picked.cell && !seen.cells.some(c => c.path === picked.cell)) picked = {};
      if (picked.panel && !drawing.panels.some(p => p.id === picked.panel)) picked = {};
    }
    view.apply();
    const badCells = new Set(problems.map(p => p.path).filter(p => p !== 'frame'));
    svg.innerHTML = sketchCanvasMarkup({ drawing, seen, px: view.px(), view: view.visible(), picked, preview, badCells, hideFronts }) + corners.render(design, view.px());
    updateRulers();
    q<HTMLButtonElement>('[data-act="undo"]').disabled = !past.length;
    q<HTMLButtonElement>('[data-act="redo"]').disabled = !future.length;
    q<HTMLButtonElement>('[data-act="fronts"]').setAttribute('aria-pressed', String(hideFronts));
    q<HTMLElement>('.sk-size').hidden = !seen.sketch;
    field('w', seen.sketch?.w); field('h', seen.sketch?.h); field('d', drawing.d);
    const first = seen.problems[0]?.message ?? problems[0]?.message;
    const status = q<HTMLElement>('.sk-status');
    // Before there is a piece nothing is wrong: the lines drawn so far are on their way to one.
    const wrong = seen.sketch ? first : undefined;
    status.textContent = notice?.message ?? wrong ?? (seen.sketch ? 'Draw shelves and uprights inside, or tap anything to change it.' : drawing.panels.length ? 'Keep going: two sides and a top make the piece.' : INK_START);
    status.classList.toggle('is-bad', notice ? notice.bad : !!wrong);
    const build = q<HTMLButtonElement>('[data-act="build"]');
    build.lastChild!.textContent = label; build.disabled = !seen.sketch || !!first;
    q<HTMLElement>('.sk-empty').hidden = drawing.panels.length > 0; renderPop();
  }
  function field(key: 'w' | 'h' | 'd', value: number | undefined) { const input = q<HTMLInputElement>(`[data-frame="${key}"]`); if (value !== undefined && input !== focused()) input.value = String(value); }
  function renderCatalog() { shelf.hidden = !catalog.open; q<HTMLElement>('.sk-start').setAttribute('aria-expanded', String(catalog.open)); if (catalog.open) shelf.innerHTML = catalogMarkup(catalog.group, templates()); }
  /** The panel for what is picked, beside it (a sheet at the bottom on a phone), and nothing when nothing is. */
  function renderPop() {
    const cell = picked.cell !== undefined ? seen.cells.find(c => c.path === picked.cell) : undefined;
    const board = picked.panel ? drawing.panels.find(p => p.id === picked.panel) : undefined, corner = corners.panel();
    pop.hidden = !cell && !board && !corner;
    if (pop.hidden) { popMarkup = ''; return; }
    const markup = corner ?? (cell ? spaceMenuMarkup(cell.cell, cell.rect, problems.find(p => p.path === cell.path || cell.parent !== undefined && p.path === cell.parent)?.message, design ? fittingChoices(design, offersFitting) : [], more,
      design ? quickFills(design, cell.room, offersFitting) : NO_FILLS)
      : boardMenuMarkup(board!.axis, panelGaps(drawing, board!.id)));
    // Rewritten only when it changes, so a button pressed is still there when its click lands, and a field being typed in
    // keeps its text.
    if (markup !== popMarkup && !(pop.contains(focused()) && focused()?.tagName === 'INPUT')) { pop.innerHTML = markup; popMarkup = markup; }
    if (narrow()) { pop.style.left = pop.style.top = ''; return; }
    const t = boardOf(drawing);
    const r: SketchRect = corners.rect() ?? (cell ? cell.rect : board!.axis === 'v'
      ? { x0: board!.at - t / 2, x1: board!.at + t / 2, y0: board!.from, y1: board!.to } : { x0: board!.from, x1: board!.to, y0: board!.at - t / 2, y1: board!.at + t / 2 });
    placeBeside(pop, stage, view, seen.box ?? r, r);
  }

  /** Room round a framed piece: its sizes below and to the left, clear of the pieces to start from when they are open. */
  function room() {
    const box = stage.getBoundingClientRect(), panel = [shelf, ...(narrow() ? [pop] : [])].find(p => !p.hidden)?.getBoundingClientRect();
    const beside = panel && panel.height > box.height * .6 ? panel.width + 12 : 0, below = panel && !beside ? panel.height : 0;
    return { top: 24, bottom: below ? below + 24 : 82, right: beside };
  }
  function oneDoorFits(rect: SketchRect, leafRect?: SketchRect) {
    const tried = recognize(leafRect ? markFront(drawing, leafRect, { front: 'door' }) : markSpace(drawing, rect, { front: 'door' })), cell = tried.cells.find(x => x.rect.x0 === rect.x0 && x.rect.y0 === rect.y0);
    return !!tried.sketch && !!cell && !check(tried.sketch).problems.some(p => p.path === (cell.parent ?? cell.path) && /leaf/.test(p.message));
  }
  function say(message: string, bad = true) { notice = { message, bad }; render(); }
  function commit(next: SketchDrawing) {
    if (next === drawing) return;
    notice = null; past.push(drawing); if (past.length > 200) past.shift(); future = [];
    drawing = tidyFrame(next); render();
  }
  /** What a space holds or how it closes: counts kept within what fits, and a door too wide for one leaf made a pair.
   * `freely`: made even if the space still has a problem (a fitting taken out of one that holds too much). */
  function setCell(path: string, patch: Partial<SketchCell>, freely = false) {
    const c = seen.cells.find(x => x.path === path);
    if (!c) return;
    let change = patch;
    const paired = patch.front === 'door' && !oneDoorFits(c.rect, c.leafRect);
    if (paired) change = { ...patch, front: 'pair', hinge: undefined };
    const t = boardOf(drawing), h = c.room.y1 - c.room.y0, next = { ...c.cell, ...change }, range = fillRange(next.fill, h, t);
    if (next.fill === 'shelves' || next.fill === 'drawers') {
      if (!range) { say(`This space is too low for ${next.fill}.`); return; }
      next.count = Math.min(range[1], Math.max(range[0], next.count ?? defaultCount(next.fill, h, t) ?? range[0]));
    }
    const isFront = change.front !== undefined || change.hinge !== undefined || change.glass !== undefined;
    const result = c.leafRect && isFront ? markFront(drawing, c.leafRect, change)
      : markSpace(drawing, c.rect, { ...change, ...(next.count !== undefined ? { count: next.count } : {}) });
    // A choice the space cannot take is not made: the reason is said instead (a rail too low, drawers too narrow).
    const tried = recognize(result), cell = tried.cells.find(x => x.rect.x0 === c.rect.x0 && x.rect.y0 === c.rect.y0);
    const refused = tried.sketch && cell && !change.front && !freely ? check(tried.sketch).problems.find(p => p.path === cell.path && !/leaf/.test(p.message)) : undefined;
    if (refused) { say(refused.message); return; }
    commit(result);
    if (paired) say('Too wide for one door: made it two doors.', false);
  }
  /** What is picked changed. The view stays as the user left it. */
  function repick(next: { panel?: string; cell?: string }) { picked = next; corners.unpick(); render(); }
  /** A fitting put into the picked space, on top of what it holds; or why it does not fit. */
  function putIn(kind: FittingKind) {
    const c = picked.cell !== undefined ? seen.cells.find(x => x.path === picked.cell) : undefined;
    if (!c || !design) return;
    const added = addFitting(design, c.cell, { w: c.rect.x1 - c.rect.x0, h: c.rect.y1 - c.rect.y0 }, kind, offersFitting);
    if ('message' in added) { say(added.message); return; }
    setCell(c.path, { fill: 'fittings', count: undefined, items: added.cell.items });
  }
  const cellAt = (x: number, y: number) => seen.cells.find(c => x > c.rect.x0 && x < c.rect.x1 && y > c.rect.y0 && y < c.rect.y1);

  // Drawing, moving a picked board, and the view (two fingers, the wheel, the middle button).
  lifetime.listen(svg, 'pointerdown', (e: Event) => {
    const ev = e as PointerEvent, p = view.toWorld(ev.clientX, ev.clientY), touch = ev.pointerType === 'touch';
    framing = false;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    svg.setPointerCapture?.(ev.pointerId);
    ev.preventDefault();
    if (pointers.size === 2) {
      if (gesture?.kind === 'move' || gesture?.kind === 'stretch' || gesture?.kind === 'move-fill') drawing = gesture.from;
      ink.drop(); gesture = { kind: 'pinch' }; preview = undefined; view.pinchStart([...pointers.values()]); render(); return;
    }
    if (pointers.size > 2) return;
    if (ev.button === 1) { gesture = { kind: 'pan', client: { x: ev.clientX, y: ev.clientY } }; return; }
    // A picked board moves (its ends stretch); a picked filled space drags its contents; anywhere else the pen draws.
    const board = picked.panel ? drawing.panels.find(x => x.id === picked.panel) : undefined;
    const end = board && panelEndNear(board, p.x, p.y, reach(touch), boardOf(drawing));
    if (board && end) { gesture = { kind: 'stretch', id: board.id, end, from: drawing, touch }; return; }
    if (corners.down(p, reach(touch))) { gesture = null; return; }
    const near = panelNear(drawing, p.x, p.y, hit(touch));
    if (near && near.id === picked.panel) { gesture = { kind: 'move', id: near.id, from: drawing, offset: (near.axis === 'v' ? p.x : p.y) - near.at, moved: false, touch }; return; }
    const pickedCell = !near && picked.cell !== undefined ? seen.cells.find(c => c.path === picked.cell) : undefined;
    if (pickedCell && pickedCell.cell.fill !== 'empty' && cellAt(p.x, p.y)?.path === pickedCell.path) {
      gesture = { kind: 'move-fill', path: pickedCell.path, from: drawing, start: p, moved: false, touch, item: itemIndexAt(pickedCell, p) }; return;
    }
    gesture = { kind: 'ink', touch, path: [p] };
    ink.hush(); ink.start(ev.clientX, ev.clientY);
  });
  lifetime.listen(svg, 'pointermove', (e: Event) => {
    const ev = e as PointerEvent, p = view.toWorld(ev.clientX, ev.clientY);
    hover = p;
    if (!pointers.has(ev.pointerId)) { updateRulers(); return; }
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const g = gesture;
    if (!g) { if (pointers.size === 1 && corners.move(p, tolerance(ev.pointerType === 'touch'))) render(); return; }
    if (g.kind === 'pinch') { view.pinchMove([...pointers.values()]); render(); return; }
    if (g.kind === 'pan') { view.panBy(ev.clientX - g.client.x, ev.clientY - g.client.y); g.client = { x: ev.clientX, y: ev.clientY }; render(); return; }
    if (g.kind === 'ink') {
      for (const c of ev.getCoalescedEvents?.() ?? [ev]) { g.path.push(view.toWorld(c.clientX, c.clientY)); ink.add(c.clientX, c.clientY); }
      updateRulers(); return;
    }
    if (g.kind === 'stretch') {
      const panel = g.from.panels.find(x => x.id === g.id)!, stretched = stretchPanel(g.from, g.id, g.end, panel.axis === 'v' ? p.y : p.x, tolerance(g.touch));
      drawing = stretched.drawing;
      preview = { panel: drawing.panels.find(x => x.id === g.id)!, guides: stretched.guide ? [stretched.guide] : [] };
      render();
      return;
    }
    if (g.kind === 'move-fill') {
      if (!g.moved && Math.hypot(p.x - g.start.x, p.y - g.start.y) <= (g.touch ? 10 : 5) * view.px()) return;
      g.moved = true;
      const baseSeen = recognize(g.from), src = baseSeen.cells.find(c => c.path === g.path), over = baseSeen.cells.find(c => p.x > c.rect.x0 && p.x < c.rect.x1 && p.y > c.rect.y0 && p.y < c.rect.y1);
      if (over && over.path !== g.path) { drawing = g.from; preview = { area: over.rect }; }
      else if (src && design) { preview = undefined; drawing = repositionCellFill(g.from, src, design, offersFitting, p.x - g.start.x, p.y - g.start.y, g.item); }
      render(); return;
    }
    const panel = g.from.panels.find(x => x.id === g.id)!, raw = (panel.axis === 'v' ? p.x : p.y) - g.offset;
    if (!g.moved && Math.abs(raw - panel.at) < tolerance(g.touch) / 2) return;
    g.moved = true;
    const moved = movePanel(g.from, g.id, raw, tolerance(g.touch));
    drawing = moved.drawing;
    picked = { panel: g.id };
    preview = { guides: moved.guide ? [moved.guide] : [] };
    render();
  });
  const end = (cancel: boolean) => (e: Event) => {
    const ev = e as PointerEvent;
    if (!pointers.delete(ev.pointerId)) return;
    const g = gesture;
    if (pointers.size > 0) return;
    gesture = null; preview = undefined;
    if (!g && corners.up()) { render(); return; }
    if (!g || g.kind === 'pinch' || g.kind === 'pan' || cancel) { ink.drop(); corners.cancel(); if (g?.kind === 'move' || g?.kind === 'stretch' || g?.kind === 'move-fill') drawing = g.from; render(); return; }
    if (g.kind === 'move-fill') {
      const last = view.toWorld(ev.clientX, ev.clientY);
      if (!g.moved) { tap(last, g.touch); return; }
      const baseSeen = recognize(g.from), src = baseSeen.cells.find(c => c.path === g.path), over = baseSeen.cells.find(c => last.x > c.rect.x0 && last.x < c.rect.x1 && last.y > c.rect.y0 && last.y < c.rect.y1);
      if (src && over && over.path !== src.path) {
        drawing = g.from; const res = moveCellFill(g.from, src, over, check);
        if ('drawing' in res) { picked = { cell: res.targetPath }; commit(res.drawing); } else if (res.message) say(res.message); else render();
        return;
      }
      const next = drawing; drawing = g.from; if (next !== g.from) commit(next); else render();
      return;
    }
    if (g.kind === 'stretch') { const stretched = drawing; drawing = g.from; commit(stretched); return; }
    if (g.kind === 'move') {
      // A board tapped is picked (tapped again, let go); a board dragged has moved.
      if (g.moved) { const moved = drawing; drawing = g.from; picked = { panel: g.id }; commit(moved); } else { picked = picked.panel === g.id ? {} : { panel: g.id }; render(); }
      return;
    }
    const last = view.toWorld(ev.clientX, ev.clientY), first = g.path[0]!; g.path.push(last);
    // A press that stays within a fingertip is a tap.
    if (g.path.every(q => Math.hypot(q.x - first.x, q.y - first.y) <= (g.touch ? 10 : 5) * view.px())) { ink.drop(); tap(last, g.touch); return; }
    inked(g.path, g.touch);
  };
  /** A tap: picks a curved corner, a board or a space (tapped again, lets it go). */
  function tap(at: { x: number; y: number }, touch: boolean) {
    tapped = performance.now();
    if (corners.tap(at, reach(touch))) { picked = {}; render(); return; }
    const board = panelNear(drawing, at.x, at.y, hit(touch)), c = board ? undefined : cellAt(at.x, at.y);
    repick(board ? (picked.panel === board.id ? {} : { panel: board.id }) : c && picked.cell !== c.path ? { cell: c.path } : {});
  }
  /** A stroke drawn: read, and what it means put on the drawing, settling in where the ink was. What it cannot be is said
   * plainly beside it, never as something wrong. */
  function inked(path: readonly { x: number; y: number }[], touch: boolean) {
    limits ??= frameLimits(check, drawing.d);
    const meant = readStroke(path, drawing, { scale: view.px(), touch, corners: corners.ink, frame: limits }, check, problems);
    if (meant.kind === 'none') { ink.end(false); ink.say(meant.said, false); updateRulers(); return; }
    const before = drawing;
    if (meant.kind === 'front') {
      const c = seen.cells.find(x => x.rect.x0 === meant.rect.x0 && x.rect.y0 === meant.rect.y0);
      ink.end(true);
      if (c) setCell(c.path, meant.cell);
      if (drawing !== before && !notice) ink.say(meant.said, true);
      return;
    }
    ink.end(true);
    // Drawing begun by hand: the pieces to start from make way.
    if (catalog.open) { catalog = { ...catalog, open: false }; renderCatalog(); }
    picked = {}; corners.unpick(); commit(meant.drawing);
    // A corner just curved is picked, so How curved is at hand: its panel says what it became, no note over it.
    const curved = meant.made.corners.find(at => drawing.corners?.[at]);
    if (curved) { corners.pick(curved); render(); }
    ink.settle(svg, meant.made.panels, meant.made.corners.length > 0);
    if (!curved || meant.made.panels.length) ink.say(meant.note ? [meant.said, meant.note].filter(Boolean).join(' · ') : meant.said, true);
  }
  lifetime.listen(svg, 'pointerup', end(false)); lifetime.listen(svg, 'pointercancel', end(true));
  lifetime.listen(svg, 'pointerleave', () => { hover = undefined; updateRulers(); });
  lifetime.listen(svg, 'wheel', (e: Event) => { const ev = e as WheelEvent; ev.preventDefault(); view.zoomAt(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * .0015)); render(); }, { passive: false });
  const ResizeWatch = root.ownerDocument.defaultView?.ResizeObserver;
  if (ResizeWatch) lifetime.observe(new ResizeWatch(() => { if (framing) view.fit(drawing, room()); render(); }), stage);
  lifetime.cleanup(onLengthUnitChange(() => render()));
  lifetime.listen(pop, 'pointerdown', () => { tapped = -Infinity; });
  lifetime.listen(root, 'click', (e: Event) => click(e.target as HTMLElement, (e as MouseEvent).detail));
  function click(target: HTMLElement, detail: number) {
    const act = target.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act) return action(act);
    if (pop.contains(target)) {
      if (detail && performance.now() - tapped < 500) return;
      if (corners.click(target)) { render(); return; }
      const cell = picked.cell !== undefined ? seen.cells.find(c => c.path === picked.cell) : undefined, choice = spaceChoice(target, cell?.cell);
      if (!choice) return;
      if (choice.kind === 'close') { repick({}); return; }
      if (choice.kind === 'remove') { const id = picked.panel; repick({}); if (id) commit(removePanel(drawing, id)); return; }
      if (choice.kind === 'more') { more = !more; render(); return; }
      if (choice.kind === 'fitting') { putIn(choice.fitting as FittingKind); return; }
      if (cell) {
        const takeOut = !!target.closest('[data-take-out]');
        setCell(cell.path, choice.cell, takeOut);
        if (narrow() && !takeOut && (choice.cell.front !== undefined || choice.cell.fill !== undefined)) repick({});
      }
      return;
    }
    const group = target.closest<HTMLElement>('[data-catalog-group]')?.dataset.catalogGroup as SketchCatalogGroup | undefined;
    if (group) { catalog = { group, open: true }; renderCatalog(); return; }
    if (target.closest('[data-catalog-toggle]')) { catalog = { ...catalog, open: !catalog.open }; picked = {}; renderCatalog(); render(); return; }
    const template = sketchTemplate(target.closest<HTMLElement>('[data-sketch-template]')?.dataset.sketchTemplate ?? '', templates());
    if (!template) return;
    picked = {}; catalog = { ...catalog, open: false }; renderCatalog();
    const boards = boardsOf(template.preset); // a new piece of its preset's (B75)
    commit(templateDrawing(template, boards.boardThickness, boards.plinthHeight)); view.fit(drawing, room()); render();
  }
  function action(act: string) {
    if (act === 'close') return close();
    if (act === 'undo' && past.length) { future.push(drawing); drawing = past.pop()!; notice = null; }
    else if (act === 'redo' && future.length) { past.push(drawing); drawing = future.pop()!; notice = null; }
    else if (act === 'fronts') hideFronts = !hideFronts;
    else if (act === 'fit') view.fit(drawing, room());
    else if (act === 'clear' && drawing.panels.length) { picked = {}; commit(emptyDrawing(drawing.d, drawing.boardThickness, drawing.plinthHeight)); return; }
    else if (act === 'build') return build();
    render();
  }
  lifetime.listen(root, 'change', (e: Event) => {
    const input = e.target as HTMLInputElement, value = Number(input.value);
    if (!Number.isFinite(value) || corners.change(input)) return;
    const gap = input.dataset.gap as 'before' | 'after' | undefined;
    if (gap && picked.panel) { const id = picked.panel; input.blur(); commit(setPanelGap(drawing, id, gap, value)); return; }
    const key = input.dataset.frame as 'w' | 'h' | 'd' | undefined;
    if (!key) return;
    if (key === 'd') { commit({ ...drawing, d: value }); return; }
    if (!seen.sketch || !seen.box) return;
    const resized = resizeFrame(seen.sketch, { [key]: value }, boardOf(drawing), boardOf(drawing), plinthOfDrawing(drawing));
    if ('message' in resized) { say(resized.message); return; }
    picked = {}; commit(drawingFromSketch(resized.sketch, { x: seen.box.x0 }, drawing.boardThickness, drawing.plinthHeight));
  });
  lifetime.listen(root, 'keydown', (e: Event) => {
    const ev = e as KeyboardEvent;
    if (ev.key === 'Escape') { ev.stopPropagation(); if (picked.cell !== undefined || picked.panel) repick({}); return; }
    if ((ev.target as HTMLElement).tagName === 'INPUT') return;
    const key = ev.key.toLowerCase();
    if ((ev.metaKey || ev.ctrlKey) && (key === 'z' || key === 'y')) { ev.preventDefault(); ev.stopPropagation(); action(key === 'y' || ev.shiftKey ? 'redo' : 'undo'); }
    else if ((key === 'delete' || key === 'backspace') && picked.panel) { ev.preventDefault(); const id = picked.panel; picked = {}; commit(removePanel(drawing, id)); }
  });
  function build() { if (!seen.sketch) return; const left = finish(seen.sketch); if (left.length) { say(left[0]!.message); return; } close(); }
  function open(start: SketchDrawing, buildLabel: string) {
    if (!root.isConnected) dom.$('#app').append(root);
    drawing = start; past = []; future = []; picked = {}; notice = null; more = false; label = buildLabel; hideFronts = false; framing = true; limits = undefined; ink.fresh();
    root.hidden = false; shown?.(true); catalog = { ...catalog, open: false }; renderCatalog();
    view.later(() => { view.fit(drawing, room()); render(); svg.focus({ preventScroll: true }); });
  }
  function close() { root.hidden = true; shown?.(false); gesture = null; preview = undefined; pointers.clear(); }
  return { open, close, get active() { return !root.hidden; }, get drawing() { return drawing; }, root };
}

export type { Sketch };
