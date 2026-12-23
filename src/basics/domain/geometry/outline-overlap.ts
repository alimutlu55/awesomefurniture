import type { P } from '../drawings/drawing';

/** Where two flat outlines lie over each other, seen from the front. Pure; any unit. */
type Face = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };

export const rectangle = (b: Face): readonly P[] => [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }];
export const signedArea = (q: readonly P[]) => q.reduce((s, p, i) => { const r = q[(i + 1) % q.length]!; return s + p.x * r.y - r.x * p.y; }, 0) / 2;
const anticlockwise = (q: readonly P[]) => signedArea(q) < 0 ? [...q].reverse() : [...q];
/** The part of `subject` inside `clipper`, which is convex. */
export function common(subject: readonly P[], clipper: readonly P[]): P[] {
  let out = anticlockwise(subject);
  const c = anticlockwise(clipper);
  for (let i = 0; i < c.length && out.length; i++) {
    const a = c[i]!, b = c[(i + 1) % c.length]!, side = (p: P) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    const input = out;
    out = [];
    input.forEach((p, k) => {
      const q = input[(k + 1) % input.length]!, sp = side(p), sq = side(q);
      const cut = () => { const t = sp / (sp - sq); out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); };
      if (sq >= -1e-9) { if (sp < -1e-9) cut(); out.push(q); } else if (sp >= -1e-9) cut();
    });
  }
  return out;
}
