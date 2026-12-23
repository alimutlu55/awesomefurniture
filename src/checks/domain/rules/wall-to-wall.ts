import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { cabinetBox } from '../../../layout/domain/pieces/pieces';
import { gapsAround } from '../../../room/domain/scene-gaps';
import { takesWallStrips, wallStripsOf } from '../../../furniture/domain/wardrobe/wall-strips';
import type { BuildModel } from '../../../build/domain/build-model';
import { type EngineFinding, showPiece } from './engine-rules';

/**
 * A wardrobe or storage piece made as wide as the space between two walls: it is right on the drawing and cannot be put in.
 * Part of the buildability pack, as whether a piece can be stood up in its room is. A strip on either side leaves the room
 * to slide it in, so a piece with one is left alone, and so is a kitchen, whose run has its own fillers.
 */

/** Less than this left between the two walls, in centimetres, and the piece touches both: walls are not that straight. To
 * confirm with a workshop. */
const TOUCHING = .3;

export function wallToWallFindings(studioCtx: StudioContext, model: BuildModel): EngineFinding[] {
  const { studio } = model.input;
  if (!studio) return [];
  const boxes = model.placed.map(p => cabinetBox(studioCtx, { id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design }));
  return model.placed.flatMap((p, k): EngineFinding[] => {
    const strips = wallStripsOf(p.design);
    if (!takesWallStrips(p.design) || strips.left || strips.right) return [];
    const gaps = gapsAround(boxes[k]!, boxes, studio, ['left', 'right']).filter(g => g.target === 'wall');
    const free = gaps.reduce((sum, { from, to }) => sum + Math.hypot(to.x - from.x, to.z - from.z), 0);
    if (gaps.length < 2 || free > TOUCHING - 1e-6) return [];
    return [{
      id: 'buildability:wall-to-wall:' + p.mark, pack: 'buildability', severity: 'warning', piece: p.id, mark: p.mark,
      title: p.mark + ' is as wide as the space between the walls: it will not go in',
      why: 'Walls are never quite straight or square, so a piece has to be narrower than its space to be put in. Filler strips, cut on site to follow the walls, then close the gaps beside it.',
      measured: { value: Math.round(free * 10), unit: 'mm' },
      fixes: [{ label: 'Fit between walls', action: { kind: 'fit-between-walls', piece: p.id } }, showPiece(p.id)],
    }];
  });
}
