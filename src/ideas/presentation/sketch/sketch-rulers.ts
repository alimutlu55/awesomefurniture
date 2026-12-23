import { lengthUnit, type LengthUnit } from '../../../basics/domain/geometry/length-units';
import type { SketchRect } from '../../../design/domain/sketch/sketch';
import { esc } from '../../../kit/presentation/editor-format.js';
import { currentLengthUnit } from '../../../kit/presentation/length-unit-state';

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
  const strip = stripOf(w, h, s.scale, s.unit ?? currentLengthUnit());
  // The active pills first, so nearby ruler numbers clear cleanly out of their way.
  const { x: xPill, y: yPill } = readouts(s, strip);
  return [
    edges(strip),
    bands(strip, xPill, yPill),
    bottomTicks(strip, xPill),
    leftTicks(strip, yPill),
    xPill ? bottomReadout(strip, xPill) : '',
    yPill ? leftReadout(strip, yPill) : '',
    pointerMarks(s, strip, xPill, yPill),
    unitBadge(strip),
  ].join('');
}

/** The slim L along the left and bottom edges of a stage `w` × `h`, screen pixels, and how it is graduated. */
interface Strip {
  readonly w: number;
  readonly h: number;
  /** How wide the left ruler and how high the bottom one is, and where the bottom one begins. */
  readonly leftW: number;
  readonly botH: number;
  readonly botY: number;
  readonly unit: LengthUnit;
  readonly pxPerUnit: number;
  readonly step: RulerStep;
  /** How long each kind of tick is. */
  readonly tick: { readonly major: number; readonly mid: number; readonly minor: number };
}
/** Narrower on a phone. */
function stripOf(w: number, h: number, scale: number, unit: LengthUnit): Strip {
  const compact = w <= 640, side = compact ? 18 : 22;
  return { w, h, leftW: side, botH: side, botY: h - side, unit, pxPerUnit: scale / lengthUnit(unit).perCm, step: rulerStep(scale, unit),
    tick: compact ? { major: 6.5, mid: 4.8, minor: 2.8 } : { major: 8, mid: 5.8, minor: 3.4 } };
}

const toScreenX = (s: SketchRulerState, wx: number) => (wx - s.view.x0) * s.scale;
const toScreenY = (s: SketchRulerState, wy: number) => (s.view.y1 - wy) * s.scale;

/** What each ruler reads out of the stroke or board in hand: its length along it, or where it is; null where nothing is. */
function readouts(s: SketchRulerState, { w, leftW, botY, unit }: Strip): { readonly x: AxisReadout | null; readonly y: AxisReadout | null } {
  const x = s.span?.x, y = s.span?.y;
  return {
    x: x ? resolveAxisSpan(x, toScreenX(s, x.lo), toScreenX(s, x.hi), { min: leftW, max: w, cm: px => (px - leftW) / s.scale }, unit) : null,
    y: y ? resolveAxisSpan(y, toScreenY(s, y.hi), toScreenY(s, y.lo), { min: 0, max: botY, cm: py => (botY - py) / s.scale }, unit) : null,
  };
}

/** Slim drafting L-strip along the left and bottom edges. */
const edges = ({ w, h, leftW, botY }: Strip): string => `<path class="skr-bg" d="M0 0H${leftW}V${botY}H${w}V${h}H0Z"/>`
  + `<line class="skr-edge" x1="${leftW - .5}" y1="0" x2="${leftW - .5}" y2="${botY}"/>`
  + `<line class="skr-edge" x1="${leftW}" y1="${botY + .5}" x2="${w}" y2="${botY + .5}"/>`;

/** Soft warm highlight bands behind active spans (under ticks for crisp layering). */
const bands = ({ leftW, botH, botY }: Strip, x: AxisReadout | null, y: AxisReadout | null): string =>
  (x?.kind === 'span' ? `<rect class="skr-band" x="${r1(x.a)}" y="${botY}" width="${r1(x.b - x.a)}" height="${botH}"/>` : '')
  + (y?.kind === 'span' ? `<rect class="skr-band" x="0" y="${r1(y.a)}" width="${leftW}" height="${r1(y.b - y.a)}"/>` : '');

