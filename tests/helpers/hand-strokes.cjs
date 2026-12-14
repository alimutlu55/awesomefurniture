// Strokes as a hand makes them on a screen, for Sketch's tests and browser checks (docs/sketch.md#drawing-freely). Not
// tidy polylines with a little noise: a hand moves leg by leg, each leg a smooth move that speeds up and slows down
// (minimum jerk), the next leg begun before the last one ends when it draws quickly, so corners round themselves; the
// screen samples it 60 times a second, so a quick stroke is a handful of points far apart and a slow one many close
// together; the line leans, bows (a thumb turns about its joint), drifts, and often begins and ends with a small hook.
// Screen pixels, y down.

/** A seeded random source: `rnd()` in 0..1, `rnd.pm(a)` in -a..a. */
function random(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  rnd.pm = a => (rnd() * 2 - 1) * a;
  return rnd;
}

const PACES = { slow: 320, steady: 750, quick: 1500, dash: 2600 };

/**
 * The points a screen reports for a hand drawing through `waypoints`.
 * - `pace`: 'slow' | 'steady' | 'quick' | 'dash', or pixels a second.
 * - `flow` (0..0.8): how far into a leg the next one begins. 0 stops at every corner (sharp, points bunched there);
 *   0.5 runs through (the corner rounds itself).
 * - `wobble`: drift off the line, pixels. `lean`: the whole stroke turned, degrees. `bow`: each leg bowed, a share of its
 *   length. `hook`: a small tick at each end, pixels. `hz`: samples a second (60 a finger, 125 a mouse).
 */
function hand(waypoints, options = {}) {
  const { seed = 1, pace = 'steady', flow = .12, wobble = 1.6, lean = 0, bow = 0, hook = 0, hz = 60 } = options;
  const rnd = random(seed), speed = typeof pace === 'number' ? pace : PACES[pace];
  let pts = waypoints.map(p => ({ x: p.x, y: p.y, flow: p.flow }));
  if (lean) {
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length, a = lean * Math.PI / 180;
    pts = pts.map(p => ({ ...p, x: cx + (p.x - cx) * Math.cos(a) - (p.y - cy) * Math.sin(a), y: cy + (p.x - cx) * Math.sin(a) + (p.y - cy) * Math.cos(a) }));
  }
  if (bow) {
    const bowed = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len > 40) bowed.push({ x: (a.x + b.x) / 2 - (b.y - a.y) / len * bow * len, y: (a.y + b.y) / 2 + (b.x - a.x) / len * bow * len, flow: .75 });
      bowed.push(b);
    }
    pts = bowed;
  }
  if (hook) {
    const first = pts[0], last = pts.at(-1), a0 = rnd() * 2 * Math.PI, a1 = rnd() * 2 * Math.PI;
    pts = [{ x: first.x + Math.cos(a0) * hook, y: first.y + Math.sin(a0) * hook }, { ...first, flow: .5 }, ...pts.slice(1, -1), { ...last, flow: .5 },
      { x: last.x + Math.cos(a1) * hook * .8, y: last.y + Math.sin(a1) * hook * .8 }];
  }
  // Legs: each a minimum-jerk move, begun `flow` of the way before the last one ends.
  const legs = [];
  let begin = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) continue;
    const time = Math.max(.07, len / speed * (.85 + rnd() * .3));
    const lead = legs.length ? Math.min(.8, Math.max(0, a.flow ?? flow)) * Math.min(time, legs.at(-1).time) : 0;
    begin -= lead;
    legs.push({ dx: b.x - a.x, dy: b.y - a.y, begin, time });
    begin += time;
  }
  const total = begin, ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u);
  const phase = [rnd() * 7, rnd() * 7, rnd() * 7, rnd() * 7], rate = [2.1 + rnd() * 1.6, 4.3 + rnd() * 2, 1.7 + rnd() * 1.5, 3.9 + rnd() * 2];
  const at = t => {
    let x = pts[0].x, y = pts[0].y;
    for (const leg of legs) { const k = ease((t - leg.begin) / leg.time); x += leg.dx * k; y += leg.dy * k; }
    x += wobble * (.7 * Math.sin(phase[0] + rate[0] * t * 2 * Math.PI) + .3 * Math.sin(phase[1] + rate[1] * t * 2 * Math.PI));
    y += wobble * (.7 * Math.sin(phase[2] + rate[2] * t * 2 * Math.PI) + .3 * Math.sin(phase[3] + rate[3] * t * 2 * Math.PI));
    return { x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2, t: Math.round(t * 1000) };
  };
  const out = [];
  for (let t = rnd() / hz; t < total; t += 1 / hz) out.push(at(t));
  out.push(at(total));
  return out.filter((p, i) => !i || p.x !== out[i - 1].x || p.y !== out[i - 1].y);
}

