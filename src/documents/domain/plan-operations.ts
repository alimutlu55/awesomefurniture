import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { hasTrait } from '../../design/domain/wardrobe/fittings';
import { backFaceOf, wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { isDrawerBoxFitting } from '../../catalogue/domain/make/board-values';
import { drawerExtension, pullOutSlides } from '../../furniture/domain/wardrobe/drawer-runners';
import { isKitchen } from '../../design/domain/furniture/furniture-traits';
import { type Item, type P, line } from '../../basics/domain/drawings/drawing';
import { piecefronts, type Front } from '../../furniture/domain/drawings/fronts';
import { resolveHinge } from '../../furniture/domain/wardrobe/hinges';
import { isPane } from '../../catalogue/domain/materials/substrate';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { local } from './plan-symbols';
import { topAt } from './piece-front';
import type { PlacedPiece } from '../../layout/domain/room-pieces';
import { cornerFaceWidths } from '../../furniture/domain/boards/corner-widths';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** An arc from the closed position to `degrees` open, sampled every 5 degrees (and at its end); the same polyline reaches
 * SVG and vector PDF. Past 90 degrees it swings back behind the hinge. */
export function swingArc(at: (s: number, t: number) => P, hinge: number, front: number, radius: number, sign: 1 | -1, degrees: number): P[] {
  const steps = [...Array.from({ length: Math.floor(degrees / 5) + 1 }, (_, i) => i * 5), ...(degrees % 5 ? [degrees] : [])];
  return steps.map(deg => {
    const a = deg * Math.PI / 180;
    return at(hinge + sign * radius * Math.cos(a), front + radius * Math.sin(a));
  });
}
/** A quarter circle (a room door's swing). */
export const quarterArc = (at: (s: number, t: number) => P, hinge: number, front: number, radius: number, sign: 1 | -1) => swingArc(at, hinge, front, radius, sign, 90);

/** The hinge a front hangs on where its piece stands, and with it how far it opens (resolveHinge). */
export const leafHinge = (studioCtx: StudioContext, p: Pick<PlacedPiece, 'design' | 'sides'>, f: Front) =>
  resolveHinge(studioCtx, f, p.design, f.glass ?? isPane(studioCtx, resolveMaterials(p.design).frontDecorId), p.sides);
/** A hinged front's swing in plan: from its hinge edge, as far as it opens there, in drawing millimetres. */
export function leafSwing(studioCtx: StudioContext, p: PlacedPiece, f: Front) {
  const d = p.design, at = (s: number, t: number) => local(p, s - d.w / 2, t + d.d / 2), right = f.hinge === 'right', hingeX = right ? f.x1 : f.x0;
  // An appliance's door opens on the appliance's own hinges: drawn square.
  const angle = f.label ? 90 : leafHinge(studioCtx, p, f).angle;
  const arc = swingArc(at, hingeX, 0, f.x1 - f.x0, right ? -1 : 1, angle), pivot = at(hingeX, 0);
  /** What it has swept once it is `degrees` open. */
  const swept = (degrees: number): readonly P[] => [pivot, ...swingArc(at, hingeX, 0, f.x1 - f.x0, right ? -1 : 1, degrees)];
  return { pivot, arc, angle, swept, points: [pivot, ...arc] as readonly P[] };
}

/** How far what pulls out of a piece comes out when it is wholly open: as far as its runners do, the piece's drawer runners
 * under a box, or a set's own slides. */
export function pullOutReach(studioCtx: StudioContext, d: PlacedPiece['design'], onBox: boolean): number {
  const slides = pullOutSlides(studioCtx, d, onBox);
  return drawerExtension(slides, d.d, backFaceOf(studioCtx, d)) * slides.opens;
}

/** An opening's swept footprint in drawing millimetres, used for both drawing and clash checks. */
export interface Operation { readonly points: readonly P[]; readonly items: readonly Item[]; readonly bottom: number; readonly top: number }

export function pieceOperations(studioCtx: StudioContext, p: PlacedPiece, pieces: readonly PlacedPiece[] = [p]): Operation[] {
  if (p.fixture) return [];
  const d = p.design, at = (s: number, t: number) => local(p, s - d.w / 2, t + d.d / 2);
  const out: Operation[] = [], seen = new Set<string>();
  let bottom = p.y, top = p.y + d.h, visible = true;
  // A hinged front swings as far as its hinge opens: past square for a 110° hinge, back flat for a 170° one.
  const side = (studioCtx: StudioContext, f: Front) => {
    const { pivot, arc, points } = leafSwing(studioCtx, p, f);
    out.push({ points, bottom, top, items: visible ? [line(pivot, arc.at(-1)!, 'swing'), { kind: 'line', stroke: 'swing', points: arc }] : [] });
  };
  const pullsOut = (onBox: boolean) => pullOutReach(studioCtx, d, onBox);
  const extend = (x0: number, x1: number, reach: number) => {
    if (reach <= 0) return;
    const points = [at(x0, 0), at(x1, 0), at(x1, reach), at(x0, reach)];
    out.push({ points, bottom, top, items: visible ? [{ kind: 'line', points, closed: true, stroke: 'swing' }] : [] });
  };
  for (const f of piecefronts(studioCtx, d, cornerFaceWidths(studioCtx, p, pieces)).fronts) {
    const key = [f.opens, f.x0, f.x1, f.hinge, f.opens === 'down' ? f.y1 - f.y0 : ''].join(':');
    visible = !seen.has(key);
    seen.add(key);
    bottom = p.y + f.y0; top = p.y + Math.min(f.y1, Math.max(topAt(studioCtx, d, f.x0), topAt(studioCtx, d, f.x1)));
    if (f.opens === 'side') side(studioCtx, f);
    else if (f.opens === 'pull') extend(f.x0, f.x1, f.pullsOut ?? pullsOut(f.drawerBox !== false));
    else if (f.opens === 'down') extend(f.x0, f.x1, f.y1 - f.y0);
  }
  // Wardrobe pull-outs have no external kitchen front; their bay layout supplies their real width.
  if (!isKitchen(d)) {
    const geometry = createWardrobeGeometry(studioCtx, () => ({ ...d, sel: 0, item: -1, divider: -1, space: null }));
    const stock = wardrobePanelThickness(studioCtx, d);
    let left = stock;
    geometry.widths().forEach((width, i) => {
      geometry.computeLayout(i).forEach((pos, j) => {
        if (!hasTrait(d.secs[i]![j]!.k, 'pullout')) return;
        const x0 = left + pos.off, x1 = x0 + pos.w, key = x0 + ':' + x1;
        if (seen.has(key)) return;
        seen.add(key);
        visible = true; bottom = p.y + pos.y0; top = p.y + pos.y1;
        extend(x0, x1, pullsOut(isDrawerBoxFitting(d.secs[i]![j]!.k)));
      });
      left += width + stock;
    });
  }
  return out;
}