/** One graduation: its value, how far from the corner it is (px), how long, and whether it carries a number. */
interface Tick { readonly val: number; readonly off: number; readonly long: number; readonly cls: string; readonly numbered: boolean }
/** The graduations of a ruler `room` pixels long, from 0 at the corner. */
function ticksAlong(room: number, { step: { minor, mid, major }, pxPerUnit, tick }: Strip): Tick[] {
  const isDiv = (v: number, step: number) => Math.abs(v / step - Math.round(v / step)) < 1e-6;
  const most = Math.floor(room / pxPerUnit / minor) * minor, out: Tick[] = [];
  for (let u = 0; u <= most + 1e-6; u += minor) {
    const val = Math.round(u * 1000) / 1000 || 0, off = val * pxPerUnit;
    if (isDiv(val, major)) out.push({ val, off, long: tick.major, cls: 'skr-tick is-major', numbered: true });
    else if (isDiv(val, mid)) out.push({ val, off, long: tick.mid, cls: 'skr-tick is-mid', numbered: false });
    else out.push({ val, off, long: tick.minor, cls: 'skr-tick', numbered: false });
  }
  return out;
}
/** Whether a number at `at` stands clear of the pill on its ruler. */
const clearOf = (at: number, pill: AxisReadout | null) => !pill || Math.abs(at - pill.mid) > pill.clear;
/** A number on a ruler, on the left one turned to read upwards. The 0 begins at the corner instead of standing astride it. */
const numeral = (val: number, x: number, y: number, turned: boolean): string =>
  `<text class="skr-num${val === 0 ? ' is-zero' : ''}" x="${x}" y="${y}" text-anchor="${val === 0 ? 'start' : 'middle'}" dominant-baseline="central"`
  + `${turned ? ` transform="rotate(-90 ${x} ${y})"` : ''}>${esc(fmtTick(val))}</text>`;

/** Bottom horizontal ruler: graduated ticks along the canvas edge with each number centered directly under its major tick. */
function bottomTicks(strip: Strip, pill: AxisReadout | null): string {
  const { w, leftW, botH, botY, tick } = strip, textY = r1(botY + tick.major + (botH - tick.major) / 2 + .5);
  return ticksAlong(w - leftW - 2, strip).map(({ val, off, long, cls, numbered }) => {
    const sx = r1(leftW + off), line = `<line class="${cls}" x1="${sx}" y1="${botY}" x2="${sx}" y2="${r1(botY + long)}"/>`;
    return numbered && clearOf(sx, pill) && sx <= w - 12 ? line + numeral(val, val === 0 ? r1(leftW + 1) : sx, textY, false) : line;
  }).join('');
}

/** Left vertical ruler: graduated ticks along the canvas edge with each number centered directly beside its major tick. */
function leftTicks(strip: Strip, pill: AxisReadout | null): string {
  const { leftW, botY, tick } = strip, textX = r1((leftW - tick.major) / 2);
  return ticksAlong(botY - 2, strip).map(({ val, off, long, cls, numbered }) => {
    const sy = r1(botY - off), line = `<line class="${cls}" x1="${r1(leftW - long)}" y1="${sy}" x2="${leftW}" y2="${sy}"/>`;
    return numbered && clearOf(sy, pill) && sy >= 12 ? line + numeral(val, textX, val === 0 ? r1(botY - 1) : sy, true) : line;
  }).join('');
}