/** Waypoints round a quarter turn of radius `r` from `from` to `to`, bulging to `corner` (run through, not stopped at). */
function quarter(corner, from, to, steps = 5) {
  const c = { x: from.x + to.x - corner.x, y: from.y + to.y - corner.y }, out = [];
  for (let k = 1; k < steps; k++) {
    const a = k / steps * Math.PI / 2;
    out.push({ x: c.x + (from.x - c.x) * Math.cos(a) + (to.x - c.x) * Math.sin(a), y: c.y + (from.y - c.y) * Math.cos(a) + (to.y - c.y) * Math.sin(a), flow: .8 });
  }
  return out;
}

/**
 * Waypoints of a piece's outline, as people draw one: from the bottom left up, across and down (`open`: stops there, a ∩;
 * otherwise along the bottom back to the start). `r`: corner radii in pixels, `{ tl, tr, br, bl }` (0 or absent: a
 * corner turned as a hand turns one). `sloppy`: how far each corner strays, a share of the smaller side. `gap`: how far
 * short of (+) or past (-) the start a closed outline ends, pixels. Screen pixels, y down: `top` is above `bottom`.
 */
function outline(box, options = {}) {
  const { left, right, top, bottom } = box, { open = false, r = {}, sloppy = 0, gap = 0, seed = 1, reverse = false, startAt = 0 } = options;
  const rnd = random(seed + 77), s = sloppy * Math.min(right - left, bottom - top), j = () => rnd.pm(s);
  const corner = (x, y, radius, before, after) => {
    const c = { x: x + j(), y: y + j() };
    if (!radius) return [c];
    const from = { x: c.x + before.x * radius, y: c.y + before.y * radius }, to = { x: c.x + after.x * radius, y: c.y + after.y * radius };
    return [{ ...from, flow: .8 }, ...quarter(c, from, to), { ...to, flow: .8 }];
  };
  const U = { x: 0, y: -1 }, D = { x: 0, y: 1 }, L = { x: -1, y: 0 }, R = { x: 1, y: 0 };
  const start = { x: left + j(), y: bottom + j() - (open ? 0 : r.bl || 0) };
  let pts = [start, ...corner(left, top, r.tl, D, R), ...corner(right, top, r.tr, L, D)];
  if (open) pts.push({ x: right + j(), y: bottom + j() });
  else {
    pts.push(...corner(right, bottom, r.br, U, L));
    // Back to where it began: round the last corner when it is a curved one, else along the bottom to the start.
    if (r.bl) pts.push(...corner(left, bottom, r.bl, R, U), { x: start.x, y: start.y - gap });
    else pts.push({ x: left + gap, y: bottom + j() });
  }
  if (!open && startAt) {
    // Begun part of the way along the first side and carried on round to there.
    const a = pts[0], b = pts[1], mid = { x: a.x + (b.x - a.x) * startAt, y: a.y + (b.y - a.y) * startAt };
    pts = [mid, ...pts.slice(1), { ...a, flow: .3 }, { x: mid.x + j(), y: mid.y + gap }];
  }
  return reverse ? pts.reverse() : pts;
}

/** A round outline (a circle or an oval) through `n` waypoints, run through. */
function oval(cx, cy, rx, ry, options = {}) {
  const { n = 14, from = -Math.PI / 2, turns = 1.03, clockwise = true } = options;
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = from + (clockwise ? 1 : -1) * k / n * turns * 2 * Math.PI;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), flow: .8 };
  });
}

/** A scratch-out over (x, y): back and forth `passes` times, `w` wide. */
function scratch(x, y, w, options = {}) {
  const { passes = 6, drift = 5, seed = 1, upright = false } = options, rnd = random(seed + 5);
  return Array.from({ length: passes + 1 }, (_, k) => {
    const along = (k % 2 ? 1 : -1) * w / 2 * (.8 + rnd() * .4), across = (k / passes - .5) * drift * 2 + rnd.pm(2);
    return upright ? { x: x + across, y: y + along, flow: .45 } : { x: x + along, y: y + across, flow: .45 };
  });
}

module.exports = { hand, outline, oval, quarter, scratch, random, PACES };
