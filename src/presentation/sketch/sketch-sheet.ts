import type { Sketch, SketchCell, SketchRect } from '../../domain/sketch/sketch';
import { addPanel, emptyDrawing, markSpace, movePanel, panelNear, readDrag, removePanel, type SketchDrawing } from '../../domain/sketch/sketch-panels';
import { drawingFromSketch, recognize, type Recognition } from '../../domain/sketch/sketch-recognize';
import { resizeFrame } from '../../domain/sketch/sketch-edits';
import { defaultCount, fillRange, type SketchProblem } from '../../domain/sketch/sketch-rules';
import { sketchTemplate, type SketchCatalogGroup } from '../../domain/sketch/sketch-catalog';
import { FRONT_STYLES } from '../../domain/wardrobe/front-styles';
import { snapToleranceCm } from '../../domain/geometry/alignment';
import { sketchCanvasMarkup, type SketchScene } from './sketch-canvas';
import { frontMenuChange, frontMenuChoice, frontMenuMarkup, type FrontChoice } from './sketch-front-menu';
import { catalogMarkup } from './sketch-catalog-bar';
import { createSketchView } from './sketch-view';
import { SHEET_MARKUP } from './sketch-sheet-markup';
import type { SketchSheetPorts } from './sketch-sheet.ports';

type Tool = 'draw' | 'select';
type Gesture =
  | { kind: 'draw'; start: { x: number; y: number }; touch: boolean }
  | { kind: 'move'; id: string; from: SketchDrawing; offset: number; moved: boolean; touch: boolean }
  | { kind: 'pan'; client: { x: number; y: number }; moved: boolean }
  | { kind: 'pinch' };

/**
 * The sketch sheet: a piece drawn from the front as on paper, above the floor line. A line up or down is an upright, a
 * line across a shelf, each snapped to the boards it meets and measured as it is drawn; a drag corner to corner over a
 * space (or a tap) opens its panel: how it closes, drawer fronts, what stands inside. Move shifts a board and the boards
 * resting on it; Start from drops a ready piece to redraw. The drawing is read as a piece as it is made
 * (sketch-recognize.ts) and checked by the editor's own rules; Build in 3D builds it in one undo step.
 */
