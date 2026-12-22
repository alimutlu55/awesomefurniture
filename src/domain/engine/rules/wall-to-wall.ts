import type { StudioContext } from '../../catalog/studio-context';
import { cabinetBox, carcassBox } from '../../pieces/pieces';
import type { PlacedBox } from '../../studio/scene-gaps';
import { gapsAround } from '../../studio/scene-gaps';
import { gapAtFront } from '../../studio/strip-gap';
import type { Studio } from '../../studio/studio';
import { wallBehind } from '../../studio/wall-behind';
import { widthsApart } from '../../studio/wall-widths';
import { WALL_STRIP_MM, stripProblem, takesWallStrips, wallStripsOf } from '../../wardrobe/wall-strips';
import type { BuildModel } from '../build-model';
import { type EngineFinding, showPiece } from './engine-rules';

/**
 * A wardrobe or storage piece between two walls: made as wide as the space it is right on the drawing and cannot be put in;
 * and where the wall behind was measured at three heights (studio/wall-widths.ts), what stays open beside it where the walls
 * are widest apart, or is more than its strip closes. Part of the buildability pack, as whether a piece can be stood up in
 * its room is. A kitchen is left alone: its run has its own fillers.
 */

/** Less than this left between the two walls, in centimetres, and the piece touches both: walls are not that straight. To
 * confirm with a workshop. */
const TOUCHING = .3;

type Placed = BuildModel['placed'][number];
type Found = Pick<EngineFinding, 'title' | 'why' | 'measured' | 'fixes'>;
const fitted = (p: Placed) => ({ label: 'Fit between walls', action: { kind: 'fit-between-walls', piece: p.id } } as const);

/** What a piece as wide as its space is told; a strip on either side leaves the room to slide it in. */
function tooWide(p: Placed, box: PlacedBox, others: readonly PlacedBox[], studio: Studio, apart: number): Found | null {
  const strips = wallStripsOf(p.design);
  if (strips.left || strips.right) return null;
  const gaps = gapsAround(box, others, studio, ['left', 'right']).filter(g => g.target === 'wall');
  const free = gaps.reduce((sum, { from, to }) => sum + Math.hypot(to.x - from.x, to.z - from.z), 0);
  if (gaps.length < 2 || free > TOUCHING - 1e-6) return null;
  return {
    title: p.mark + ' is as wide as the space between the walls: it will not go in',
    why: 'Walls are never quite straight or square, so a piece has to be narrower than its space to be put in. Filler strips, cut on site to follow the walls, then close the gaps beside it.'
      + (apart ? ` Where these walls are widest apart, ${Math.round((free + apart) * 10)} mm stays open.` : ''),
    measured: { value: Math.round(free * 10), unit: 'mm' },
    fixes: [fitted(p), showPiece(p.id)],
  };
}

/** What stays open beside a piece where the walls lean: at a side fitted to its wall without a strip, or past what a strip
 * closes. */
function leaning(p: Placed, box: PlacedBox, others: readonly PlacedBox[], studio: Studio, sides: readonly ('left' | 'right')[], apart: number): Found | null {
  if (apart <= TOUCHING) return null;
  const strips = wallStripsOf(p.design), each = sides.map(side => {
    const gap = (gapAtFront(box, others, studio, side) ?? 0) * 10;
    return { side, strip: strips[side] !== undefined, gap, widest: Math.round(gap + apart * 10) };
  }).sort((a, b) => b.widest - a.widest);
  const past = each.find(one => one.strip && one.widest > WALL_STRIP_MM.max), bare = sides.length === 2 && each.find(one => !one.strip && one.gap < WALL_STRIP_MM.min);
  if (past) return {
    title: `${p.mark}: at its widest the gap beside it is ${past.widest} mm, more than a filler strip closes`,
    why: `The wall behind it was measured at three heights. A filler strip closes a gap of up to ${WALL_STRIP_MM.max} mm: make the piece wider, or a wall straighter.`,
    measured: { value: past.widest, unit: 'mm' }, fixes: [showPiece(p.id)],
  };
  return bare ? {
    title: `${p.mark}: a gap of up to ${bare.widest} mm stays open beside it`,
    why: 'The wall behind it was measured at three heights, and there is no filler strip to follow a wall that leans.',
    measured: { value: bare.widest, unit: 'mm' }, fixes: [...stripProblem(p.design, bare.side) ? [] : [fitted(p)], showPiece(p.id)],
  } : null;
}

export function wallToWallFindings(studioCtx: StudioContext, model: BuildModel): EngineFinding[] {
  const { studio } = model.input;
  if (!studio) return [];
  const standing = model.placed.map(p => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design })), boxes = standing.map(c => cabinetBox(studioCtx, c));
  return model.placed.flatMap((p, k): EngineFinding[] => {
    if (!takesWallStrips(p.design)) return [];
    const box = carcassBox(studioCtx, standing[k]!), behind = wallBehind(box, boxes.filter((_, i) => i !== k), studio), apart = behind?.widths ? widthsApart(behind.widths) : 0;
    const found = tooWide(p, boxes[k]!, boxes, studio, behind?.sides.length === 2 ? apart : 0) ?? leaning(p, box, boxes, studio, behind?.sides ?? [], apart);
    return found ? [{ id: 'buildability:wall-to-wall:' + p.mark, pack: 'buildability', severity: 'warning', piece: p.id, mark: p.mark, ...found }] : [];
  });
}
