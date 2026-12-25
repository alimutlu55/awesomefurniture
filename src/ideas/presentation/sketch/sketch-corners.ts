import type { CornerOffer } from '../../../furniture/application/commands/corner-commands';
import { resolveAlignment, type AlignTarget } from '../../../basics/domain/geometry/alignment';
import type { SketchDrawing } from '../../domain/sketch/sketch-panels';
import { boardOf, plinthOfDrawing } from '../../domain/sketch/sketch-panels';
import type { Recognition } from '../../domain/sketch/sketch-recognize';
import { frameCorner, type CornerFrame, type StrokePoint } from '../../domain/sketch/sketch-corner-stroke';
import type { InkCornerOffer } from '../../domain/sketch/ink/ink-read';
import type { SketchRect } from '../../../design/domain/sketch/sketch';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { cornerCurve } from '../../../basics/domain/geometry/corners';
import { CARCASS_CORNERS, cornerCurveOf, type CarcassCorner, type PieceCorners } from '../../../design/domain/wardrobe/shape/piece-corners';
import { measureNumber, unitSuffix } from '../../../kit/presentation/editor-format.js';

/**
 * Curved corners in Sketch. A corner is curved by drawing it curved (ink-read.ts: a
 * rounded outline, or a curve across a corner), or by tapping it: a tap on a frame corner picks it, and its panel (beside
 * the piece, as a board's) has the one option, Curved, and under it How curved: its size, within what the business
 * allows. A handle on a curved corner's curve also drags its size. Sketch's one curve is a circle's; every curved corner
 * is one size. Shown only where the business makes a curved corner, and never for a corner the piece cannot curve; the
 * drawing stays a tree of rectangular spaces, the corners kept beside it by frame corner (`SketchDrawing.corners`).
 */
export interface SketchCornerPorts {
  /** What the business lets this piece's corners be (corner-commands.ts cornerOffer). */
  offer(design: EditorDesign): CornerOffer;
  drawing(): SketchDrawing;
  /** The piece a drawing makes, as built, or null while it makes none. */
  designOf(drawing: SketchDrawing): EditorDesign | null;
  seen(): Recognition;
  commit(next: SketchDrawing): void;
  /** Where the sheet's controls are, to follow the How curved slider as it moves, and the sheet drawn again for it. */
  lifetime: { listen(target: EventTarget, type: string, handler: (e: Event) => void): void };
  root: EventTarget;
  redraw(): void;
}

const n = (v: number) => Math.round(v * 100) / 100;
const NAMES: Readonly<Record<CarcassCorner, string>> = { topLeft: 'Top left', topRight: 'Top right', bottomLeft: 'Bottom left', bottomRight: 'Bottom right' };

