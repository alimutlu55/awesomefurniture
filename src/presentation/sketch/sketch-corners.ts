import type { CornerOffer } from '../../application/commands/corner-commands';
import { resolveAlignment, type AlignTarget } from '../../domain/geometry/alignment';
import type { SketchDrawing } from '../../domain/sketch/sketch-panels';
import { boardOf, plinthOfDrawing } from '../../domain/sketch/sketch-panels';
import type { Recognition } from '../../domain/sketch/sketch-recognize';
import { frameCorner, readCornerStroke, type CornerFrame, type CornerStroke, type StrokePoint } from '../../domain/sketch/sketch-corner-stroke';
import type { SketchRect } from '../../domain/sketch/sketch';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { cornerCurve } from '../../domain/wardrobe/shape/corners';
import { CARCASS_CORNERS, type CarcassCorner, type PieceCorners } from '../../domain/wardrobe/shape/piece-corners';
import { esc, measureNumber } from '../editor/editor-format.js';

/**
 * Rounded corners in Sketch (docs/rounded-corners.md, D13), drawn as on paper: a curve drawn across a frame's corner, from
 * its side to its top (or base), rounds it, its size where the line leaves the boards, caught on the sizes the business
 * allows (`resolveAlignment`); a line drawn into the square corner makes it square again. A drawn corner is Round. A tap on
 * a rounded corner picks it: its panel (beside the piece, as a board's) changes its curve and size or makes it square, and
 * a handle on its curve drags its size. Shown only where the business makes a rounded corner; the drawing stays a tree of
 * rectangular spaces, the corners kept beside it by frame corner (`SketchDrawing.corners`).
 */
export interface SketchCornerPorts {
  /** What the business lets this piece's corners be (corner-commands.ts cornerOffer). */
  offer(design: EditorDesign): CornerOffer;
  drawing(): SketchDrawing;
  seen(): Recognition;
  commit(next: SketchDrawing): void;
  say(message: string, bad?: boolean): void;
}

const n = (v: number) => Math.round(v * 100) / 100;
const NAME: Readonly<Record<CarcassCorner, string>> = { topLeft: 'Top left', topRight: 'Top right', bottomLeft: 'Bottom left', bottomRight: 'Bottom right' };

