import { lengthUnit, type LengthUnit } from '../../domain/geometry/length-units';
import type { SketchRect } from '../../domain/sketch/sketch';
import { esc } from '../editor/editor-format.js';
import { currentLengthUnit } from '../editor/length-unit-state';

/**
 * Architectural X (bottom) and Y (left) edge rulers for the Sketch stage.
 * Both rulers start cleanly at 0 from the bottom-left corner (no negative numbers, no dead gaps), follow the user's
 * chosen length unit (cm, mm, or in) with unit-native, finely graduated tick spacing, and show warm span highlights
 * and flush inset pills while sketching or moving/stretching a board.
 */
export interface SketchRulerSpan { readonly lo: number; readonly hi: number }

export interface SketchRulerState {
  readonly view: SketchRect;
  readonly width: number;
  readonly height: number;
  /** Screen pixels per centimetre (1 / view.px()). */
  readonly scale: number;
  /** Display unit; defaults to the user's current global length unit (`currentLengthUnit()`). */
  readonly unit?: LengthUnit | undefined;
  /** Pointer position in world centimetres (hover or active stroke tip). */
  readonly cursor?: { readonly x: number; readonly y: number } | undefined;
  /** Active stroke or board span in world centimetres. */
  readonly span?: { readonly x?: SketchRulerSpan | undefined; readonly y?: SketchRulerSpan | undefined } | undefined;
  /** True while drawing ink, stretching, or moving a board. */
  readonly active?: boolean | undefined;
}

