import { drawingInputOf } from '../../layout/application/scene-input';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { derivingOnce } from '../../kit/domain/drawings/derive-once';
import { furnitureModule } from '../../furniture/domain/furniture';
import { pieceCapabilities } from '../../furniture/domain/part-capabilities';
import { findDecor } from '../../catalogue/domain/materials/decor-catalog';
import { surroundings } from '../../checks/domain/practice/around';
import type { Extent } from '../../checks/domain/practice/read-piece';
import { readPieces } from '../../checks/domain/practice/read-room';
import { r1 } from '../../room/domain/wall-place';
import { roomHeight } from '../../design/domain/studio/studio';
import { DOOR_LIMITS } from '../../furniture/domain/wardrobe/door-leaf';
import { fittingHeightsOf } from '../../furniture/domain/wardrobe/fitting-size-values';
import { HINGE_LEAST_EDGE } from '../../furniture/domain/wardrobe/hinge-rules';
import { SLIDING_LIMITS, slides } from '../../furniture/domain/wardrobe/sliding-doors';
import { createSceneDescriber } from './describe-scene';
import { createFittingLoads } from './fitting-loads';
import { dressedPiece } from './read-design';
import { createRoomCounter } from './room-for';

/**
 * One piece, or the room, with everything an agent needs to decide about it in the one answer: the size of each part
 * beside its place, how far each can go, what is round it, and what its finishes are called. It states what is so; what
 * to do with it is the reader's.
 */
type Range = readonly [number, number];
/** The sizes one leaf of its doors is made in: its hinged ones, or the sliding ones it has. */
const leafSizes = (state: EditorCabinet['state']) => slides(state)
  ? { opens: 'slide', width: [SLIDING_LIMITS.leafWidth.min, SLIDING_LIMITS.leafWidth.max], height: { most: SLIDING_LIMITS.leafHeight } }
  : { opens: 'side', width: { most: DOOR_LIMITS.width }, height: [HINGE_LEAST_EDGE, DOOR_LIMITS.height] };

const sized = <T extends Extent>(part: T) => ({ ...part, width: r1(part.across[1] - part.across[0]), height: r1(part.up[1] - part.up[0]) });

export function createPieceView({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPieceView');
  const { describePiece, describeRoom } = createSceneDescriber({ studioCtx }), { countRoom } = createRoomCounter({ studioCtx }), loadsOf = createFittingLoads({ studioCtx });

  /** The sizes a piece of its kind is made in, no taller than the room over where it stands (a ceiling that comes down over
   * it stops it lower still). What is in it and beside it can stop it before. */
  function pieceSizes(scene: EditorScene, { state, y }: EditorCabinet): { readonly width: Range; readonly height: Range; readonly depth: Range } {
    const { w, h, d } = furnitureModule(state).sizes(studioCtx, state), most = scene.studio ? Math.max(h[0], Math.min(h[1], roomHeight(scene.studio) - (y ?? 0))) : h[1];
    return { width: [w[0], w[1]], height: [h[0], r1(most)], depth: [d[0], d[1]] };
  }

  /** The finishes an answer names by their ids, each once with its name and its colour. */
  function finishesNamed(answer: unknown): { readonly colours?: Readonly<Record<string, { readonly name: string; readonly hex: string }>> } {
    const found = new Map<string, { name: string; hex: string }>();
    const walk = (value: unknown): void => {
      if (typeof value === 'string') { const decor = found.has(value) ? undefined : findDecor(studioCtx, value); if (decor) found.set(value, { name: decor.name, hex: decor.pbr.baseHex }); }
      else if (value && typeof value === 'object') Object.values(value).forEach(walk);
    };
    walk(answer);
    return found.size ? { colours: Object.fromEntries(found) } : {};
  }

  /** Piece `n` (from 1) in full; null where there is none. */
  const viewPiece = (scene: EditorScene, n: number) => derivingOnce(() => {
    const cabinet = scene.wardrobes[n - 1];
    if (!cabinet) return null;
    const { state } = cabinet, input = drawingInputOf(scene), read = readPieces(studioCtx, input, undefined, new Set([n]))[0]!, piece = dressedPiece(read, describePiece(scene, cabinet, n - 1));
    const loads = piece.inside.length ? loadsOf(input, cabinet.id) : null;
    const view = {
      ...countRoom(state), ...piece, height: r1(state.h), canBe: pieceSizes(scene, cabinet), around: surroundings(studioCtx, input)({ piece: n }),
      inside: piece.inside.map(f => { const { min, max } = fittingHeightsOf(state, f.what); const load = loads?.get(`${f.bay}.${f.fitting}`); return { ...sized(f), heightCanBe: [min, max], ...(load ? { load } : {}) }; }),
      open: piece.open.map(sized), fronts: piece.fronts.map(sized), ...(piece.noDoor ? { noDoor: piece.noDoor.map(sized) } : {}),
      ...(!read.fixture && pieceCapabilities(studioCtx, state).doors === true ? { leafCanBe: leafSizes(state) } : {}),
    };
    return { ...view, ...finishesNamed(view) };
  });

  /** The room's plan, with what is round each door, window, fixture and piece of loose furniture. */
  const viewRoom = (scene: EditorScene) => derivingOnce(() => {
    const { room, ceilings } = describeRoom(scene), round = surroundings(studioCtx, drawingInputOf(scene));
    return { ceilings, room: room && {
      ...room, walls: room.walls.map(w => ({ ...w, openings: w.openings.map(o => ({ ...o, around: round({ opening: Number(o.opening) }) })) })),
      fixtures: room.fixtures.map(f => ({ ...f, around: round({ fixture: f.fixture }) })), furnishings: room.furnishings.map(f => ({ ...f, around: round({ furnishing: f.furnishing }) })),
    } };
  });
  return { viewPiece, viewRoom, pieceSizes, finishesNamed };
}
