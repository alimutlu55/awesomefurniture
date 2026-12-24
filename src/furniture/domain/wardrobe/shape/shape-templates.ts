import { bayWeights } from '../../../../design/domain/wardrobe/bays';
import type { ShapePoint, ShapeTemplateId, WardrobeShape } from '../../../../design/domain/wardrobe/shape/outline';
import { DEFAULT_BOARD_MM } from '../../../../design/domain/make/board-stock';
import { MIN_OUTER_HEIGHT, partitionPositions, shapeProblems } from './wardrobe-shape';
import type { StudioContext } from '../../../../catalogue/domain/studio-context';

const DEFAULT_THICKNESS = DEFAULT_BOARD_MM / 10;

/** A template is only a starting skeleton in the shared shape model. Adding a
 * template means adding one entry here; geometry and rendering need no changes. */
export interface ShapeTemplate {
  id: ShapeTemplateId;
  name: string;
  /** What a new wardrobe of it is called, where the shape's own name does not say it. */
  asPiece?: string;
  description: string;
  /** Where it goes, in two or three words: under its name on a card. */
  note: string;
  /** Proposed starting sections. Weights are relative, as in the editor design. */
  create(size: { w: number; h: number; maxN: number; thickness?: number | undefined; studioCtx: StudioContext }): { shape: WardrobeShape; n: number; wt: number[] };
}

const r = (v: number) => Math.round(v * 10) / 10;
/** Weights that put partition k's left face at the given x positions. */
export function weightsFor(w: number, cuts: number[], thickness = DEFAULT_THICKNESS): number[] {
  const edges = [thickness, ...cuts.flatMap(x => [x, x + thickness]), w - thickness], wt: number[] = [];
  for (let i = 0; i < edges.length; i += 2) wt.push(r(edges[i + 1]! - edges[i]!));
  return wt;
}

