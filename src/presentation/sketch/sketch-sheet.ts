import { boardNear, cellAt, layoutSketch, sketchInterior, type Sketch, type SketchPath, type SketchRect } from '../../domain/sketch/sketch';
import { addBoard, boardRange, moveBoard, removeBoard, resizeFrame, setFill, setFront, type SketchEdit } from '../../domain/sketch/sketch-edits';
import { fillRange, type SketchProblem } from '../../domain/sketch/sketch-rules';
import { readStroke, type Point } from '../../domain/sketch/sketch-stroke';
import { PANEL } from '../../domain/wardrobe/catalog.js';
import { sketchBox, sketchMarkup } from './sketch-drawing';
import { boardFieldEdit, panelEdit, panelMarkup } from './sketch-panel';
import { esc } from '../editor/editor-format.js';
import type { SketchSheetPorts } from './sketch-sheet.ports';

/** What a tap does: pick a space, or put something in it. A line always draws a board and a scribble always rubs out. */
type Tool = 'draw' | 'shelves' | 'drawers' | 'rail' | 'doors' | 'erase';
const TOOLS: [Tool, string, string][] = [['draw', 'Draw', 'Draw boards; tap to pick'], ['shelves', 'Shelves', 'Tap a space for shelves; again for more'],
  ['drawers', 'Drawers', 'Tap a space for drawers; again for more'], ['rail', 'Rail', 'Tap a space to hang a rail'],
  ['doors', 'Doors', 'Tap a space: a door, a pair, then open'], ['erase', 'Erase', 'Tap a board or a space to clear it']];
/** How far (screen pixels) a finger may land from a board and still take hold of it. */
const GRAB_PX = 12;

/**
 * The sketch sheet: a piece drawn from the front over the editor, as on paper. Draw a line and it becomes a board
 * across the space, straightened and held on whole millimetres; tap a space to fill it or close it; scribble to rub
 * out. Every change is checked against the editor's own rules as it is made, and the piece is built only when nothing
 * is left to put right. Its own undo while it is open; one undo step in the editor when it is built.
 */
