import { SKETCH_BOARD, layoutSketch, type Sketch, type SketchFill, type SketchFront, type SketchPath } from '../../domain/sketch/sketch';
import { fillRange, type SketchProblem } from '../../domain/sketch/sketch-rules';
import { boardRange, moveRange, removeBoard, setFill, setFront, spreadEvenly, moveBoard, type SketchEdit } from '../../domain/sketch/sketch-edits';
import { esc, measureNumber, unitSuffix } from '../editor/editor-format.js';

/**
 * The panel under the drawing for what is picked: a space (what it holds, how many, how it closes) or a board (where it
 * stands, spread evenly, take it out). Every gesture on the drawing has a button here too, for keyboards and screen
 * readers. Markup and the edit each button makes; the sheet owns the DOM.
 */
const FILLS: [SketchFill, string][] = [['empty', 'Empty'], ['shelves', 'Shelves'], ['drawers', 'Drawers'], ['rail', 'Rail']];
const FRONTS: [SketchFront, string][] = [['open', 'Open'], ['door', 'Door'], ['pair', 'Pair']];
const cm = (v: number) => measureNumber(Math.round(v * 10) / 10) + unitSuffix();

export function panelMarkup(s: Sketch, picked: SketchPath | null, board: SketchPath | null, problems: readonly SketchProblem[]): string {
  const { cells, boards } = layoutSketch(s);
  const b = board !== null ? boards.find(x => x.path === board) : undefined;
  if (b) {
    const t = SKETCH_BOARD / 2, start = b.split.axis === 'v' ? b.rect.x0 : b.rect.y0, range = moveRange(s, b.path);
    const word = b.split.axis === 'v' ? 'Upright' : 'Board across', side = b.split.axis === 'v' ? 'from the left' : 'from the bottom';
    return `<div class="sk-panel-row"><b>${word}</b><label>Clear ${side} <input type="number" step="0.1" data-sketch-field="board" value="${Math.round((b.split.at - t - start) * 10) / 10}"`
      + `${range ? ` min="${Math.round((range[0] - t - start) * 10) / 10}" max="${Math.round((range[1] - t - start) * 10) / 10}"` : ' disabled'}></label></div>`
      + `<div class="sk-panel-row"><button type="button" data-sketch-act="spread">Spread evenly</button><button type="button" data-sketch-act="remove-board" class="sk-danger">Take out</button></div>`;
  }
  const c = picked !== null ? cells.find(x => x.path === picked) : undefined;
  if (!c) return `<p class="sk-panel-hint">Tap a space to choose what it holds and how it closes. Draw a line to add a board; scribble to rub out.</p>`;
  const w = c.rect.x1 - c.rect.x0, h = c.rect.y1 - c.rect.y0, range = fillRange(c.cell.fill, h);
  const pressed = (on: boolean) => ` aria-pressed="${on}"`;
  const mine = problems.filter(p => p.path === c.path).map(p => `<p class="sk-panel-problem" role="alert">${esc(p.message)}</p>`).join('');
  const counts = range && c.cell.count !== undefined
    ? `<span class="sk-stepper" role="group" aria-label="How many"><button type="button" data-sketch-act="count-" aria-label="Fewer"${c.cell.count <= range[0] ? ' disabled' : ''}>−</button>`
      + `<output>${c.cell.count}</output><button type="button" data-sketch-act="count+" aria-label="More"${c.cell.count >= range[1] ? ' disabled' : ''}>+</button></span>` : '';
  const hinge = c.cell.front === 'door'
    ? `<span class="sk-seg" role="group" aria-label="Hinged on">${(['left', 'right'] as const).map(side =>
      `<button type="button" data-sketch-hinge="${side}"${pressed((c.cell.hinge ?? 'left') === side)}>Hinge ${side}</button>`).join('')}</span>` : '';
  return `<div class="sk-panel-row"><b>Space ${cm(w)} × ${cm(h)}</b></div>`
    + `<div class="sk-panel-row"><span class="sk-seg" role="group" aria-label="Holds">${FILLS.map(([key, label]) =>
      `<button type="button" data-sketch-fill="${key}"${pressed(c.cell.fill === key)}>${label}</button>`).join('')}</span>${counts}</div>`
    + `<div class="sk-panel-row"><span class="sk-seg" role="group" aria-label="Closes with">${FRONTS.map(([key, label]) =>
      `<button type="button" data-sketch-front="${key}"${pressed(c.cell.front === key)}>${label}</button>`).join('')}</span>${hinge}</div>` + mine;
}

/** The edit a button in the panel makes, or null for one it does not own. */
export function panelEdit(s: Sketch, picked: SketchPath | null, board: SketchPath | null, target: HTMLElement): SketchEdit | null {
  const act = target.closest<HTMLElement>('[data-sketch-act]')?.dataset.sketchAct;
  if (board !== null && act === 'spread') return spreadEvenly(s, board);
  if (board !== null && act === 'remove-board') return removeBoard(s, board);
  if (picked === null) return null;
  const cell = layoutSketch(s).cells.find(c => c.path === picked);
  if (!cell) return null;
  const fill = target.closest<HTMLElement>('[data-sketch-fill]')?.dataset.sketchFill as SketchFill | undefined;
  if (fill) return setFill(s, picked, fill);
  const front = target.closest<HTMLElement>('[data-sketch-front]')?.dataset.sketchFront as SketchFront | undefined;
  if (front) return setFront(s, picked, front, cell.cell.hinge);
  const hinge = target.closest<HTMLElement>('[data-sketch-hinge]')?.dataset.sketchHinge as 'left' | 'right' | undefined;
  if (hinge) return setFront(s, picked, 'door', hinge);
  if ((act === 'count+' || act === 'count-') && cell.cell.count !== undefined) return setFill(s, picked, cell.cell.fill, cell.cell.count + (act === 'count+' ? 1 : -1));
  return null;
}

/** A board's position typed in the panel: the clear size before it, so the board's face lands where the tape says. */
export function boardFieldEdit(s: Sketch, board: SketchPath, clear: number): SketchEdit {
  const b = layoutSketch(s).boards.find(x => x.path === board);
  if (!b || !Number.isFinite(clear)) return { ok: false, message: 'Type a size in centimetres.' };
  const start = b.split.axis === 'v' ? b.rect.x0 : b.rect.y0, at = start + clear + SKETCH_BOARD / 2;
  const range = boardRange(b.rect, b.split.axis);
  if (!range) return { ok: false, message: 'That board cannot move.' };
  return moveBoard(s, board, at);
}