export const SHAPE_TEMPLATES: readonly ShapeTemplate[] = [
  {
    id: 'regular', name: 'Rectangular', asPiece: 'Empty rectangular wardrobe', description: 'Rectangular wardrobe', note: 'Empty, any size',
    create: ({ w, h }) => ({ shape: { template: 'regular', top: [{ x: 0, y: h }, { x: w, y: h }] }, n: 1, wt: bayWeights() }),
  },
  {
    id: 'sloped', name: 'Sloped', description: 'Angled top for sloping ceilings', note: 'Under a roof',
    create: ({ w, h, maxN }) => {
      const low = Math.max(MIN_OUTER_HEIGHT + 60, r(h - Math.min(90, w * .45)));
      const n = Math.min(2, maxN);
      return { shape: { template: 'sloped', top: [{ x: 0, y: low }, { x: w, y: h }] }, n, wt: bayWeights() };
    },
  },
  {
    id: 'stepped', name: 'Stepped', description: 'Different heights per section', note: 'Round a beam',
    create: ({ w, h, maxN, thickness = DEFAULT_THICKNESS, studioCtx }) => {
      const n = Math.min(3, maxN), parts = partitionPositions(studioCtx, { w, n, wt: Array(n).fill(100), construction: { panelThicknessMm: Math.round(thickness * 10) } }), drop = Math.min(40,
          (h - MIN_OUTER_HEIGHT - 60) / Math.max(1, n - 1));
      const top: ShapePoint[] = [{ x: 0, y: h }];
      parts.forEach((p, k) => {
        const y0 = r(h - drop * k), y1 = r(h - drop * (k + 1));
        top.push({ x: p + thickness, y: y0, partition: k }, { x: p + thickness, y: y1, partition: k });
      });
      top.push({ x: w, y: r(h - drop * (n - 1)) });
      return { shape: { template: 'stepped', top }, n, wt: bayWeights() };
    },
  },
  {
    id: 'under-stairs', name: 'Under-stairs', description: 'Follows a staircase above', note: 'Follows the stairs',
    create: ({ w, h, maxN }) => {
      const n = Math.min(3, maxN), low = Math.max(MIN_OUTER_HEIGHT + 20, r(h * .3)), peak = r(w * .72);
      return { shape: { template: 'under-stairs', top: [{ x: 0, y: low }, { x: peak, y: h }, { x: w, y: h }] }, n, wt: bayWeights() };
    },
  },
  {
    id: 'alcove', name: 'Recessed', description: 'Fits around a beam or boxing', note: 'In an alcove',
    create: ({ w, h, maxN, thickness = DEFAULT_THICKNESS }) => {
      if (maxN < 2) return { shape: { template: 'alcove', top: [{ x: 0, y: h }, { x: w, y: h }] }, n: 1, wt: bayWeights() };
      const box = Math.min(60, r(w * .3)), cut = r(w - box - thickness), drop = Math.min(40, h - MIN_OUTER_HEIGHT - 60);
      return {
        shape: { template: 'alcove', top: [{ x: 0, y: h }, { x: cut + thickness, y: h, partition: 0 }, { x: cut + thickness, y: r(h - drop), partition: 0 }, { x: w, y: r(h - drop) }] },
        n: 2, wt: bayWeights(weightsFor(w, [cut], thickness)),
      };
    },
  },
  {
    // Half of the pieces people saved have a top they drew themselves, mostly for roofs and windows (analytics,
    // November 2026): the two most common outlines, ready to start from.
    id: 'attic', name: 'Attic', description: 'Low at both ends, under a pitched roof', note: 'Two slopes',
    create: ({ w, h, maxN, thickness = DEFAULT_THICKNESS }) => {
      if (maxN < 3) return { shape: { template: 'attic', top: [{ x: 0, y: h }, { x: w, y: h }] }, n: 1, wt: bayWeights() };
      // A 35° pitch at most: steeper, a screw driven down through the sloped top would barely reach the side under it.
      const rise = Math.min(90, r(w * .35)), low = Math.max(MIN_OUTER_HEIGHT + 60, r(h - rise * Math.tan(35 * Math.PI / 180)));
      return { shape: { template: 'attic', top: [{ x: 0, y: low }, { x: rise, y: h }, { x: r(w - rise), y: h }, { x: w, y: low }] }, n: 3,
        wt: bayWeights(weightsFor(w, [r(rise - thickness / 2), r(w - rise - thickness / 2)], thickness)) };
    },
  },
  {
    id: 'window', name: 'Around a window', description: 'Full height either side, low under the window', note: 'Over and beside it',
    create: ({ w, h, maxN, thickness = DEFAULT_THICKNESS }) => {
      if (maxN < 3) return { shape: { template: 'window', top: [{ x: 0, y: h }, { x: w, y: h }] }, n: 1, wt: bayWeights() };
      const side = Math.min(60, r(w * .28)), low = Math.max(MIN_OUTER_HEIGHT + 20, Math.min(90, r(h - 60)));
      const left = r(side), right = r(w - side - thickness);
      return {
        shape: { template: 'window', top: [{ x: 0, y: h }, { x: left + thickness, y: h, partition: 0 }, { x: left + thickness, y: low, partition: 0 },
          { x: right, y: low, partition: 1 }, { x: right, y: h, partition: 1 }, { x: w, y: h }] },
        n: 3, wt: bayWeights(weightsFor(w, [left, right], thickness)),
      };
    },
  },
  {
    id: 'custom', name: 'Custom', description: 'Free-form top to shape yourself', note: 'Your own outline',
    create: ({ w, h, maxN }) => {
      const n = Math.min(2, maxN);
      return { shape: { template: 'custom', top: [{ x: 0, y: h }, { x: r(w / 3), y: h }, { x: r(w * 2 / 3), y: h }, { x: w, y: h }] }, n, wt: bayWeights() };
    },
  },
];

export function shapeTemplate(id: ShapeTemplateId): ShapeTemplate {
  const found = SHAPE_TEMPLATES.find(t => t.id === id);
  if (!found) throw new Error('Unknown wardrobe shape: ' + id);
  return found;
}

/** A template's starting skeleton, guaranteed valid for this size or regular. */
export function createFromTemplate(id: ShapeTemplateId, size: { w: number; h: number; maxN: number; thickness?: number | undefined; plinth?: number | undefined; studioCtx: StudioContext }) {
  const result = shapeTemplate(id).create(size);
  return shapeProblems(result.shape, size.w, size.thickness, size.plinth).length ? { ...SHAPE_TEMPLATES[0]!.create(size), shape: { template: id, top: [{ x: 0, y: size.h }, { x: size.w, y: size.h }] } } : result;
}