export function createSketchSheet({ dom, lifetime, check, finish, toast, shown }: SketchSheetPorts) {
  const root = dom.document.createElement('div');
  root.className = 'sketch-sheet';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Sketch');
  root.innerHTML = `<header class="sk-head"><b class="sk-title">Sketch</b>`
    + `<span class="sk-frame">${(['w', 'h', 'd'] as const).map(k => `<label>${{ w: 'Width', h: 'Height', d: 'Depth' }[k]}`
      + ` <input type="number" inputmode="decimal" step="0.1" data-sketch-frame="${k}"></label>`).join('')}</span>`
    + `<span class="sk-history"><button type="button" data-sketch-act="undo">Undo</button><button type="button" data-sketch-act="redo">Redo</button></span>`
    + `<button type="button" class="sk-close" data-sketch-act="close" aria-label="Close the sketch">×</button></header>`
    + `<div class="sk-tools" role="toolbar" aria-label="Sketch tools">${TOOLS.map(([key, label, title]) =>
      `<button type="button" data-sketch-tool="${key}" title="${esc(title)}" aria-pressed="false">${label}</button>`).join('')}</div>`
    + `<div class="sk-stage"><svg class="sk-svg" role="application" tabindex="0" preserveAspectRatio="xMidYMid meet"`
    + ` aria-label="The piece seen from the front. Draw a line for a board, tap a space to fill it."></svg></div>`
    + `<div class="sk-panel"></div>`
    + `<footer class="sk-foot"><span class="sk-status" role="status"></span><button type="button" data-sketch-act="close">Cancel</button>`
    + `<button type="button" class="sk-build" data-sketch-act="build"></button></footer>`;
  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const svg = q<SVGSVGElement>('.sk-svg'), panel = q<HTMLElement>('.sk-panel'), status = q<HTMLElement>('.sk-status'), buildButton = q<HTMLButtonElement>('.sk-build');

  let sketch: Sketch | null = null, past: Sketch[] = [], future: Sketch[] = [], tool: Tool = 'draw', label = 'Build it';
  let picked: SketchPath | null = null, pickedBoard: SketchPath | null = null, problems: readonly SketchProblem[] = [];
  let stroke: Point[] = [], guide: { axis: 'v' | 'h'; at: number; rect: SketchRect } | null = null;
  let drag: { pointer: number; board: SketchPath; from: Sketch; moved: boolean } | null = null, pointer: number | null = null;

  /** Centimetres per screen pixel, and a pointer's place in the carcass's clear interior (y up). */
  const px = () => { const m = svg.getScreenCTM(); return m && m.a > 0 ? 1 / m.a : 1; };
  const toInterior = (e: { clientX: number; clientY: number }): Point => {
    const m = svg.getScreenCTM(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m ? m.inverse() : undefined);
    return { x: p.x - PANEL, y: -p.y - sketchInterior(sketch!).floor - PANEL };
  };

  function render() {
    if (!sketch || root.hidden) return;
    const box = sketchBox(sketch);
    svg.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
    problems = check(sketch).problems;
    svg.innerHTML = sketchMarkup({ sketch, problems, picked, pickedBoard, stroke, guide, px: px() });
    root.querySelectorAll<HTMLButtonElement>('[data-sketch-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sketchTool === tool)));
    q<HTMLButtonElement>('[data-sketch-act="undo"]').disabled = !past.length;
    q<HTMLButtonElement>('[data-sketch-act="redo"]').disabled = !future.length;
    for (const input of root.querySelectorAll<HTMLInputElement>('[data-sketch-frame]')) {
      if (input !== dom.document.activeElement && input.getRootNode() !== null) input.value = String(sketch[input.dataset.sketchFrame as 'w' | 'h' | 'd']);
    }
    if (!panel.contains(root.ownerDocument.activeElement) && !panel.contains((root.getRootNode() as ShadowRoot).activeElement ?? null)) {
      panel.innerHTML = panelMarkup(sketch, picked, pickedBoard, problems);
    }
    buildButton.textContent = label;
    buildButton.disabled = problems.length > 0;
    status.textContent = problems.length ? `${problems.length} to put right: ${problems[0]!.message}` : 'Ready to build.';
    status.classList.toggle('is-bad', problems.length > 0);
  }

  /** A change made: one step back in the sheet's own undo. */
  function commit(edit: SketchEdit, from = sketch) {
    if ('message' in edit) { toast(edit.message); render(); return false; }
    if (from && edit.sketch !== from) { past.push(from); if (past.length > 100) past.shift(); future = []; }
    sketch = edit.sketch;
    // What was picked may have moved in the tree: keep it only while it is still there.
    const { cells, boards } = layoutSketch(sketch);
    if (picked !== null && !cells.some(c => c.path === picked)) picked = null;
    if (pickedBoard !== null && !boards.some(b => b.path === pickedBoard)) pickedBoard = null;
    render();
    return true;
  }

  /** What a tap does with the tool in hand. */
  function tap(p: Point) {
    const s = sketch!, near = boardNear(s, p.x, p.y, GRAB_PX * px()), hit = cellAt(s, p.x, p.y);
    if (tool === 'erase') {
      if (near) { pickedBoard = null; commit(removeBoard(s, near.path)); return; }
      if (hit) commit(setFront(must(setFill(s, hit.path, 'empty')), hit.path, 'open'));
      return;
    }
    if (near && (tool === 'draw' || !hit)) { pickedBoard = near.path; picked = null; render(); return; }
    if (!hit) { picked = pickedBoard = null; render(); return; }
    picked = hit.path; pickedBoard = null;
    const h = hit.rect.y1 - hit.rect.y0, c = hit.cell;
    if (tool === 'shelves' || tool === 'drawers') {
      const range = fillRange(tool, h);
      if (!range) { toast(`This space is too low for ${tool}.`); render(); return; }
      const next = c.fill === tool && c.count !== undefined ? (c.count >= range[1] ? range[0] : c.count + 1) : undefined;
      commit(setFill(s, hit.path, tool, next));
    } else if (tool === 'rail') commit(setFill(s, hit.path, c.fill === 'rail' ? 'empty' : 'rail'));
    else if (tool === 'doors') {
      // Open, then one leaf hinged on the side tapped (when the rules let one leaf span it, overlays and all), then a
      // pair, then open again.
      const side = p.x < (hit.rect.x0 + hit.rect.x1) / 2 ? 'left' : 'right', door = setFront(s, hit.path, 'door', side);
      const single = door.ok && !check(door.sketch).problems.some(q => q.path === hit.path && q.message.includes('leaf'));
      const next = c.front === 'open' ? (single ? 'door' : 'pair') : c.front === 'door' ? 'pair' : 'open';
      commit(next === 'door' ? door : setFront(s, hit.path, next, side));
    } else render();
  }
  const must = (edit: SketchEdit) => edit.ok ? edit.sketch : sketch!;

  /** Where a line being drawn would put its board: the space it crosses and its place there, held as the edit holds it. */
  function guideFor(points: readonly Point[]) {
    const read = readStroke(points, 4 * px());
    if (!read || read.kind !== 'line') return null;
    const hit = cellAt(sketch!, read.x, read.y), range = hit && boardRange(hit.rect, read.axis);
    if (!hit || !range) return null;
    return { axis: read.axis, at: Math.round(Math.min(range[1], Math.max(range[0], read.at)) * 10) / 10, rect: hit.rect };
  }

  function strokeEnd() {
    const read = readStroke(stroke, 4 * px()), s = sketch!;
    stroke = []; guide = null;
    if (!read) { render(); return; }
    if (read.kind === 'tap') { tap(read); return; }
    if (read.kind === 'scribble') { erase(read); return; }
    if (read.kind === 'box') { toast('Draw one line at a time: each becomes a board.'); render(); return; }
    if (tool === 'shelves' && read.axis === 'h') {
      // With Shelves in hand, a flat line adds a shelf to the space rather than a fixed board.
      const hit = cellAt(s, read.x, read.y);
      if (hit) { picked = hit.path; pickedBoard = null; commit(setFill(s, hit.path, 'shelves', hit.cell.fill === 'shelves' ? (hit.cell.count ?? 0) + 1 : 1)); return; }
    }
    const edit = addBoard(s, read.x, read.y, read.axis, read.at);
    if (commit(edit) && edit.ok) { picked = null; pickedBoard = null; render(); }
  }

  /** Rubbed out: every board whose middle the scribble covers, then what the spaces under it hold. */
  function erase(area: { x0: number; x1: number; y0: number; y1: number }) {
    const from = sketch!;
    let s = from;
    for (;;) {
      const b = layoutSketch(s).boards.reverse().find(({ split, rect }) => {
        const mx = split.axis === 'v' ? split.at : (rect.x0 + rect.x1) / 2, my = split.axis === 'h' ? split.at : (rect.y0 + rect.y1) / 2;
        return mx >= area.x0 && mx <= area.x1 && my >= area.y0 && my <= area.y1;
      });
      if (!b) break;
      const edit = removeBoard(s, b.path);
      if (!edit.ok) break;
      s = edit.sketch;
    }
    const hit = cellAt(s, (area.x0 + area.x1) / 2, (area.y0 + area.y1) / 2);
    if (s === from && hit) s = must2(setFront(must2(setFill(s, hit.path, 'empty'), s), hit.path, 'open'), s);
    picked = pickedBoard = null;
    commit({ ok: true, sketch: s }, from);
  }
  const must2 = (edit: SketchEdit, fallback: Sketch) => edit.ok ? edit.sketch : fallback;

  lifetime.listen(svg, 'pointerdown', (e: Event) => {
    const event = e as PointerEvent;
    if (!sketch || pointer !== null || event.button > 0) return;
    pointer = event.pointerId;
    svg.setPointerCapture?.(event.pointerId);
    const p = toInterior(event), near = tool !== 'erase' ? boardNear(sketch, p.x, p.y, GRAB_PX * px()) : undefined;
    if (near) drag = { pointer: event.pointerId, board: near.path, from: sketch, moved: false };
    else stroke = [p];
    event.preventDefault();
  });
  lifetime.listen(svg, 'pointermove', (e: Event) => {
    const event = e as PointerEvent;
    if (event.pointerId !== pointer || !sketch) return;
    const p = toInterior(event);
    if (drag) {
      const placed = layoutSketch(drag.from).boards.find(b => b.path === drag!.board)!, at = placed.split.axis === 'v' ? p.x : p.y;
      if (!drag.moved && Math.abs(at - placed.split.at) < 3 * px()) return;
      drag.moved = true;
      const edit = moveBoard(drag.from, drag.board, at);
      if (edit.ok) { sketch = edit.sketch; pickedBoard = drag.board; picked = null; render(); }
      return;
    }
    stroke.push(p);
    guide = guideFor(stroke);
    render();
  });
  const end = (cancel: boolean) => (e: Event) => {
    const event = e as PointerEvent;
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (drag) {
      const d = drag;
      drag = null;
      if (cancel) { sketch = d.from; render(); return; }
      if (d.moved) commit({ ok: true, sketch: sketch! }, d.from);
      else tap(toInterior(event));
      return;
    }
    if (cancel) { stroke = []; guide = null; render(); return; }
    strokeEnd();
  };
  lifetime.listen(svg, 'pointerup', end(false));
  lifetime.listen(svg, 'pointercancel', end(true));

  lifetime.listen(root, 'click', (e: Event) => {
    const target = e.target as HTMLElement;
    if (!sketch) return;
    const toolButton = target.closest<HTMLElement>('[data-sketch-tool]');
    if (toolButton) { tool = toolButton.dataset.sketchTool as Tool; render(); return; }
    const act = target.closest<HTMLElement>('[data-sketch-act]')?.dataset.sketchAct;
    if (act === 'close') { close(); return; }
    if (act === 'undo' && past.length) { future.push(sketch); sketch = past.pop()!; picked = pickedBoard = null; render(); return; }
    if (act === 'redo' && future.length) { past.push(sketch); sketch = future.pop()!; picked = pickedBoard = null; render(); return; }
    if (act === 'build') { build(); return; }
    if (panel.contains(target)) {
      const edit = panelEdit(sketch, picked, pickedBoard, target);
      if (edit) { if (act === 'remove-board') pickedBoard = null; commit(edit); panel.innerHTML = panelMarkup(sketch, picked, pickedBoard, problems); }
    }
  });
  lifetime.listen(root, 'change', (e: Event) => {
    const input = e.target as HTMLInputElement;
    if (!sketch) return;
    if (input.dataset.sketchFrame) commit(resizeFrame(sketch, { [input.dataset.sketchFrame]: Number(input.value) }));
    else if (input.dataset.sketchField === 'board' && pickedBoard !== null) {
      commit(boardFieldEdit(sketch, pickedBoard, Number(input.value)));
      panel.innerHTML = panelMarkup(sketch, picked, pickedBoard, problems);
    }
  });
  lifetime.listen(root, 'keydown', (e: Event) => {
    const event = e as KeyboardEvent, typing = (event.target as HTMLElement).tagName === 'INPUT';
    if (event.key === 'Escape') { event.stopPropagation(); if (picked !== null || pickedBoard !== null) { picked = pickedBoard = null; render(); } else close(); return; }
    if (typing) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault(); event.stopPropagation();
      q<HTMLButtonElement>(`[data-sketch-act="${event.shiftKey ? 'redo' : 'undo'}"]`).click();
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && sketch) {
      event.preventDefault();
      if (pickedBoard !== null) { const b = pickedBoard; pickedBoard = null; commit(removeBoard(sketch, b)); }
      else if (picked !== null) commit(setFront(must(setFill(sketch, picked, 'empty')), picked, 'open'));
    }
  });

  function build() {
    if (!sketch) return;
    const left = finish(sketch);
    if (left.length) { problems = left; toast(left[0]!.message); render(); return; }
    close();
  }
  function open(start: Sketch, buildLabel: string) {
    if (!root.isConnected) dom.$('#app').append(root);
    sketch = start; past = []; future = []; picked = pickedBoard = null; tool = 'draw'; label = buildLabel;
    root.hidden = false;
    shown?.(true);
    // Drawn once the sheet has its size on screen, so lines and text keep theirs.
    lifetime.frame(() => { render(); svg.focus({ preventScroll: true }); });
    render();
  }
  function close() {
    root.hidden = true;
    shown?.(false);
    sketch = null; stroke = []; guide = null; drag = null; pointer = null;
    shown?.(false);
  }
  return { open, close, get active() { return !root.hidden; }, get sketch() { return sketch; }, root };
}
