import type { CornerOffer } from '../../application/commands/corner-commands';
import { resolveAlignment, type AlignTarget } from '../../domain/geometry/alignment';
import type { SketchDrawing } from '../../domain/sketch/sketch-panels';
import { boardOf, plinthOfDrawing } from '../../domain/sketch/sketch-panels';
import type { Recognition } from '../../domain/sketch/sketch-recognize';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { cornerCurve } from '../../domain/wardrobe/shape/corners';
import { CARCASS_CORNERS, DEFAULT_CORNER_CM, type CarcassCorner, type PieceCorners } from '../../domain/wardrobe/shape/piece-corners';
import { esc, measureNumber } from '../editor/editor-format.js';

/**
 * Rounded corners in Sketch (docs/rounded-corners.md, D13): one control for the piece (Square, each curve the business
 * makes, and a size), a tap on a frame corner to pick it and turn it on or off, and a handle on a picked rounded corner
 * that drags its size, caught by `resolveAlignment` on the size the business allows. The canvas draws each rounded corner
 * as a path (`Q` for a parabola, `A` for a round): the boards up to its legs, the band and its inner line. Shown only
 * where the business makes a rounded corner (`offer.curves`); the drawing stays a tree of rectangular spaces, the corners
 * kept beside it by frame corner (`SketchDrawing.corners`).
 */
export interface SketchCornerPorts {
  readonly lifetime: { listen(target: EventTarget, type: string, fn: (e: Event) => void): void };
  /** The control's place in the sheet's header. */
  readonly box: HTMLElement;
  /** What the business lets this piece's corners be (corner-commands.ts cornerOffer). */
  offer(design: EditorDesign): CornerOffer;
  drawing(): SketchDrawing;
  seen(): Recognition;
  commit(next: SketchDrawing): void;
  say(message: string, bad?: boolean): void;
  /** Draw the sheet again (what is picked changed, the drawing did not). */
  redraw(): void;
}

const n = (v: number) => Math.round(v * 100) / 100;
type Pt = { x: number; y: number };
/** Each frame corner: the side it is on, and whether it is at the top. */
const PLACE: Readonly<Record<CarcassCorner, { left: boolean; top: boolean }>> = {
  topLeft: { left: true, top: true }, topRight: { left: false, top: true }, bottomLeft: { left: true, top: false }, bottomRight: { left: false, top: false },
};
const NAME: Readonly<Record<CarcassCorner, string>> = { topLeft: 'Top left', topRight: 'Top right', bottomLeft: 'Bottom left', bottomRight: 'Bottom right' };