export interface RulerStep {
  /** Tick spacing in the active display unit (`cm`, `mm`, or `in`). */
  readonly minor: number;
  readonly major: number;
  /** Optional intermediate tick spacing (e.g. 10 cm inside a 20 cm major interval). */
  readonly mid: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const r1 = (v: number) => Math.round(v * 10) / 10;

const STEPS: Readonly<Record<LengthUnit, readonly RulerStep[]>> = {
  cm: [
    { minor: .1, mid: .5, major: 1 },
    { minor: .2, mid: 1, major: 2 },
    { minor: .5, mid: 2.5, major: 5 },
    { minor: 1, mid: 5, major: 10 },
    { minor: 2, mid: 10, major: 20 },
    { minor: 5, mid: 25, major: 50 },
    { minor: 10, mid: 50, major: 100 },
    { minor: 20, mid: 100, major: 200 },
  ],
  mm: [
    { minor: 1, mid: 5, major: 10 },
    { minor: 2, mid: 10, major: 20 },
    { minor: 5, mid: 25, major: 50 },
    { minor: 10, mid: 50, major: 100 },
    { minor: 20, mid: 100, major: 200 },
    { minor: 50, mid: 250, major: 500 },
    { minor: 100, mid: 500, major: 1000 },
    { minor: 200, mid: 1000, major: 2000 },
  ],
  in: [
    { minor: .125, mid: .5, major: 1 },
    { minor: .25, mid: 1, major: 2 },
    { minor: .5, mid: 2.5, major: 5 },
    { minor: 1, mid: 5, major: 10 },
    { minor: 2, mid: 10, major: 20 },
    { minor: 5, mid: 25, major: 50 },
    { minor: 10, mid: 50, major: 100 },
  ],
};

/** Pick the finest clean 10-division (or 8-division inch) scale step that keeps ticks and numerals crisp on screen. */
export function rulerStep(scalePxPerCm: number, unit: LengthUnit = currentLengthUnit()): RulerStep {
  const def = lengthUnit(unit), pxPerUnit = scalePxPerCm / def.perCm;
  const minMajorPx = unit === 'mm' ? 46 : 40;
  const list = STEPS[unit];
  return list.find(s => s.major * pxPerUnit >= minMajorPx) ?? list.at(-1)!;
}

/** Format a non-negative tick value already in display units. */
function fmtTick(v: number): string {
  return String(Math.round(Math.max(0, v) * 100) / 100 || 0);
}

/** Format a live measurement in centimetres into the user's active unit at fine, readable precision. */
function fmtLive(cm: number, unit: LengthUnit): string {
  const raw = Math.max(0, cm) * lengthUnit(unit).perCm;
  return String((unit === 'in' ? Math.round(raw * 10) / 10 : Math.round(raw)) || 0);
}

/** Build the SVG markup for the left (Y) and bottom (X) edge rulers. */
export function sketchRulersMarkup(s: SketchRulerState): string {
  const w = Math.max(0, Math.round(s.width)), h = Math.max(0, Math.round(s.height));
  if (w < 60 || h < 60 || s.scale <= 0) return '';
  const unit = s.unit ?? currentLengthUnit(), def = lengthUnit(unit);
  const compact = w <= 640, leftW = compact ? 18 : 22, botH = compact ? 18 : 22;
  const botY = h - botH, { minor, mid: midStep, major } = rulerStep(s.scale, unit);
  const pxPerUnit = s.scale / def.perCm;
  const toScreenX = (wx: number) => (wx - s.view.x0) * s.scale;
  const toScreenY = (wy: number) => (s.view.y1 - wy) * s.scale;
  const out: string[] = [];

  // Pre-compute active pill positions so nearby ruler numbers clear cleanly out of their way.
  const sxSpan = s.span?.x, sySpan = s.span?.y;
  const xPill = sxSpan ? resolveAxisSpan(sxSpan, toScreenX(sxSpan.lo), toScreenX(sxSpan.hi), leftW, w, leftW + 18, w - 18, px => (px - leftW) / s.scale, unit) : null;
  const yPill = sySpan ? resolveAxisSpan(sySpan, toScreenY(sySpan.hi), toScreenY(sySpan.lo), 0, botY, 18, botY - 18, py => (botY - py) / s.scale, unit) : null;

  // Slim drafting L-strip along the left and bottom edges.
  out.push(
    `<path class="skr-bg" d="M0 0H${leftW}V${botY}H${w}V${h}H0Z"/>`,
    `<line class="skr-edge" x1="${leftW - .5}" y1="0" x2="${leftW - .5}" y2="${botY}"/>`,
    `<line class="skr-edge" x1="${leftW}" y1="${botY + .5}" x2="${w}" y2="${botY + .5}"/>`,
  );

  // Soft warm highlight bands behind active spans (under ticks for crisp layering).
  if (xPill?.kind === 'span') {
    out.push(`<rect class="skr-band" x="${r1(xPill.a)}" y="${botY}" width="${r1(xPill.b - xPill.a)}" height="${botH}"/>`);
  }
  if (yPill?.kind === 'span') {
    out.push(`<rect class="skr-band" x="0" y="${r1(yPill.a)}" width="${leftW}" height="${r1(yPill.b - yPill.a)}"/>`);
  }

  // Bottom horizontal ruler: graduated ticks along the canvas edge with each number centered directly under its major tick.
  const isDiv = (v: number, step: number) => Math.abs(v / step - Math.round(v / step)) < 1e-6;
  const maxU_X = Math.floor((w - leftW - 2) / pxPerUnit / minor) * minor;
  const majorTick = compact ? 6.5 : 8, midTick = compact ? 4.8 : 5.8, minorTick = compact ? 2.8 : 3.4;
  const botTextY = r1(botY + majorTick + (botH - majorTick) / 2 + .5);
  for (let u = 0; u <= maxU_X + 1e-6; u += minor) {
    const val = Math.round(u * 1000) / 1000 || 0;
    const sx = r1(leftW + val * pxPerUnit);
    const isMajor = isDiv(val, major), isMid = !isMajor && isDiv(val, midStep);
    const tick = isMajor ? majorTick : isMid ? midTick : minorTick;
    const cls = isMajor ? 'skr-tick is-major' : isMid ? 'skr-tick is-mid' : 'skr-tick';
    out.push(`<line class="${cls}" x1="${sx}" y1="${botY}" x2="${sx}" y2="${r1(botY + tick)}"/>`);
    const clear = !xPill || Math.abs(sx - xPill.mid) > xPill.clear;
    if (isMajor && clear && sx <= w - 12) {
      const lx = val === 0 ? r1(leftW + 1) : sx, anchor = val === 0 ? 'start' : 'middle';
      out.push(`<text class="skr-num${val === 0 ? ' is-zero' : ''}" x="${lx}" y="${botTextY}" text-anchor="${anchor}" dominant-baseline="central">${esc(fmtTick(val))}</text>`);
    }
  }

  // Left vertical ruler: graduated ticks along the canvas edge with each number centered directly beside its major tick.
  const maxU_Y = Math.floor((botY - 2) / pxPerUnit / minor) * minor;
  const leftTextX = r1((leftW - majorTick) / 2);
  for (let u = 0; u <= maxU_Y + 1e-6; u += minor) {
    const val = Math.round(u * 1000) / 1000 || 0;
    const sy = r1(botY - val * pxPerUnit);
    const isMajor = isDiv(val, major), isMid = !isMajor && isDiv(val, midStep);
    const tick = isMajor ? majorTick : isMid ? midTick : minorTick;
    const cls = isMajor ? 'skr-tick is-major' : isMid ? 'skr-tick is-mid' : 'skr-tick';
    out.push(`<line class="${cls}" x1="${r1(leftW - tick)}" y1="${sy}" x2="${leftW}" y2="${sy}"/>`);
    const clear = !yPill || Math.abs(sy - yPill.mid) > yPill.clear;
    if (isMajor && clear && sy >= 12) {
      const ly = val === 0 ? r1(botY - 1) : sy, anchor = val === 0 ? 'start' : 'middle';
      out.push(`<text class="skr-num${val === 0 ? ' is-zero' : ''}" x="${leftTextX}" y="${ly}" text-anchor="${anchor}" dominant-baseline="central" transform="rotate(-90 ${leftTextX} ${ly})">${esc(fmtTick(val))}</text>`);
    }
  }

  // Active span lines, delicate end caps, and flush inset capsule pills.
  if (xPill) {
    if (xPill.kind === 'span') {
      out.push(
        `<line class="skr-span" x1="${r1(xPill.a)}" y1="${botY + .75}" x2="${r1(xPill.b)}" y2="${botY + .75}"/>`,
        `<line class="skr-cap" x1="${r1(xPill.a)}" y1="${botY}" x2="${r1(xPill.a)}" y2="${botY + 5}"/>`,
        `<line class="skr-cap" x1="${r1(xPill.b)}" y1="${botY}" x2="${r1(xPill.b)}" y2="${botY + 5}"/>`,
        pill(xPill.mid, botY + botH / 2 + .5, xPill.text, 'is-span'),
      );
    } else {
      out.push(
        `<line class="skr-track" x1="${r1(xPill.mid)}" y1="${botY}" x2="${r1(xPill.mid)}" y2="${h}"/>`,
        pill(xPill.mid, botY + botH / 2 + .5, xPill.text, 'is-pos'),
      );
    }
  }
  if (yPill) {
    if (yPill.kind === 'span') {
      out.push(
        `<line class="skr-span" x1="${leftW - .75}" y1="${r1(yPill.a)}" x2="${leftW - .75}" y2="${r1(yPill.b)}"/>`,
        `<line class="skr-cap" x1="${leftW - 5}" y1="${r1(yPill.a)}" x2="${leftW}" y2="${r1(yPill.a)}"/>`,
        `<line class="skr-cap" x1="${leftW - 5}" y1="${r1(yPill.b)}" x2="${leftW}" y2="${r1(yPill.b)}"/>`,
        pill(leftW / 2 - .5, yPill.mid, yPill.text, 'is-span', true),
      );
    } else {
      out.push(
        `<line class="skr-track" x1="0" y1="${r1(yPill.mid)}" x2="${leftW}" y2="${r1(yPill.mid)}"/>`,
        pill(leftW / 2 - .5, yPill.mid, yPill.text, 'is-pos', true),
      );
    }
  }

  // Quiet hover ticks when not showing an active span on that axis.
  if (s.cursor) {
    const cx = r1(toScreenX(s.cursor.x)), cy = r1(toScreenY(s.cursor.y));
    if (!xPill && cx >= leftW && cx <= w) out.push(`<line class="skr-track" x1="${cx}" y1="${botY}" x2="${cx}" y2="${botY + 6}"/>`);
    if (!yPill && cy >= 0 && cy <= botY) out.push(`<line class="skr-track" x1="${leftW - 6}" y1="${cy}" x2="${leftW}" y2="${cy}"/>`);
  }

  // Active unit badge tucked into the bottom-left intersection.
  out.push(`<text class="skr-unit" x="${r1(leftW / 2)}" y="${r1(botY + botH / 2 + .5)}" text-anchor="middle" dominant-baseline="central">${esc(def.short)}</text>`);
  return out.join('');
}

interface AxisReadout { readonly kind: 'span' | 'pos'; readonly a: number; readonly b: number; readonly mid: number; readonly text: string; readonly clear: number }

function resolveAxisSpan(span: SketchRulerSpan, rawA: number, rawB: number, minEdge: number, maxEdge: number, minMid: number, maxMid: number, posCm: (px: number) => number, unit: LengthUnit): AxisReadout | null {
  const len = Math.abs(span.hi - span.lo);
  const a = Math.max(minEdge, Math.min(maxEdge, Math.min(rawA, rawB)));
  const b = Math.max(minEdge, Math.min(maxEdge, Math.max(rawA, rawB)));
  const mid = Math.max(minMid, Math.min(maxMid, (a + b) / 2));
  if (len >= 2 && b - a >= 3) {
    const text = fmtLive(len, unit);
    return { kind: 'span', a, b, mid, text, clear: Math.max(22, text.length * 3.5 + 15) };
  }
  if (len < 2 && mid > minEdge && mid < maxEdge) {
    const text = fmtLive(posCm((rawA + rawB) / 2), unit);
    return { kind: 'pos', a: mid, b: mid, mid, text, clear: Math.max(20, text.length * 3.5 + 13) };
  }
  return null;
}

function pill(cx: number, cy: number, text: string, kind: 'is-span' | 'is-pos', vertical = false): string {
  const pw = Math.max(24, text.length * 5.6 + 10), ph = 14;
  const rot = vertical ? ` transform="rotate(-90 ${r1(cx)} ${r1(cy)})"` : '';
  return `<g class="skr-pill ${kind}"${rot}>`
    + `<rect x="${r1(cx - pw / 2)}" y="${r1(cy - ph / 2)}" width="${r1(pw)}" height="${ph}" rx="7"/>`
    + `<text x="${r1(cx)}" y="${r1(cy + .4)}" text-anchor="middle" dominant-baseline="central">${esc(text)}</text></g>`;
}

/** Span bounding a pen stroke path in world centimetres. */
export function pathSpan(path: readonly { x: number; y: number }[]): { x: SketchRulerSpan; y: SketchRulerSpan } | undefined {
  if (path.length < 2) return undefined;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of path) {
    if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
    if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
  }
  return { x: { lo: x0, hi: x1 }, y: { lo: y0, hi: y1 } };
}

/** Span bounding a board being moved or stretched in world centimetres. */
export function panelSpan(p: { readonly axis: 'h' | 'v'; readonly at: number; readonly from: number; readonly to: number } | undefined): { x: SketchRulerSpan; y: SketchRulerSpan } | undefined {
  if (!p) return undefined;
  return p.axis === 'h' ? { x: { lo: p.from, hi: p.to }, y: { lo: p.at, hi: p.at } } : { x: { lo: p.at, hi: p.at }, y: { lo: p.from, hi: p.to } };
}

/** Lightweight SVG overlay mounted inside `.sk-stage` for the left and bottom edge rulers. */
export function createSketchRulers({ stage }: { readonly stage: HTMLElement }) {
  const svg = stage.ownerDocument.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'sk-rulers');
  svg.setAttribute('aria-hidden', 'true');
  stage.append(svg);
  return {
    update(state: Omit<SketchRulerState, 'width' | 'height'>) {
      const box = stage.getBoundingClientRect();
      svg.classList.toggle('is-active', !!state.active);
      svg.innerHTML = sketchRulersMarkup({ ...state, width: box.width || 800, height: box.height || 500 });
    },
  };
}
