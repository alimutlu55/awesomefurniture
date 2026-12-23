import { readInk, type InkMeaning, type InkOptions } from '../../domain/sketch/ink/ink-read';
import type { InkFrameLimits } from '../../domain/sketch/ink/ink-frame';
import { narrowSizes } from '../../../furniture/domain/size-limit-values';
import { newSketch, type Sketch } from '../../../design/domain/sketch/sketch';
import type { SketchDrawing } from '../../domain/sketch/sketch-panels';
import { recognize } from '../../domain/sketch/sketch-recognize';
import { SKETCH_FRAME, type SketchProblem } from '../../../furniture/domain/sketch/sketch-rules';
import type { SketchCheck } from '../../application/commands/sketch-commands';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

/** The outer sizes a piece drawn in Sketch may have, from the studio's size kinds. */
export function createInkLimits({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createInkLimits');

  /** The outer sizes a piece drawn here may have (the piece's own limits): a frame drawn outside them is made the nearest. */
  function frameLimits(check: (sketch: Sketch) => SketchCheck, depth: number): InkFrameLimits {
    const { w, h } = narrowSizes(studioCtx, check(newSketch(100, 200, depth)).design, SKETCH_FRAME);
    return { w, h };
  }
  return { frameLimits };
}

/** A stroke read for the sheet. A board the piece cannot take (one bay too many) is not put in: the reason is what the
 * stroke says, and nothing is left on the drawing to put right. `known`: the problems the drawing has already. */
export function readStroke(path: readonly { x: number; y: number }[], drawing: SketchDrawing, options: InkOptions, check: (sketch: Sketch) => SketchCheck, seenProblems: readonly SketchProblem[]): InkMeaning {
  const refusal = (meant: InkMeaning) => {
    const made = meant.kind === 'drawing' ? recognize(meant.drawing).sketch : null;
    return made ? check(made).problems.find(p => p.path === 'frame' && !seenProblems.some(q => q.message === p.message)) : undefined;
  };
  const meant = readInk(path, drawing, options), refused = refusal(meant);
  if (!refused) return meant;
  // A corner drawn a little more curved than can be built here (a door's hinges need their edge straight): the most that can.
  const drawn = meant.kind === 'drawing' && meant.made.corners.length ? meant.drawing.corners?.r : undefined;
  for (let most = Math.ceil(drawn ?? 0) - 1; most >= Math.max(1, (drawn ?? 0) * LEAST_OF_DRAWN); most--) {
    const less = readInk(path, drawing, { ...options, corners: next => { const offer = options.corners?.(next); return offer ? { ...offer, size: r => offer.size(Math.min(r, most)) } : null; } });
    if (less.kind === 'drawing' && less.made.corners.length && !refusal(less)) return less;
  }
  return { kind: 'none', said: refused.message };
}
/** A corner is made smaller than drawn down to this share of it: smaller still it would not be what was drawn. */
const LEAST_OF_DRAWN = .5;

/**
 * The pen on the sketch: a stroke is drawn as ink exactly as the hand makes it, nothing
 * snapped while it is drawn. When the pen lifts the sheet reads it (`readInk`), the ink fades while what it became settles
 * in where it was drawn, and a note beside it says what that is, with Undo. Screen pixels over the drawing: the ink keeps
 * its place whatever the drawing below is redrawn as.
 */
export interface SketchInkPorts {
  /** The drawing area the ink lies over. */
  stage: HTMLElement;
  lifetime: { timeout(fn: () => void, ms: number): unknown };
}

const SVG = 'http://www.w3.org/2000/svg';
const n = (v: number) => Math.round(v * 10) / 10;

export function createSketchInk({ stage, lifetime }: SketchInkPorts) {
  const doc = stage.ownerDocument;
  const layer = doc.createElementNS(SVG, 'svg');
  layer.setAttribute('class', 'sk-ink');
  layer.setAttribute('aria-hidden', 'true');
  const said = doc.createElement('div');
  said.className = 'sk-said';
  said.setAttribute('role', 'status');
  said.hidden = true;
  stage.append(layer, said);
  let path: SVGPathElement | null = null, points: { x: number; y: number }[] = [], shown = 0;

  const local = (clientX: number, clientY: number) => { const box = stage.getBoundingClientRect(); return { x: clientX - box.left, y: clientY - box.top }; };
  const d = () => points.map((p, i) => `${i ? 'L' : 'M'}${n(p.x)} ${n(p.y)}`).join('');

  return {
    /** The pen down at a screen point. */
    start(clientX: number, clientY: number) {
      // The blank sheet's hint is where people draw: it goes when the pen first touches the sheet.
      stage.classList.add('is-drawn');
      path = doc.createElementNS(SVG, 'path');
      path.setAttribute('class', 'sk-ink-line');
      layer.append(path);
      points = [local(clientX, clientY)];
      path.setAttribute('d', d());
    },
    /** The pen moved. */
    add(clientX: number, clientY: number) {
      if (!path) return;
      points.push(local(clientX, clientY));
      path.setAttribute('d', d());
    },
    /** The pen lifted: the ink fades (`kept`: what it made is on the drawing; otherwise it fades faster, nothing made). */
    end(kept: boolean) {
      const line = path;
      path = null;
      if (!line) return;
      line.classList.add(kept ? 'is-settling' : 'is-dropped');
      lifetime.timeout(() => line.remove(), 420);
    },
    /** The pen lifted for a tap, or the stroke cancelled: the ink goes at once. */
    drop() { path?.remove(); path = null; },
    get drawing() { return !!path; },
    /** Where the last stroke ended, on the stage. */
    get last() { return points.at(-1) ?? null; },
    /** What the stroke became, beside where it ended; Undo where it changed the drawing. Gone after a moment. */
    say(text: string, undo: boolean, bad = false) {
      if (!text) { said.hidden = true; shown++; return; }
      const at = points.at(-1), box = stage.getBoundingClientRect();
      said.innerHTML = '';
      const b = doc.createElement('b');
      b.textContent = text;
      said.append(b);
      if (undo) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.dataset.act = 'undo';
        button.textContent = 'Undo';
        said.append(button);
      }
      said.classList.toggle('is-bad', bad);
      said.hidden = false;
      if (at) {
        said.style.left = Math.max(8, Math.min(box.width - 220, at.x + 14)) + 'px';
        said.style.top = Math.max(8, Math.min(box.height - 48, at.y + 14)) + 'px';
      }
      const mine = ++shown;
      lifetime.timeout(() => { if (shown === mine) said.hidden = true; }, undo ? 3200 : 2400);
    },
    hush() { shown++; said.hidden = true; },
    /** A sheet opened anew: nothing drawn on it yet. */
    fresh() { stage.classList.remove('is-drawn'); },
    /** Boards and corners just made, in the drawing as redrawn: they settle in. */
    settle(svg: SVGSVGElement, panels: readonly string[], corners: boolean) {
      for (const id of panels) svg.querySelector(`[data-panel="${id}"]`)?.classList.add('is-new');
      if (corners) svg.querySelectorAll('.is-corner').forEach(el => el.classList.add('is-new'));
    },
  };
}