export function createSketchCorners({ lifetime, box, offer, drawing, seen, commit, say, redraw }: SketchCornerPorts) {
  let picked: CarcassCorner | null = null, drag: { at: CarcassCorner; moved: boolean; lock: AlignTarget | null; r: number } | null = null;
  let offered: CornerOffer | null = null, markup = '';

  /** The outer corner of the frame at `at`, and the directions into the piece from it (world cm, y up). */
  function corner(at: CarcassCorner): { c: Pt; dx: number; dy: number } | null {
    const b = seen().box;
    if (!b) return null;
    const p = PLACE[at], bottom = b.y0 + plinthOfDrawing(drawing());
    return { c: { x: p.left ? b.x0 : b.x1, y: p.top ? b.y1 : bottom }, dx: p.left ? 1 : -1, dy: p.top ? -1 : 1 };
  }
  const corners = (): PieceCorners | undefined => drawing().corners;
  const isOn = (at: CarcassCorner) => !!corners()?.[at];

  /** A rounded corner as SVG paths: the paper outside its curve, and its band (outer line, then inner line back). */
  function cornerPaths(at: CarcassCorner, r: number, curve: string, t: number, px: number, chosen: boolean): string {
    const k = corner(at);
    if (!k) return '';
    const { c, dx, dy } = k, s = (q: Pt) => `${n(q.x)} ${n(-q.y)}`;
    const P = (u: number, v: number): Pt => ({ x: c.x + dx * u, y: c.y + dy * v });
    const round = cornerCurve(curve).circular;
    // From the side's end to the top's (or base's) end, bulging to the corner.
    const turn = (from: Pt, to: Pt, control: Pt, radius: number) => {
      if (!round) return `Q${s(control)} ${s(to)}`;
      const o = P(r, r), cross = (from.x - o.x) * -(to.y - o.y) - -(from.y - o.y) * (to.x - o.x);
      return `A${n(radius)} ${n(radius)} 0 0 ${cross > 0 ? 1 : 0} ${s(to)}`;
    };
    const a = P(0, r), b = P(r, 0), ai = P(t, r), bi = P(r, t);
    const cut = `<path class="skc-corner-cut" stroke-width="${n(3 * px)}" d="M${s(a)}${turn(a, b, c, r)}L${s(c)}Z"/>`;
    const band = `<path class="skc-panel is-corner${chosen ? ' is-picked' : ''}" stroke-width="${n(px)}" d="M${s(a)}${turn(a, b, c, r)}L${s(bi)}${turn(bi, ai, P(t, t), r - t)}Z"/>`;
    return cut + band;
  }

  /** The control: Square and each curve offered, the size, and the picked corner's own switch. */
  function control(design: EditorDesign | null): string {
    offered = design ? offer(design) : null;
    if (!offered?.curves.length || !seen().sketch) return '';
    const now = corners(), curve = now?.curve ?? offered.curves[0]!.key, rounded = !!now && CARCASS_CORNERS.some(at => now[at]);
    const pill = (key: string, label: string, on: boolean) => `<button type="button" class="sk-corner-pill" data-corner-curve="${key}" aria-pressed="${on}">${esc(label)}</button>`;
    const pills = pill('', 'Square', !rounded) + offered.curves.map(c => pill(c.key, c.label, rounded && c.key === curve)).join('');
    const size = rounded ? offered.size(curve, now!.r ?? DEFAULT_CORNER_CM) : null;
    const field = size && size.kind === 'range' && !size.disabled
      ? `<label class="sk-corner-size"><span>Size</span><input type="number" inputmode="decimal" step="0.1" min="${size.min}" max="${size.max}" value="${now!.r ?? DEFAULT_CORNER_CM}" data-corner-size title="${esc(size.title)}"></label>`
      : size && size.kind === 'list' ? size.values.map(v => pill(`size:${v}`, measureNumber(v), v === now!.r)).join('') : '';
    // A corner picked: the row is that corner's own switch, in the same place, so nothing moves under the finger.
    if (picked) return `<span class="sk-corner-label">${NAME[picked]}</span>`
      + `<button type="button" class="sk-corner-pill" data-corner-toggle="on" aria-pressed="${isOn(picked)}">Rounded</button>`
      + `<button type="button" class="sk-corner-pill" data-corner-toggle="off" aria-pressed="${!isOn(picked)}">Square</button>`
      + `<button type="button" class="sk-corner-pill" data-corner-done>All corners</button>`;
    return `<span class="sk-corner-label">Corners</span>${pills}${field}`;
  }

  /** Every corner that can be rounded, rounded to `curve`; the size kept within what it allows. Square takes them off. */
  function choose(curve: string) {
    const d = drawing();
    if (!curve) { const { corners: _gone, ...square } = d; picked = null; commit(square); return; }
    const ok = CARCASS_CORNERS.filter(at => !offered?.blocked[at]), r = clampSize(curve, corners()?.r ?? DEFAULT_CORNER_CM);
    const wanted = corners() && CARCASS_CORNERS.some(at => corners()![at]) ? CARCASS_CORNERS.filter(at => corners()![at]) : ok;
    if (!ok.length) { say(offered?.blocked.topLeft ?? 'This piece cannot round its corners.'); return; }
    commit({ ...d, corners: { r, curve, ...Object.fromEntries(wanted.filter(at => ok.includes(at)).map(at => [at, true])) } });
    const kept = CARCASS_CORNERS.find(at => !ok.includes(at));
    if (kept) say(`${NAME[kept]} stays square: ${offered!.blocked[kept]}`, false);
  }
  function clampSize(curve: string, r: number): number {
    const size = offered?.size(curve, r);
    if (!size || size.disabled) return r;
    if (size.kind === 'list') return size.values.reduce((best, v) => Math.abs(v - r) < Math.abs(best - r) ? v : best, size.values[0] ?? r);
    return Math.min(size.max, Math.max(size.min, r));
  }
  function setSize(r: number) {
    const now = corners();
    if (!now) return;
    commit({ ...drawing(), corners: { ...now, r: clampSize(now.curve ?? '', r) } });
  }
  /** The picked corner turned on or off. */
  function toggle(at: CarcassCorner) {
    const now = corners(), curve = now?.curve ?? offered?.curves[0]?.key;
    if (!curve) return;
    if (!isOn(at) && offered?.blocked[at]) { say(offered.blocked[at]!); return; }
    const next: PieceCorners = { r: now?.r ?? clampSize(curve, DEFAULT_CORNER_CM), curve, ...now, [at]: isOn(at) ? undefined : true };
    const d = drawing();
    if (CARCASS_CORNERS.some(k => next[k])) commit({ ...d, corners: next });
    else { const { corners: _gone, ...square } = d; commit(square); }
  }

  /** When a frame corner was last tapped: the click a touch makes after it is dropped (as the sheet's panel does). */
  let tapped = -Infinity;
  lifetime.listen(box, 'click', (e: Event) => {
    if ((e as MouseEvent).detail && performance.now() - tapped < 500) return;
    const target = e.target as HTMLElement, pill = target.closest<HTMLElement>('[data-corner-curve]');
    if (pill) {
      const key = pill.dataset.cornerCurve ?? '';
      if (key.startsWith('size:')) setSize(Number(key.slice(5))); else choose(key);
      return;
    }
    const toggleTo = target.closest<HTMLElement>('[data-corner-toggle]')?.dataset.cornerToggle;
    if (toggleTo && picked && (toggleTo === 'on') !== isOn(picked)) toggle(picked);
    if (target.closest('[data-corner-done]')) { picked = null; redraw(); }
  });
  lifetime.listen(box, 'change', (e: Event) => {
    const input = e.target as HTMLInputElement;
    if (input.dataset.cornerSize !== undefined && Number.isFinite(Number(input.value))) setSize(Number(input.value));
  });

  /** The frame corner within `reach` of `p`, or within a rounded corner's band. */
  function cornerNear(p: Pt, reach: number): CarcassCorner | null {
    if (!offered?.curves.length) return null;
    const r = corners()?.r ?? 0;
    for (const at of CARCASS_CORNERS) {
      const k = corner(at);
      if (k && Math.hypot(p.x - k.c.x, p.y - k.c.y) <= Math.max(reach, isOn(at) ? r * .7 : 0)) return at;
    }
    return null;
  }
  /** Where the picked corner's handle stands: the middle of its curve. */
  function handle(at: CarcassCorner, r = corners()?.r): Pt | null {
    const k = corner(at), now = corners();
    if (!k || !now || !r || !isOn(at)) return null;
    const mid = cornerCurve(now.curve ?? '').at(r, .5);
    return { x: k.c.x + k.dx * mid.u, y: k.c.y + k.dy * mid.v };
  }

  return {
    /** The control drawn for `design` (the piece the drawing makes), and the corners' canvas markup at `px`. */
    render(design: EditorDesign | null, px: number): string {
      const next = control(design);
      box.hidden = !next;
      if (next !== markup) { box.innerHTML = next; markup = next; }
      const now = corners();
      if (!now || !offered?.curves.length || !seen().sketch) return '';
      const t = boardOf(drawing()), r = drag?.moved ? drag.r : now.r ?? DEFAULT_CORNER_CM;
      const paths = CARCASS_CORNERS.filter(isOn).map(at => cornerPaths(at, r, now.curve ?? '', t, px, at === picked)).join('');
      const h = picked ? handle(picked, r) : null;
      return paths + (h ? `<circle class="skc-handle" cx="${n(h.x)}" cy="${n(-h.y)}" r="${n(7 * px)}" stroke-width="${n(2 * px)}"/>` : '');
    },
    /** A press: on a frame corner it is the corners' (a tap picks it, a drag from its handle sizes it). */
    down(p: Pt, reach: number): boolean {
      const h = picked ? handle(picked) : null;
      if (picked && h && Math.hypot(p.x - h.x, p.y - h.y) <= reach) { drag = { at: picked, moved: false, lock: null, r: corners()?.r ?? 0 }; return true; }
      const at = cornerNear(p, reach);
      if (!at) { picked = null; return false; }
      drag = { at, moved: false, lock: null, r: corners()?.r ?? 0 };
      return true;
    },
    /** A drag from a picked rounded corner's handle: its size along the diagonal, caught on what the business allows. */
    move(p: Pt, tolerance: number): boolean {
      if (!drag) return false;
      const now = corners(), k = corner(drag.at);
      if (drag.at !== picked || !now?.r || !k || !isOn(drag.at)) return true;
      const along = ((p.x - k.c.x) * k.dx + (p.y - k.c.y) * k.dy) / 2, mid = cornerCurve(now.curve ?? '').at(1, .5).u;
      const raw = Math.max(0, along / Math.max(mid, .05)), size = offered?.size(now.curve ?? '', raw);
      if (!size || size.disabled) return true;
      const ends: [number, number] = size.kind === 'range' ? [size.min, size.max] : [Math.min(...size.values), Math.max(...size.values)];
      const targets: AlignTarget[] = size.kind === 'list' ? size.values.map(v => ({ v, label: measureNumber(v) }))
        : [ends[0], ends[1], ...Array.from({ length: Math.floor(ends[1] / 5) }, (_, i) => (i + 1) * 5).filter(v => v > ends[0] && v < ends[1])].map(v => ({ v, label: measureNumber(v) }));
      const caught = resolveAlignment(raw, targets, { tolerance, lock: drag.lock, within: ends });
      drag.lock = caught;
      drag.moved = true;
      drag.r = Math.round((caught ? caught.v : Math.min(ends[1], Math.max(ends[0], raw))) * 10) / 10;
      return true;
    },
    /** The press let go: a tap picks the corner (or lets it go), a drag commits the size. The sheet renders after it. */
    up(): boolean {
      if (!drag) return false;
      const done = drag;
      drag = null;
      if (done.moved) { setSize(done.r); return true; }
      picked = picked === done.at ? null : done.at;
      tapped = performance.now();
      return true;
    },
    /** The size while a handle is dragged, for the canvas. */
    get dragging() { return drag?.moved ? drag.r : null; },
  };
}
