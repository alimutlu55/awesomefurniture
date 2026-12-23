import { type DrawingInput, type DrawingPiece, howItStands, type PlacedPiece } from '../../furniture/domain/placed-piece';
import { unitAxes } from '../../basics/domain/geometry/turned';
import { derivedOf } from '../../kit/domain/drawings/derive-once';
import { expandedEndPanels } from './kitchen/explicit-panel-fit';
import { automaticInstallationParts } from './kitchen/automatic-installation';
import { letInBodies } from './kitchen/let-in-bodies';
import { worktopsOf } from './kitchen/on-worktop';
import type { Studio, StudioWall } from '../../design/domain/studio/studio';
import { wallFace, wallLine } from '../../design/domain/studio/studio';
import { continuousStudio } from '../../room/domain/continuous-studio';
import { gapsAround, wallAgainst } from '../../room/domain/scene-gaps';
import { furnitureTraits, isKitchen } from '../../design/domain/furniture/furniture-traits';
import { unitTypeName, unitTypeOf } from '../../furniture/domain/kitchen/kitchen-unit-types';
import { DOOR_LIMITS } from '../../furniture/domain/wardrobe/door-leaf';
import { NOTHING_BESIDE } from '../../furniture/domain/wardrobe/door-room';

import { outerWidthOf } from '../../furniture/domain/wardrobe/top-reach';
import type { StudioContext } from '../../catalogue/domain/studio-context';

/** A wall as the drawings read it: its line, room face and openings. */
export function wallGeometry(studio: Studio, w: StudioWall) {
  const line = wallLine(studio, w), face = wallFace(studio, w);
  if (!line || !face) return null;
  return { wall: w, line, face, openings: studio.openings.filter(o => o.wall === w.id).sort((a, b) => a.offset - b.offset) };
}

/** Every piece placed and marked. Marks use persisted cabinet ids (W1, K2…) and remain stable as furniture moves.
 * The list runs wall by wall, left to right, then pieces standing free. */
export function placePieces(studioCtx: StudioContext, { studio, pieces }: DrawingInput): PlacedPiece[] {
  studio = continuousStudio(studio);
  pieces = expandedEndPanels(pieces.map(p => ({ ...p, state: p.design }))).map(p => ({ ...p, design: p.state }));
  const walls = studio?.walls ?? [];
  const panels = automaticInstallationParts(studioCtx, pieces.map(p => ({ ...p, state: p.design })));
  const all = [...pieces, ...panels.map(p => ({ ...p, design: p.state, attachedTo: Number(p.ownerId) }))];
  const placed = all.map(p => {
    const against = wallAgainst({ x: p.x, z: p.z, angle: p.angle, d: p.design.d }, studio);
    return { ...p, wall: against?.id ?? null, lo: (against?.t ?? 0) - p.design.w / 2, hi: (against?.t ?? 0) + p.design.w / 2,
      off: Math.max(0, against?.dist ?? 0), ...howItStands(p.design, p.y), mark: '', sides: { left: NOTHING_BESIDE, right: NOTHING_BESIDE } };
  });
  // An attached pane uses its owner's wall datum even when it extends beyond the wall end.
  // Keeping that real negative/overrun coordinate makes a missing installation allowance visible.
  for (const p of placed) if (p.attachedTo !== undefined) {
    const owner = placed.find(q => q.id === p.attachedTo), wall = studio?.walls.find(w => w.id === owner?.wall);
    const g = wall && studio && wallGeometry(studio, wall);
    if (g) {
      const t = (p.x - g.line.a.x) * g.line.ux + (p.z - g.line.a.z) * g.line.uz;
      p.wall = wall!.id; p.lo = t - p.design.w / 2; p.hi = t + p.design.w / 2;
      p.off = Math.max(0, (p.x - g.face.from.x) * g.line.nx + (p.z - g.face.from.z) * g.line.nz - p.design.d / 2);
    }
  }
  // What stands beside each piece: another piece (its own attached panels are part of it), a wall where its doors swing.
  const boxes = placed.map(p => ({ id: p.id, x: p.x, z: p.z, y: p.y, angle: p.angle, w: outerWidthOf(studioCtx, p.design), d: p.design.d, h: p.design.h, owner: p.attachedTo ?? p.id }));
  for (const p of placed) {
    const own = p.attachedTo ?? p.id, box = boxes.find(b => b.id === p.id)!, { v } = unitAxes(p.angle), out = (p.design.d + DOOR_LIMITS.width) / 2;
    const beside = gapsAround(box, boxes.filter(b => b.owner !== own), studio, ['left', 'right']);
    // A wall is as far off as the side the doors hang from, whatever the top stands out past it.
    const walls = gapsAround({ ...box, w: p.design.w, x: p.x + v.x * out, z: p.z + v.z * out, d: DOOR_LIMITS.width }, [], studio, ['left', 'right']);
    const at = (side: 'left' | 'right') => ({ piece: beside.find(g => g.side === side && g.target === 'wardrobe')?.distance ?? Infinity, wall: walls.find(g => g.side === side)?.distance ?? Infinity });
    p.sides = { left: at('left'), right: at('right') };
  }
  const units = placed.map(p => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design })), letIn = letInBodies(studioCtx, worktopsOf(studioCtx, units, true), units);
  const order = (p: typeof placed[number]) => p.wall === null ? walls.length : walls.findIndex(w => w.id === p.wall);
  placed.sort((a, b) => order(a) - order(b) || a.lo - b.lo || Number(a.raised) - Number(b.raised));
  return placed.map(p => ({ ...p, letIn: letIn.get(p.id) ?? [], mark: p.id < 0 ? (-p.id % 4 >= 2 ? 'S' : 'P') + Math.floor(-p.id / 4) + (-p.id % 2 ? 'R' : 'L') : furnitureTraits(p.design).mark + p.id }));
}

/** A piece's name on a drawing: the kitchen unit it is (Wall cabinet, Sink), or its own name. */
/** A kitchen piece is named by its unit type (`<code> <name>` for a business's own, B73); anything else by its own name. */
export const pieceName = (studioCtx: StudioContext, p: Pick<DrawingPiece, 'design' | 'name'>) => isKitchen(p.design) ? unitTypeName(unitTypeOf(studioCtx, p.design)) : p.name;

/** The placed pieces of `input`, placed once in a pass over the scene (derive-once.ts) so everything in the pass reads
 * the same pieces; outside a pass, placed afresh. Never change the list. */
export const placedOnce = (studioCtx: StudioContext, input: DrawingInput): readonly PlacedPiece[] => derivedOf('placed', input, () => placePieces(studioCtx, input));