export function createSketchCorners({ offer, drawing, designOf, seen, commit, lifetime, root, redraw }: SketchCornerPorts) {
  let picked: CarcassCorner | null = null, offered: CornerOffer | null = null;
  let drag: { at: CarcassCorner; moved: boolean; lock: AlignTarget | null; r: number } | null = null;
  /** The size the How curved slider is at while it moves, shown before it is let go. */
  let sliding: number | null = null;

  // The slider followed as it moves: the corner and its size shown, kept only when let go (change).
  lifetime.listen(root, 'input', (e: Event) => {
    const input = e.target as HTMLInputElement | null;
    if (input?.dataset?.cornerSize === undefined || !Number.isFinite(Number(input.value))) return;
    // Caught on the round sizes (every 5 cm, the limit's ends) within a centimetre, as a drawn corner is.
    sliding = catchLeg(Number(input.value), 1)?.r ?? Number(input.value);
    const out = input.closest('label')?.querySelector('[data-corner-out]');
    if (out) out.textContent = `${measureNumber(sliding)}${unitSuffix()}`;
    redraw();
  });
  /** The frame the corners stand on: the drawing's own, or that of the one shown (a board being dragged moves it). */
  const frame = (d = drawing(), now = seen()): CornerFrame | null => {
    const b = now.box;
    return b && now.sketch ? { x0: b.x0, x1: b.x1, y1: b.y1, bottom: b.y0 + plinthOfDrawing(d), floor: b.y0 } : null;
  };
  const corners = (): PieceCorners | undefined => drawing().corners;
  const isOn = (at: CarcassCorner) => !!corners()?.[at];
  /** Sketch's one curve: a circle's, where the business makes one (else its first). A corner drawn or changed here takes it;
   * one set another way (a design spec's) keeps its own until then. */
  const sketchCurve = () => (offered?.curves.find(c => cornerCurve(c.key).circular) ?? offered?.curves[0])?.key ?? '';
  const curveNow = () => corners()?.curve ?? sketchCurve();
  const legNow = () => corners()?.r ?? offered?.start ?? 0;

  /** A rounded corner as SVG paths: the paper outside its curve, and its band (outer line, then inner line back). */
  function cornerPaths(f: CornerFrame, at: CarcassCorner, r: number, curve: string, t: number, px: number, cls: string): string {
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
  function catchLeg(raw: number, tolerance: number, lock: AlignTarget | null = null, given = offered, curve = curveNow()): { r: number; lock: AlignTarget | null; clamped: boolean; ends: [number, number] } | null {
    const size = given?.size(curve, raw);
    if (!size || size.disabled) return null;
    const ends: [number, number] = size.kind === 'range' ? [size.min, size.max] : [Math.min(...size.values), Math.max(...size.values)];
    const targets: AlignTarget[] = (size.kind === 'list' ? size.values
      : [ends[0], ends[1], ...Array.from({ length: Math.floor(ends[1] / 5) }, (_, i) => (i + 1) * 5).filter(v => v > ends[0] && v < ends[1])]).map(v => ({ v, label: measureNumber(v) }));
    const caught = resolveAlignment(raw, targets, { tolerance, lock, within: ends });
    const free = size.kind === 'list' ? targets.reduce((best, t) => Math.abs(t.v - raw) < Math.abs(best - raw) ? t.v : best, targets[0]!.v) : Math.min(ends[1], Math.max(ends[0], raw));
    // A range gives whole centimetres (its ends as they are); a list its own sizes.
    const whole = (v: number) => size.kind === 'list' ? v : Math.min(ends[1], Math.max(ends[0], Math.round(v)));
    return { r: whole(caught ? caught.v : free), lock: caught, clamped: raw < ends[0] - 1e-6 || raw > ends[1] + 1e-6, ends };
  }
  function withCorners(next: PieceCorners | undefined): SketchDrawing {
    const d = drawing();
    if (next && CARCASS_CORNERS.some(at => next[at])) return { ...d, corners: next };
    const { corners: _square, ...square } = d;
    return square;
  }
  function setLeg(r: number) { const now = corners(), leg = catchLeg(r, 0); if (now && leg) commit(withCorners({ ...now, curve: sketchCurve(), r: leg.r })); }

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
  function handle(at: CarcassCorner, r = legNow(), f = frame()): StrokePoint | null {
    if (!f || !r || !isOn(at)) return null;
    const c = frameCorner(f, at), mid = cornerCurve(curveNow()).at(r, .5);
    return { x: c.x + c.dx * mid.u, y: c.y + c.dy * mid.v };
  }

  return {
    /** The corners on the canvas at `px`: the rounded ones and a picked corner's handle, on `shown`, the drawing on the
     * sheet (while a board is dragged, the one being made, so the corners go with the top and the sides), and the piece it
     * makes. */
    render(shown: { readonly drawing: SketchDrawing; readonly seen: Recognition; readonly design: EditorDesign | null }, px: number): string {
      offered = shown.design ? offer(shown.design) : null;
      const f = frame(shown.drawing, shown.seen), out: string[] = [];
      if (!offered?.curves.length || !f) { picked = null; return out.join(''); }
      const t = boardOf(shown.drawing), now = shown.drawing.corners, r = drag?.moved ? drag.r : sliding ?? now?.r ?? legNow(), curve = now?.curve ?? curveNow();
      for (const at of CARCASS_CORNERS) if (now?.[at]) out.unshift(cornerPaths(f, at, r, curve, t, px, at === picked ? ' is-picked' : ''));
      // A picked corner's handle: on its curve, where it drags its size; on a square corner, at the corner.
      const square = picked && !isOn(picked) ? frameCorner(f, picked) : null, h = picked ? handle(picked, r, f) ?? (square && { x: square.x + square.dx * t / 2, y: square.y + square.dy * t / 2 }) : null;
      if (h) out.push(`<circle class="skc-handle" cx="${n(h.x)}" cy="${n(-h.y)}" r="${n(7 * px)}" stroke-width="${n(2 * px)}"/>`);
      return out.join('');
    },
    /** What a corner drawn with the pen may be on `next` (ink-read.ts: the drawing a stroke makes, a frame drawn in the
     * same stroke as its corners too), or null where corners are not curved. Every curved corner shares one size. */
    ink(next: SketchDrawing): InkCornerOffer | null {
      const design = designOf(next), given = design ? offer(design) : null;
      const curve = (given?.curves.find(c => cornerCurve(c.key).circular) ?? given?.curves[0])?.key;
      if (!given || !curve) return null;
      return { curve, size: raw => catchLeg(raw, 2, null, given, curve)?.r ?? null, blocked: at => given.blocked[at] ?? null };
    },
    /** `next` with its corners as curved as can be built at its size, when they are more than that (a side brought in). */
    fit(next: SketchDrawing): SketchDrawing {
      const now = next.corners, design = now?.r ? designOf(next) : null, size = design && offer(design).size(cornerCurveOf(design), now!.r!);
      if (!size || size.disabled) return next;
      const [least, most] = size.kind === 'range' ? [size.min, size.max] : [Math.min(...size.values), Math.max(...size.values)];
      return now!.r! <= most + 1e-6 || most < least ? next : { ...next, corners: { ...now, r: Math.max(least, size.kind === 'range' ? Math.floor(most) : most) } };
    },
    /** A curved corner just drawn: picked, so How curved is at hand. */
    pick(at: CarcassCorner) { if (isOn(at)) picked = at; },
    cancel() { drag = null; },
    /** A press on a picked corner's handle starts sizing it. */
    down(p: StrokePoint, reach: number): boolean {
      const h = picked ? handle(picked) : null;
      if (!picked || !h || Math.hypot(p.x - h.x, p.y - h.y) > reach) return false;
      drag = { at: picked, moved: false, lock: null, r: legNow() };
      return true;
    },
    /** A tap: on a curved corner's curve, or on a square corner the piece can curve, it picks the corner (again, lets it
     * go); elsewhere a picked corner is let go. */
    tap(p: StrokePoint, reach: number): boolean {
      const f = frame(), at = cornerNear(p, reach) ?? (f && offered?.curves.length ? CARCASS_CORNERS.find(c => {
        const k = frameCorner(f, c);
        return !isOn(c) && !offered!.blocked[c] && Math.hypot(p.x - k.x, p.y - k.y) <= reach;
      }) ?? null : null);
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
    /** The picked corner's panel: the one option, Curved, and under it How curved (its size). */
    panel(): string | null {
      if (!picked || !offered) return null;
      const on = isOn(picked), r = legNow(), size = offered.size(curveNow(), r);
      // How curved the corner is: its size, on a slider within what the business allows (or its list of sizes).
      const field = size.kind === 'range'
        ? `<label class="skp-curved"><span>How curved <output data-corner-out>${measureNumber(r)}${unitSuffix()}</output></span>`
          + `<input type="range" min="${size.min}" max="${size.max}" step="1" value="${r}" data-corner-size aria-label="How curved, in centimetres"></label>`
        : `<p class="skp-label">How curved</p><div class="skp-chips">${size.values.map(v => `<button type="button" data-corner-leg="${v}" aria-pressed="${v === r}">${measureNumber(v)} cm</button>`).join('')}</div>`;
      return `<header class="skp-head"><b>${NAMES[picked]} corner</b><button type="button" class="skp-x" data-corner-close aria-label="Close">×</button></header>`
        + `<div class="skp-chips"><button type="button" data-corner-curved aria-pressed="${on}">Curved</button></div>`
        + (on ? `${field}<p class="skp-note">Every curved corner is this size.</p>` : '');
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
      if (!picked || !target.closest('[data-corner-close],[data-corner-leg],[data-corner-curved],[data-corner-size]')) return false;
      const leg = target.closest<HTMLElement>('[data-corner-leg]')?.dataset.cornerLeg;
      if (target.closest('[data-corner-close]')) picked = null;
      else if (leg) setLeg(Number(leg));
      // Curved, pressed: the corner curved at the size the others have (the workshop's usual size for the first); again, square.
      else if (target.closest('[data-corner-curved]')) {
        const start = catchLeg(legNow(), 0, null, offered, sketchCurve())?.r;
        if (isOn(picked)) commit(withCorners({ ...corners(), [picked]: undefined }));
        else if (start !== undefined) commit(withCorners({ ...corners(), curve: sketchCurve(), r: start, [picked]: true }));
      }
      return true;
    },
    /** A size typed in the corner's panel. */
    change(input: HTMLInputElement): boolean {
      if (input.dataset.cornerSize === undefined) return false;
      sliding = null;
      // Let go first, so the panel is written again with the size as kept.
      input.blur();
      if (Number.isFinite(Number(input.value))) setLeg(catchLeg(Number(input.value), 1)?.r ?? Number(input.value));
      return true;
    },
  };
}
