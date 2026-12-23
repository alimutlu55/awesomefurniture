import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import type { Operation } from '../../build/domain/drawings/operation';
import { leafSwing, pullOutReach } from '../../build/domain/drawings/leaf-swing';
import { local } from '../../basics/domain/drawings/plan-point';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { hasTrait } from '../../design/domain/wardrobe/fittings';
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { isDrawerBoxFitting } from '../../catalogue/domain/make/board-values';
import { isKitchen } from '../../design/domain/furniture/furniture-traits';
import { line } from '../../basics/domain/drawings/drawing';
import { piecefronts, type Front } from '../../furniture/domain/drawings/fronts';
import { topAt } from './piece-front';
import { cornerFaceWidths } from '../../furniture/domain/boards/corner-widths';

import type { StudioContext } from '../../catalogue/domain/studio-context';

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