export function createSketchCorners({ offer, drawing, seen, commit, say }: SketchCornerPorts) {
  let picked: CarcassCorner | null = null, offered: CornerOffer | null = null;
  let drag: { at: CarcassCorner; moved: boolean; lock: AlignTarget | null; r: number } | null = null;
  /** The line being drawn, as ink; what it reads as when that is a corner, and the size it would give. */
  let stroke: { read: CornerStroke | null; path: readonly StrokePoint[]; r?: number | undefined } | null = null;

  const frame = (): CornerFrame | null => {
    const b = seen().box;
    return b && seen().sketch ? { x0: b.x0, x1: b.x1, y1: b.y1, bottom: b.y0 + plinthOfDrawing(drawing()), floor: b.y0 } : null;
  };
  const corners = (): PieceCorners | undefined => drawing().corners;
  const isOn = (at: CarcassCorner) => !!corners()?.[at];
  /** The curve a drawn corner takes: a circle's (Round), where the business makes one, else its first. */
  const curveNow = () => corners()?.curve ?? (offered?.curves.find(c => cornerCurve(c.key).circular) ?? offered?.curves[0])?.key ?? '';
  const legNow = () => corners()?.r ?? offered?.start ?? 0;

  /** A rounded corner as SVG paths: the paper outside its curve, and its band (outer line, then inner line back). */
  function cornerPaths(at: CarcassCorner, r: number, curve: string, t: number, px: number, cls: string): string {
    const f = frame();
    if (!f) return '';
    const c = frameCorner(f, at), s = (q: StrokePoint) => `${n(q.x)} ${n(-q.y)}`;
    const P = (u: number, v: number): StrokePoint => ({ x: c.x + c.dx * u, y: c.y + c.dy * v });
    const round = cornerCurve(curve).circular;
    // From the side's end to the top's (or base's) end, bulging to the corner.
    const turn = (from: StrokePoint, to: StrokePoint, control: StrokePoint, radius: number) => {
      if (!round) return `Q${s(control)} ${s(to)}`;
      const o = P(r, r), cross = (from.x - o.x) * -(to.y - o.y) - -(from.y - o.y) * (to.x - o.x);
      return `A${n(radius)} ${n(radius)} 0 0 ${cross > 0 ? 1 : 0} ${s(to)}`;
    };
    const a = P(0, r), b = P(r, 0), ai = P(t, r), bi = P(r, t), corner = P(0, 0);
    return `<path class="skc-corner-cut" stroke-width="${n(3 * px)}" d="M${s(a)}${turn(a, b, corner, r)}L${s(corner)}Z"/>`
      + `<path class="skc-panel is-corner${cls}" stroke-width="${n(px)}" d="M${s(a)}${turn(a, b, corner, r)}L${s(bi)}${turn(bi, ai, P(t, t), r - t)}Z"/>`;
  }

  /** The size a drawn or dragged leg is caught at: the business's list, or its range's ends and every 5 cm between. */
  function catchLeg(raw: number, tolerance: number, lock: AlignTarget | null = null): { r: number; lock: AlignTarget | null; clamped: boolean; ends: [number, number] } | null {
    const size = offered?.size(curveNow(), raw);
    if (!size || size.disabled) return null;
    const ends: [number, number] = size.kind === 'range' ? [size.min, size.max] : [Math.min(...size.values), Math.max(...size.values)];
    const targets: AlignTarget[] = (size.kind === 'list' ? size.values
      : [ends[0], ends[1], ...Array.from({ length: Math.floor(ends[1] / 5) }, (_, i) => (i + 1) * 5).filter(v => v > ends[0] && v < ends[1])]).map(v => ({ v, label: measureNumber(v) }));
    const caught = resolveAlignment(raw, targets, { tolerance, lock, within: ends });
    const free = size.kind === 'list' ? targets.reduce((best, t) => Math.abs(t.v - raw) < Math.abs(best - raw) ? t.v : best, targets[0]!.v) : Math.min(ends[1], Math.max(ends[0], raw));
    return { r: Math.round((caught ? caught.v : free) * 10) / 10, lock: caught, clamped: raw < ends[0] - 1e-6 || raw > ends[1] + 1e-6, ends };
  }
  function withCorners(next: PieceCorners | undefined): SketchDrawing {
    const d = drawing();
    if (next && CARCASS_CORNERS.some(at => next[at])) return { ...d, corners: next };
    const { corners: _square, ...square } = d;
    return square;
  }
  /** A drawn stroke made a corner: rounded at its size (every rounded corner shares it), or square again. */
  function apply(read: CornerStroke, raw: number | undefined, tolerance: number) {
    if (read.kind === 'drawing') return;
    if (read.kind === 'square') {
      if (!isOn(read.at)) return;
      if (picked === read.at) picked = null;
      commit(withCorners({ ...corners(), [read.at]: undefined }));
      return;
    }
    const blocked = offered?.blocked[read.at];
    if (blocked) { say(`${NAME[read.at]} stays square: ${blocked}`); return; }
    const leg = catchLeg(raw ?? read.r, tolerance);
    if (!leg) { say('This piece cannot round its corners.'); return; }
    const others = CARCASS_CORNERS.filter(at => at !== read.at && isOn(at)).length;
    commit(withCorners({ ...corners(), curve: curveNow(), r: leg.r, [read.at]: true }));
    if (leg.clamped) say(`Corners here are ${measureNumber(leg.ends[0])}–${measureNumber(leg.ends[1])} cm: made it ${measureNumber(leg.r)} cm.`, false);
    else if (others) say(`Every rounded corner is one size: now ${measureNumber(leg.r)} cm.`, false);
  }
  function setCurve(curve: string) { const now = corners(); if (now) commit(withCorners({ ...now, curve, r: catchLeg(now.r ?? legNow(), 0)?.r ?? now.r })); }
  function setLeg(r: number) { const now = corners(), leg = catchLeg(r, 0); if (now && leg) commit(withCorners({ ...now, r: leg.r })); }

  /** The rounded corner whose curve (its band of board) is within `reach` of `p`. */
  function cornerNear(p: StrokePoint, reach: number): CarcassCorner | null {
    const f = frame(), r = legNow(), t = boardOf(drawing()), curve = cornerCurve(curveNow());
    if (!f || !offered?.curves.length) return null;
    return CARCASS_CORNERS.find(at => {
      if (!isOn(at)) return false;
      const c = frameCorner(f, at), u = (p.x - c.x) * c.dx, v = (p.y - c.y) * c.dy;
      return Array.from({ length: 25 }, (_, k) => curve.at(r, k / 24)).some(q => Math.hypot(u - q.u - q.nu * t / 2, v - q.v - q.nv * t / 2) <= reach + t / 2);
    }) ?? null;
  }
  /** Where a picked corner's handle stands: the middle of its curve. */
  function handle(at: CarcassCorner, r = legNow()): StrokePoint | null {
    const f = frame();
    if (!f || !r || !isOn(at)) return null;
    const c = frameCorner(f, at), mid = cornerCurve(curveNow()).at(r, .5);
    return { x: c.x + c.dx * mid.u, y: c.y + c.dy * mid.v };
  }

  return {
    /** The corners on the canvas for `design` (the piece the drawing makes) at `px`: the rounded ones, a stroke being
     * drawn, and a picked corner's handle. */
    render(design: EditorDesign | null, px: number): string {
      offered = design ? offer(design) : null;
      const f = frame(), out: string[] = [];
      // The pen's line as it is drawn, whatever it becomes: before there is a piece too.
      if (stroke) out.push(`<path class="skc-ink" d="${stroke.path.map((q, i) => `${i ? 'L' : 'M'}${n(q.x)} ${n(-q.y)}`).join('')}" stroke-width="${n(2 * px)}"/>`);
      if (!offered?.curves.length || !f) { picked = null; return out.join(''); }
      const t = boardOf(drawing()), r = drag?.moved ? drag.r : legNow(), curve = curveNow();
      for (const at of CARCASS_CORNERS) if (isOn(at)) out.unshift(cornerPaths(at, r, curve, t, px, at === picked ? ' is-picked' : ''));
      if (stroke?.read?.kind === 'round' && stroke.r) {
        const c = frameCorner(f, stroke.read.at);
        out.push(cornerPaths(stroke.read.at, stroke.r, curve, t, px, ' is-drawing'));
        // On the paper outside the corner, clear of the line being drawn.
        const gap = 14 * px, lx = c.x - c.dx * gap, ly = c.y - c.dy * gap + (c.dy < 0 ? 4 * px : -4 * px);
        out.push(`<text class="skc-label skc-corner-size" x="${n(lx)}" y="${n(-ly)}" font-size="${n(12 * px)}" text-anchor="${c.dx > 0 ? 'end' : 'start'}">${measureNumber(stroke.r)} cm</text>`);
      }
      const h = picked ? handle(picked, r) : null;
      if (h) out.push(`<circle class="skc-handle" cx="${n(h.x)}" cy="${n(-h.y)}" r="${n(7 * px)}" stroke-width="${n(2 * px)}"/>`);
      return out.join('');
    },
    /** A line being drawn, shown as ink: true while it reads as a corner (the sheet then shows no board for it). */
    strokeMove(path: readonly StrokePoint[], reach: number, tolerance: number): boolean {
      const f = frame(), read = f && offered?.curves.length ? readCornerStroke(path, f, reach) : null;
      stroke = { read, path, r: read?.kind === 'round' ? catchLeg(read.r, tolerance)?.r : undefined };
      return !!read;
    },
    /** A line let go: true when it was a corner (rounded, squared, or why not said). */
    strokeEnd(path: readonly StrokePoint[], reach: number, tolerance: number): boolean {
      const f = frame(), read = f && offered?.curves.length ? readCornerStroke(path, f, reach) : null, was = stroke?.read;
      stroke = null;
      if (!read) return false;
      if (read.kind === 'drawing') { if (was) say('To round a corner, draw from the side to the top (or the base) across it.', false); return !!was; }
      apply(read, read.kind === 'round' ? read.r : undefined, tolerance);
      return true;
    },
    cancel() { stroke = null; drag = null; },
    /** A press on a picked corner's handle starts sizing it. */
    down(p: StrokePoint, reach: number): boolean {
      const h = picked ? handle(picked) : null;
      if (!picked || !h || Math.hypot(p.x - h.x, p.y - h.y) > reach) return false;
      drag = { at: picked, moved: false, lock: null, r: legNow() };
      return true;
    },
    /** A tap: on a rounded corner's curve it picks the corner (again, lets it go); elsewhere a picked corner is let go. */
    tap(p: StrokePoint, reach: number): boolean {
      const at = cornerNear(p, reach);
      picked = at && picked !== at ? at : null;
      return !!at;
    },
    /** A drag from a picked corner's handle: its size along the diagonal, caught on what the business allows. */
    move(p: StrokePoint, tolerance: number): boolean {
      const f = frame();
      if (!drag || !f) return !!drag;
      const c = frameCorner(f, drag.at), along = ((p.x - c.x) * c.dx + (p.y - c.y) * c.dy) / 2;
      const leg = catchLeg(Math.max(0, along / Math.max(cornerCurve(curveNow()).at(1, .5).u, .05)), tolerance, drag.lock);
      if (leg) Object.assign(drag, { moved: true, r: leg.r, lock: leg.lock });
      return true;
    },
    /** The handle let go: the size dragged to. */
    up(): boolean {
      if (!drag) return false;
      const done = drag;
      drag = null;
      if (done.moved) setLeg(done.r);
      return true;
    },
    get picked() { return picked; },
    unpick() { picked = null; },
    /** The picked corner's panel: its curve, its size and Make square. */
    panel(): string | null {
      if (!picked || !offered || !isOn(picked)) return null;
      const curve = curveNow(), r = legNow(), size = offered.size(curve, r);
      const pill = (key: string, label: string) => `<button type="button" data-corner-curve="${key}" aria-pressed="${key === curve}">${esc(label)}</button>`;
      const field = size.kind === 'range' ? `<label class="skp-field">Size (cm)<input type="number" inputmode="decimal" step="0.1" min="${size.min}" max="${size.max}" data-corner-size value="${r}"></label>`
        : `<div class="skp-chips">${size.values.map(v => `<button type="button" data-corner-leg="${v}" aria-pressed="${v === r}">${measureNumber(v)}</button>`).join('')}</div>`;
      return `<header class="skp-head"><b>${NAME[picked]} corner</b><button type="button" class="skp-x" data-corner-close aria-label="Close">×</button></header>`
        + (offered.curves.length > 1 ? `<p class="skp-label">Curve</p><div class="skp-chips">${offered.curves.map(c => pill(c.key, c.label)).join('')}</div>` : '')
        + `<div class="skp-fields">${field}</div><p class="skp-note">Every rounded corner is this size.</p>`
        + `<button type="button" class="skp-remove" data-corner-square>Make square</button>`;
    },
    /** The picked corner's place, for its panel. */
    rect(): SketchRect | null {
      const f = frame();
      if (!f || !picked) return null;
      const c = frameCorner(f, picked), r = legNow(), x = c.x + c.dx * r, y = c.y + c.dy * r;
      return { x0: Math.min(c.x, x), x1: Math.max(c.x, x), y0: Math.min(c.y, y), y1: Math.max(c.y, y) };
    },
    /** A click in the corner's panel: true when it was the panel's. */
    click(target: HTMLElement): boolean {
      if (!picked || !target.closest('[data-corner-close],[data-corner-curve],[data-corner-leg],[data-corner-square],[data-corner-size]')) return false;
      const curve = target.closest<HTMLElement>('[data-corner-curve]')?.dataset.cornerCurve, leg = target.closest<HTMLElement>('[data-corner-leg]')?.dataset.cornerLeg;
      if (target.closest('[data-corner-close]')) picked = null;
      else if (curve) setCurve(curve);
      else if (leg) setLeg(Number(leg));
      else if (target.closest('[data-corner-square]')) { const at = picked; picked = null; commit(withCorners({ ...corners(), [at]: undefined })); }
      return true;
    },
    /** A size typed in the corner's panel. */
    change(input: HTMLInputElement): boolean {
      if (input.dataset.cornerSize === undefined) return false;
      // Let go first, so the panel is written again with the size as kept.
      input.blur();
      if (Number.isFinite(Number(input.value))) setLeg(Number(input.value));
      return true;
    },
    /** What the status line adds while nothing is rounded yet. */
    hint: () => offered?.curves.length && frame() && !CARCASS_CORNERS.some(isOn) ? ' Draw a curve across a corner to round it.' : '',
  };
}
