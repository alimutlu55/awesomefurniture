import type { StudioContext } from '../catalog/studio-context';
import { placePieces } from '../drawings/room-pieces';
import { pieceBoards } from '../drawings/unit-detail';
import { RUNNER_ENTRY } from '../hardware/drawer-hardware';
import { offeredRunners, runnerBoards, runnerGeometry, runnerProduct } from '../hardware/piece-runner';
import { withHardwareVariant } from '../hardware/piece-variants';
import type { EditorDesign } from '../wardrobe/editor-design';
import { carcassThicknessMm, hasDrawers } from './board-values';
import { drawerBoxes, type NoBox } from './drawer-box';

/** The piece's drawers on the runner it has: the thickness of their walls, and each front left with no box, with why. */
function drawersOf(studioCtx: StudioContext, design: EditorDesign) {
  const [piece] = placePieces(studioCtx, { pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design }] }), without = new Map<string, NoBox>();
  const boxes = drawerBoxes(studioCtx, piece!, pieceBoards(studioCtx, piece!, [piece!]), (front, why) => without.set(`${front.x0.toFixed(2)},${front.y0.toFixed(2)}`, why));
  return { wallsMm: new Set(boxes.filter(b => b.name === 'Box side').map(b => Number((b.cut.thickness * 10).toFixed(2)))), without };
}

/** The thicknesses of the walls of the piece's drawer boxes, as Make cuts them. */
export const drawerWallsMm = (studioCtx: StudioContext, design: EditorDesign): readonly number[] => hasDrawers(design) ? [...drawersOf(studioCtx, design).wallsMm] : [];

/**
 * Why the piece's drawers cannot run on runner `id`, said for the person choosing it; undefined where all of them can.
 * Its maker's sheet says which cabinet sides it is screwed to, which drawer walls it carries, and the room a drawer needs.
 * A drawer that has no box on the runner it has now (too low for any) is no reason against another.
 */
export function runnerRefusal(studioCtx: StudioContext, design: EditorDesign, id: string): string | undefined {
  const next = withHardwareVariant(studioCtx, design, RUNNER_ENTRY.key, id), product = runnerProduct(studioCtx, next), { sideMm, wallMm } = runnerBoards(product);
  const now = drawersOf(studioCtx, design), side = carcassThicknessMm(studioCtx, design);
  const must = (range: { readonly min: number; readonly max: number }) => `For ${product.name} they must be ${range.min} to ${range.max} mm.`;
  if (side < sideMm.min || side > sideMm.max) return `The cabinet sides are ${side} mm thick. ${must(sideMm)}`;
  const wall = [...now.wallsMm].find(t => t < wallMm.min || t > wallMm.max);
  if (wall !== undefined) return `The drawer sides are ${wall} mm thick. ${must(wallMm)}`;
  const lost = [...drawersOf(studioCtx, next).without].find(([front]) => !now.without.has(front))?.[1];
  return lost === undefined ? undefined
    : lost === 'shallow' ? `This piece is not deep enough for ${product.name}: its shortest is ${runnerGeometry(product).lengths[0]!.lengthMm} mm.`
    : `A drawer here is too ${lost} for ${product.name}.`;
}

/** The runners the business offers that the piece's drawers cannot run on, by id, each with why. */
export const runnerRefusals = (studioCtx: StudioContext, design: EditorDesign): Readonly<Record<string, string>> =>
  Object.fromEntries(offeredRunners(studioCtx).filter(r => r.key !== runnerProduct(studioCtx, design).key)
    .flatMap(r => { const why = runnerRefusal(studioCtx, design, r.key); return why ? [[r.key, why]] : []; }));
