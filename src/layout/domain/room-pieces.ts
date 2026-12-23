import { derivedOf } from '../../kit/domain/drawings/derive-once';
import { expandedEndPanels } from './kitchen/explicit-panel-fit';
import { automaticInstallationParts } from './kitchen/automatic-installation';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { Studio, StudioWall } from '../../design/domain/studio/studio';
import { wallFace, wallLine } from '../../design/domain/studio/studio';
import { continuousStudio } from '../../room/domain/continuous-studio';
import { gapsAround, wallAgainst } from '../../room/domain/scene-gaps';
import { furnitureTraits, isKitchen } from '../../design/domain/furniture/furniture-traits';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { hangsOnWall } from '../../design/domain/furniture/piece-stand';
import { unitTypeName, unitTypeOf } from '../../furniture/domain/kitchen/kitchen-unit-types';
import { unitAxes } from '../../furniture/domain/kitchen/kitchen-runs';
import { DOOR_LIMITS } from '../../furniture/domain/wardrobe/door-leaf';
import { NOTHING_BESIDE } from '../../furniture/domain/wardrobe/door-room';
import { type SideRoom } from '../../furniture/domain/wardrobe/hinge-rules';

import { outerWidthOf } from '../../furniture/domain/wardrobe/top-reach';
import type { StudioContext } from '../../catalogue/domain/studio-context';
/** A piece of furniture where it stands: centre on the floor, height of its base, turn (degrees). Centimetres. */
export interface DrawingPiece {
  readonly id: number; readonly name: string;
  readonly x: number; readonly y: number; readonly z: number; readonly angle: number;
  readonly design: EditorDesign;
  readonly attachedTo?: number;
}
/** What the drawings are made from: the room (if any) and the furniture in it. `maxReach`: the project's, where it
 * was set; it is never drawn, and is no part of what a drawing set is the revision of (the Comfort check reads it). */
export interface DrawingInput { readonly studio?: Studio | undefined; readonly pieces: readonly DrawingPiece[]; readonly maxReach?: number | undefined }

/** A piece as the drawings place it: its mark, and the wall it stands against with where it starts and ends
 * along that wall's room face (centimetres from the wall's corner `a`, as openings are measured). */
export interface PlacedPiece extends DrawingPiece {
  readonly mark: string;
  readonly wall: string | null;
  readonly lo: number; readonly hi: number;
  /** Its back's distance off the wall face. */
  readonly off: number;
  /** It is off the floor, by its saved height (a wall unit or shelf, a panel beside one): above the cut of a plan, drawn dashed there. */
  readonly raised: boolean;
  /** It hangs on its wall hangers: how the piece stands (piece-stand.ts), never how high it is saved. Make's hangers, the hanger
   * load, the assembly plan and the stand-up check read this; a wardrobe saved a few centimetres up still stands on its plinth. */
  readonly hung: boolean;
  /** A sink or hob standing on a worktop, or a shelf: not a cabinet. */
  readonly fixture: 'sink' | 'hob' | 'shelf' | undefined;
  /** What stands beside its left and right ends as you face it: another piece, a wall (door-room.ts). Its doors' hinges and
   * how far they open are worked out from it. */
  readonly sides: SideRoom;
}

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
    const fixture = isKitchen(p.design) ? kitchenUnit(p.design.unit).fixture : undefined;
    const raised = p.y > .5 && fixture !== 'sink' && fixture !== 'hob', hung = hangsOnWall(p.design) && fixture !== 'sink' && fixture !== 'hob';
    return { ...p, wall: against?.id ?? null, lo: (against?.t ?? 0) - p.design.w / 2, hi: (against?.t ?? 0) + p.design.w / 2,
      off: Math.max(0, against?.dist ?? 0), raised, hung, fixture, mark: '', sides: { left: NOTHING_BESIDE, right: NOTHING_BESIDE } };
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
  const order = (p: typeof placed[number]) => p.wall === null ? walls.length : walls.findIndex(w => w.id === p.wall);
  placed.sort((a, b) => order(a) - order(b) || a.lo - b.lo || Number(a.raised) - Number(b.raised));
  return placed.map(p => ({ ...p, mark: p.id < 0 ? (-p.id % 4 >= 2 ? 'S' : 'P') + Math.floor(-p.id / 4) + (-p.id % 2 ? 'R' : 'L') : furnitureTraits(p.design).mark + p.id }));
}

/** A piece's name on a drawing: the kitchen unit it is (Wall cabinet, Sink), or its own name. */
/** A kitchen piece is named by its unit type (`<code> <name>` for a business's own, B73); anything else by its own name. */
export const pieceName = (studioCtx: StudioContext, p: Pick<DrawingPiece, 'design' | 'name'>) => isKitchen(p.design) ? unitTypeName(unitTypeOf(studioCtx, p.design)) : p.name;

/** The placed pieces of `input`, placed once in a pass over the scene (derive-once.ts) so everything in the pass reads
 * the same pieces; outside a pass, placed afresh. Never change the list. */
export const placedOnce = (studioCtx: StudioContext, input: DrawingInput): readonly PlacedPiece[] => derivedOf('placed', input, () => placePieces(studioCtx, input));