export function createSketchSheet({ dom, lifetime, check, finish, toast, shown }: SketchSheetPorts) {
  const root = dom.document.createElement('div');
  root.className = 'sketch-sheet';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Sketch');
  root.innerHTML = SHEET_MARKUP;
  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const svg = q<SVGSVGElement>('.sk-svg'), stage = q<HTMLElement>('.sk-stage'), menuEl = q<HTMLElement>('.sk-menu'), shelf = q<HTMLElement>('.sk-catalog');
  const view = createSketchView(svg, fn => lifetime.frame(fn));

  let drawing: SketchDrawing = emptyDrawing(), past: SketchDrawing[] = [], future: SketchDrawing[] = [], tool: Tool = 'draw', label = 'Build in 3D';
  let seen: Recognition = recognize(drawing), problems: readonly SketchProblem[] = [], picked: { panel?: string; cell?: string } = {};
  let menu: string | null = null, menuMarkup = '', preview: SketchScene['preview'], hideFronts = false, catalog: { group: SketchCatalogGroup; open: boolean } = { group: 'wardrobes', open: false };
  let gesture: Gesture | null = null, checked: SketchDrawing | null = null;
  const pointers = new Map<number, { x: number; y: number }>();

  const tolerance = (touch = false) => snapToleranceCm(1 / view.px(), touch);

  function render() {
    if (root.hidden) return;
    // Read and checked once per drawing: a board being drawn only previews, so the rules run when the drawing changes.
    if (checked !== drawing) {
      seen = recognize(drawing);
      problems = seen.sketch ? check(seen.sketch).problems : [];
      checked = drawing;
    }
    const badCells = new Set(problems.map(p => p.path).filter(p => p !== 'frame'));
    view.apply();
    svg.innerHTML = sketchCanvasMarkup({ drawing, seen, px: view.px(), view: view.visible(), picked, preview, badCells, hideFronts });
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
    q<HTMLButtonElement>('[data-act="undo"]').disabled = !past.length;
    q<HTMLButtonElement>('[data-act="redo"]').disabled = !future.length;
    q<HTMLButtonElement>('[data-act="delete"]').disabled = !picked.panel;
    q<HTMLButtonElement>('[data-act="fronts"]').setAttribute('aria-pressed', String(hideFronts));
    stage.dataset.mode = tool;
    const size = q<HTMLElement>('.sk-size');
    size.hidden = !seen.sketch;
    field('w', seen.sketch?.w); field('h', seen.sketch?.h); field('d', drawing.d);
    const first = seen.problems[0]?.message ?? problems[0]?.message;
    const status = q<HTMLElement>('.sk-status');
    status.textContent = first ?? (seen.sketch ? 'Ready to build.' : 'Draw the sides, then the top.');
    status.classList.toggle('is-bad', !!first && !!seen.sketch);
    const build = q<HTMLButtonElement>('[data-act="build"]');
    build.lastChild!.textContent = label;
    build.disabled = !seen.sketch || !!first;
    q<HTMLElement>('.sk-empty').hidden = drawing.panels.length > 0;
    renderMenu();
  }
  function field(key: 'w' | 'h' | 'd', value: number | undefined) {
    const input = q<HTMLInputElement>(`[data-frame="${key}"]`);
    if (value !== undefined && input !== (root.getRootNode() as Document | ShadowRoot).activeElement) input.value = String(value);
  }
  function renderCatalog() {
    shelf.hidden = !catalog.open;
    q<HTMLElement>('.sk-start').setAttribute('aria-expanded', String(catalog.open));
    if (catalog.open) shelf.innerHTML = catalogMarkup(catalog.group);
  }
  function renderMenu() {
    const c = menu === null ? undefined : seen.cells.find(x => x.path === menu);
    menuEl.hidden = !c;
    if (!c) return;
    // Rewritten only when it changes, so a button pressed is still there when its click lands.
    const markup = frontMenuMarkup(c.cell, c.rect, drawing.fronts ?? {}, doorFits(c.rect));
    if (markup !== menuMarkup) { menuEl.innerHTML = markup; menuMarkup = markup; }
  }

  /** Room round a framed piece: for its sizes below and to the left, and clear of a side panel that is open. */
  function room() {
    const box = stage.getBoundingClientRect(), panel = [menuEl, shelf].find(p => !p.hidden)?.getBoundingClientRect();
    const beside = panel && panel.height > box.height * .6 ? panel.width + 12 : 0, below = panel && !beside ? panel.height : 0;
    return { top: 24, bottom: below ? below + 12 : 64, right: beside };
  }
  /** Whether one leaf, or a pair, can close a space: tried on the drawing and asked of the rules, overlays and all. */
  function doorFits(rect: SketchRect) {
    const tooWide = (front: 'door' | 'pair') => {
      const tried = recognize(markSpace(drawing, rect, { front })), cell = tried.cells.find(x => x.rect.x0 === rect.x0 && x.rect.y0 === rect.y0);
      return !tried.sketch || !cell || check(tried.sketch).problems.some(p => p.path === cell.path && /leaf/.test(p.message));
    };
    return { single: !tooWide('door'), pair: !tooWide('pair') };
  }
  /** A change made: one step back in the sheet's own undo. */
  function commit(next: SketchDrawing) {
    if (next === drawing) return;
    past.push(drawing);
    if (past.length > 200) past.shift();
    future = [];
    drawing = next;
    if (picked.panel && !drawing.panels.some(p => p.id === picked.panel)) picked = {};
    render();
  }
  function setCell(path: string, patch: Partial<SketchCell>) {
    const c = seen.cells.find(x => x.path === path);
    if (!c) return;
    const h = c.rect.y1 - c.rect.y0, next = { ...c.cell, ...patch }, range = fillRange(next.fill, h);
    if ((next.fill === 'shelves' || next.fill === 'drawers') && range) next.count = Math.min(range[1], Math.max(range[0], next.count ?? defaultCount(next.fill, h) ?? range[0]));
    commit(markSpace(drawing, c.rect, { ...patch, ...(next.count !== undefined ? { count: next.count } : {}) }));
  }
  const cellAt = (x: number, y: number) => seen.cells.find(c => x > c.rect.x0 && x < c.rect.x1 && y > c.rect.y0 && y < c.rect.y1);
  function openMenu(path: string) {
    menu = path; picked = { cell: path }; catalog = { ...catalog, open: false };
    renderCatalog(); render();
    // The panel docks over the drawing's right side: the piece moves clear of it when it would be hidden.
    const box = seen.box, panel = menuEl.getBoundingClientRect(), stageBox = stage.getBoundingClientRect();
    if (box && view.toScreen(box.x1, 0).x > panel.left - stageBox.left - 8) { view.fit(drawing, room()); render(); }
  }

  // Drawing, moving, panning and zooming.
  lifetime.listen(svg, 'pointerdown', (e: Event) => {
    const ev = e as PointerEvent, p = view.toWorld(ev.clientX, ev.clientY), touch = ev.pointerType === 'touch';
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    svg.setPointerCapture?.(ev.pointerId);
    ev.preventDefault();
    if (pointers.size === 2) { if (gesture?.kind === 'move') drawing = gesture.from; gesture = { kind: 'pinch' }; preview = undefined; view.pinchStart([...pointers.values()]); render(); return; }
    if (pointers.size > 2) return;
    if (ev.button === 1 || (tool === 'select' && !panelNear(drawing, p.x, p.y, tolerance(touch)) && !cellAt(p.x, p.y))) { gesture = { kind: 'pan', client: { x: ev.clientX, y: ev.clientY }, moved: false }; return; }
    const near = tool === 'select' ? panelNear(drawing, p.x, p.y, tolerance(touch)) : undefined;
    if (near) { picked = { panel: near.id }; menu = null; gesture = { kind: 'move', id: near.id, from: drawing, offset: (near.axis === 'v' ? p.x : p.y) - near.at, moved: false, touch }; render(); return; }
    gesture = { kind: 'draw', start: p, touch };
  });
  lifetime.listen(svg, 'pointermove', (e: Event) => {
    const ev = e as PointerEvent;
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const p = view.toWorld(ev.clientX, ev.clientY), g = gesture;
    if (!g) return;
    if (g.kind === 'pinch') { view.pinchMove([...pointers.values()]); render(); return; }
    if (g.kind === 'pan') { view.panBy(ev.clientX - g.client.x, ev.clientY - g.client.y); g.client = { x: ev.clientX, y: ev.clientY }; g.moved = true; render(); return; }
    if (g.kind === 'move') {
      const panel = g.from.panels.find(x => x.id === g.id)!, raw = (panel.axis === 'v' ? p.x : p.y) - g.offset;
      if (!g.moved && Math.abs(raw - panel.at) < tolerance(g.touch) / 2) return;
      g.moved = true;
      const moved = movePanel(g.from, g.id, raw, tolerance(g.touch));
      drawing = moved.drawing;
      preview = { guides: moved.guide ? [moved.guide] : [] };
      render();
      return;
    }
    const drag = readDrag(drawing, g.start, p, tolerance(g.touch));
    if (drag.kind === 'panel') preview = { panel: drag.panel, guides: drag.guides, bad: !!drag.problem };
    else if (drag.kind === 'area') {
      const c = cellAt((drag.rect.x0 + drag.rect.x1) / 2, (drag.rect.y0 + drag.rect.y1) / 2);
      preview = { area: c ? c.rect : drag.rect };
    } else preview = undefined;
    render();
  });
  const end = (cancel: boolean) => (e: Event) => {
    const ev = e as PointerEvent;
    if (!pointers.delete(ev.pointerId)) return;
    const g = gesture;
    if (pointers.size > 0) return;
    gesture = null; preview = undefined;
    if (!g || g.kind === 'pinch' || cancel) { if (g?.kind === 'move') drawing = g.from; render(); return; }
    const p = view.toWorld(ev.clientX, ev.clientY);
    if (g.kind === 'pan') { if (!g.moved) { picked = {}; menu = null; } render(); return; }
    if (g.kind === 'move') {
      if (g.moved) { const moved = drawing; drawing = g.from; commit(moved); } else render();
      return;
    }
    const drag = readDrag(drawing, g.start, p, tolerance(g.touch));
    if (drag.kind === 'panel') {
      const added = addPanel(drawing, drag);
      if ('message' in added) { toast(added.message); render(); return; }
      // Drawing begun by hand: the pieces to start from make way.
      if (catalog.open) { catalog = { ...catalog, open: false }; renderCatalog(); }
      commit(added.drawing);
    } else {
      const at = drag.kind === 'tap' ? drag : { x: (drag.rect.x0 + drag.rect.x1) / 2, y: (drag.rect.y0 + drag.rect.y1) / 2 }, c = cellAt(at.x, at.y);
      if (c) openMenu(c.path);
      else { if (drag.kind === 'area') toast(seen.sketch ? 'Mark an area inside the piece for a door or drawers.' : 'Draw the piece first: two sides and a top.'); menu = null; picked = {}; render(); }
    }
  };
  lifetime.listen(svg, 'pointerup', end(false));
  lifetime.listen(svg, 'pointercancel', end(true));
  lifetime.listen(svg, 'wheel', (e: Event) => {
    const ev = e as WheelEvent;
    ev.preventDefault();
    view.zoomAt(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * .0015));
    render();
  }, { passive: false });

  // The drawing area changes size (the sheet opening, a phone turning, a panel docking): redrawn so what is shown and
  // where a pointer lands stay the same place.
  const ResizeWatch = root.ownerDocument.defaultView?.ResizeObserver;
  if (ResizeWatch) lifetime.observe(new ResizeWatch(() => render()), stage);
  lifetime.listen(root, 'click', (e: Event) => click(e.target as HTMLElement));
  function click(target: HTMLElement) {
    const toolButton = target.closest<HTMLElement>('button[data-tool]');
    if (toolButton) { tool = toolButton.dataset.tool as Tool; render(); return; }
    const act = target.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act) return action(act);
    if (menuEl.contains(target) && menu !== null) { const c = seen.cells.find(x => x.path === menu); if (c) choose(frontMenuChoice(target, c.cell)); return; }
    const group = target.closest<HTMLElement>('[data-catalog-group]')?.dataset.catalogGroup as SketchCatalogGroup | undefined;
    if (group) { catalog = { group, open: true }; renderCatalog(); return; }
    if (target.closest('[data-catalog-toggle]')) { catalog = { ...catalog, open: !catalog.open }; if (catalog.open) { menu = null; picked = {}; } renderCatalog(); render(); return; }
    const template = sketchTemplate(target.closest<HTMLElement>('[data-sketch-template]')?.dataset.sketchTemplate ?? '');
    if (template) { menu = null; picked = {}; catalog = { ...catalog, open: false }; renderCatalog(); commit(drawingFromSketch(template.sketch)); view.fit(drawing, room()); render(); }
  }
  /** A choice made in the space's panel: for the space, or for every front of the piece. */
  function choose(choice: FrontChoice | null) {
    if (!choice || menu === null) return;
    if (choice.kind === 'close') { menu = null; picked = {}; render(); return; }
    if (choice.kind === 'cell') {
      setCell(menu, choice.cell);
      // On a phone the panel is a sheet over the drawing: once the space is closed (or given drawers) it makes way.
      if (stage.getBoundingClientRect().width <= 640 && choice.cell.front !== undefined) { menu = null; picked = {}; render(); view.fit(drawing, room()); render(); }
      return;
    }
    const style = FRONT_STYLES.find(s => s.key === (choice.style ?? drawing.fronts?.style)) ?? FRONT_STYLES[0];
    const overlay = choice.overlay ?? drawing.fronts?.overlay;
    commit({ ...drawing, fronts: { style: style.key, overlay: overlay && (style.overlays as readonly string[]).includes(overlay) ? overlay : style.overlays[0] } });
  }
  function action(act: string) {
    if (act === 'close') return close();
    if (act === 'undo' && past.length) { future.push(drawing); drawing = past.pop()!; picked = {}; menu = null; }
    else if (act === 'redo' && future.length) { past.push(drawing); drawing = future.pop()!; picked = {}; menu = null; }
    else if (act === 'delete' && picked.panel) { const id = picked.panel; picked = {}; commit(removePanel(drawing, id)); return; }
    else if (act === 'fronts') hideFronts = !hideFronts;
    else if (act === 'fit') view.fit(drawing, room());
    else if (act === 'clear' && drawing.panels.length) { picked = {}; menu = null; commit(emptyDrawing(drawing.d)); return; }
    else if (act === 'build') return build();
    render();
  }
  lifetime.listen(root, 'change', (e: Event) => {
    if (menuEl.contains(e.target as Node) && (e.target as HTMLElement).tagName === 'SELECT') { choose(frontMenuChange(e.target as HTMLSelectElement)); return; }
    const input = e.target as HTMLInputElement, key = input.dataset.frame as 'w' | 'h' | 'd' | undefined, value = Number(input.value);
    if (!key || !Number.isFinite(value)) return;
    if (key === 'd') { commit({ ...drawing, d: value }); return; }
    if (!seen.sketch || !seen.box) return;
    const resized = resizeFrame(seen.sketch, { [key]: value });
    if ('message' in resized) { toast(resized.message); render(); return; }
    commit(drawingFromSketch(resized.sketch, { x: seen.box.x0 }));
  });
  lifetime.listen(root, 'keydown', (e: Event) => {
    const ev = e as KeyboardEvent, typing = (ev.target as HTMLElement).tagName === 'INPUT';
    if (ev.key === 'Escape') { ev.stopPropagation(); if (menu !== null || picked.panel || picked.cell) { menu = null; picked = {}; render(); } return; }
    if (typing) return;
    const key = ev.key.toLowerCase();
    if ((ev.metaKey || ev.ctrlKey) && (key === 'z' || key === 'y')) { ev.preventDefault(); ev.stopPropagation(); action(key === 'y' || ev.shiftKey ? 'redo' : 'undo'); }
    else if (key === 'delete' || key === 'backspace') { ev.preventDefault(); action('delete'); }
    else if (key === 'v' || key === 'd') { tool = key === 'v' ? 'select' : 'draw'; render(); }
  });

  function build() {
    if (!seen.sketch) return;
    const left = finish(seen.sketch);
    if (left.length) { toast(left[0]!.message); render(); return; }
    close();
  }
  function open(start: SketchDrawing, buildLabel: string) {
    if (!root.isConnected) dom.$('#app').append(root);
    drawing = start; past = []; future = []; picked = {}; menu = null; tool = 'draw'; label = buildLabel; hideFronts = false;
    root.hidden = false;
    shown?.(true);
    // A blank sheet offers the pieces to start from beside it; a piece being redrawn opens on its drawing alone.
    catalog = { ...catalog, open: !start.panels.length && root.getBoundingClientRect().width > 640 };
    renderCatalog();
    // Framed once the sheet has its size on screen.
    view.later(() => { view.fit(drawing, room()); render(); svg.focus({ preventScroll: true }); });
  }
  function close() {
    root.hidden = true;
    shown?.(false);
    gesture = null; preview = undefined; pointers.clear();
  }
  return { open, close, get active() { return !root.hidden; }, get drawing() { return drawing; }, root };
}

export type { Sketch };