/** On the bottom ruler: the span with delicate end caps, or a line where it is, and its flush inset capsule pill. */
function bottomReadout({ h, botH, botY }: Strip, p: AxisReadout): string {
  const a = r1(p.a), b = r1(p.b), mid = r1(p.mid), textY = botY + botH / 2 + .5;
  if (p.kind === 'pos') return `<line class="skr-track" x1="${mid}" y1="${botY}" x2="${mid}" y2="${h}"/>` + pill(p.mid, textY, p.text, 'is-pos');
  return `<line class="skr-span" x1="${a}" y1="${botY + .75}" x2="${b}" y2="${botY + .75}"/>`
    + `<line class="skr-cap" x1="${a}" y1="${botY}" x2="${a}" y2="${botY + 5}"/>`
    + `<line class="skr-cap" x1="${b}" y1="${botY}" x2="${b}" y2="${botY + 5}"/>` + pill(p.mid, textY, p.text, 'is-span');
}
/** The same on the left ruler. */
function leftReadout({ leftW }: Strip, p: AxisReadout): string {
  const a = r1(p.a), b = r1(p.b), mid = r1(p.mid), textX = leftW / 2 - .5;
  if (p.kind === 'pos') return `<line class="skr-track" x1="0" y1="${mid}" x2="${leftW}" y2="${mid}"/>` + pill(textX, p.mid, p.text, 'is-pos', true);
  return `<line class="skr-span" x1="${leftW - .75}" y1="${a}" x2="${leftW - .75}" y2="${b}"/>`
    + `<line class="skr-cap" x1="${leftW - 5}" y1="${a}" x2="${leftW}" y2="${a}"/>`
    + `<line class="skr-cap" x1="${leftW - 5}" y1="${b}" x2="${leftW}" y2="${b}"/>` + pill(textX, p.mid, p.text, 'is-span', true);
}

/** Quiet hover ticks when not showing an active span on that axis. */
function pointerMarks(s: SketchRulerState, { w, leftW, botY }: Strip, xPill: AxisReadout | null, yPill: AxisReadout | null): string {
  if (!s.cursor) return '';
  const cx = r1(toScreenX(s, s.cursor.x)), cy = r1(toScreenY(s, s.cursor.y));
  return (!xPill && cx >= leftW && cx <= w ? `<line class="skr-track" x1="${cx}" y1="${botY}" x2="${cx}" y2="${botY + 6}"/>` : '')
    + (!yPill && cy >= 0 && cy <= botY ? `<line class="skr-track" x1="${leftW - 6}" y1="${cy}" x2="${leftW}" y2="${cy}"/>` : '');
}

/** Active unit badge tucked into the bottom-left intersection. */
const unitBadge = ({ leftW, botH, botY, unit }: Strip): string =>
  `<text class="skr-unit" x="${r1(leftW / 2)}" y="${r1(botY + botH / 2 + .5)}" text-anchor="middle" dominant-baseline="central">${esc(lengthUnit(unit).short)}</text>`;

interface AxisReadout { readonly kind: 'span' | 'pos'; readonly a: number; readonly b: number; readonly mid: number; readonly text: string; readonly clear: number }
/** A ruler from end to end (screen pixels), and the centimetres it reads at a point of it. */
interface RulerAxis { readonly min: number; readonly max: number; cm(px: number): number }
/** How near the end of a ruler its pill may stand, px. */
const PILL_INSET = 18;

function resolveAxisSpan(span: SketchRulerSpan, rawA: number, rawB: number, axis: RulerAxis, unit: LengthUnit): AxisReadout | null {
  const len = Math.abs(span.hi - span.lo), { min, max } = axis;
  const a = Math.max(min, Math.min(max, Math.min(rawA, rawB)));
  const b = Math.max(min, Math.min(max, Math.max(rawA, rawB)));
  const mid = Math.max(min + PILL_INSET, Math.min(max - PILL_INSET, (a + b) / 2));
  if (len >= 2 && b - a >= 3) {
    const text = fmtLive(len, unit);
    return { kind: 'span', a, b, mid, text, clear: Math.max(22, text.length * 3.5 + 15) };
  }
  if (len < 2 && mid > min && mid < max) {
    const text = fmtLive(axis.cm((rawA + rawB) / 2), unit);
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
