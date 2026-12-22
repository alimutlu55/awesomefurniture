import type { StudioContext } from '../catalog/studio-context';
import { placePieces } from '../drawings/room-pieces';
import { pieceBoards } from '../drawings/unit-detail';
import { RUNNER_ENTRY } from '../hardware/drawer-hardware';
import { offeredRunners, runnerBoards, runnerGeometry, runnerProduct } from '../hardware/piece-runner';
import { withHardwareVariant } from '../hardware/piece-variants';
import { drawerBoxMakingOf } from '../construction/drawer-box-methods';
import { resolveMaterials } from '../materials/configured-materials';
import { findDecor } from '../materials/decor-catalog';
import type { EditorDesign } from '../wardrobe/editor-design';
import { carcassThicknessMm, hasDrawers } from './board-values';
import { drawerBoxes, type NoBox } from './drawer-box';
import { drawerBoxMethod } from './drawer-box-corners';
import { boxesCarried, usualBoxes } from './runner-boxes';

/** The piece's drawers on the runner it has: the thickness of their walls, and each front left with no box, with why. */
function drawersOf(studioCtx: StudioContext, design: EditorDesign) {
  const [piece] = placePieces(studioCtx, { pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design }] }), without = new Map<string, NoBox>();
  const boxes = drawerBoxes(studioCtx, piece!, pieceBoards(studioCtx, piece!, [piece!]), (front, why) => without.set(`${front.x0.toFixed(2)},${front.y0.toFixed(2)}`, why));
  return { wallsMm: new Set(boxes.filter(b => b.name === 'Box side').map(b => Number((b.cut.thickness * 10).toFixed(2)))), without };
}

/** The thicknesses of the walls of the piece's drawer boxes, as Make cuts them. */
export const drawerWallsMm = (studioCtx: StudioContext, design: EditorDesign): readonly number[] => hasDrawers(design) ? [...drawersOf(studioCtx, design).wallsMm] : [];
/** The piece's drawer boxes: how thick their walls are, the board they are cut from, and how they are put together. */
export function drawerBoxesOf(studioCtx: StudioContext, design: EditorDesign): { readonly wallsMm: readonly number[]; readonly board: string; readonly built: string } {
  const { drawerDecorId, carcassDecorId } = resolveMaterials(design);
  return { wallsMm: drawerWallsMm(studioCtx, design), board: drawerDecorId ?? carcassDecorId, built: drawerBoxMethod(design) };
}

interface Refusal { readonly why: string; /** It is the walls of the boxes it has now that the runner does not carry. */ readonly walls?: true }
/**
 * Why the piece's drawers cannot run on runner `id` in the boxes they have, said for the person choosing it; undefined where
 * all of them can. Its maker's sheet says which cabinet sides it is screwed to, which drawer walls it carries, and the room a
 * drawer needs. A drawer that has no box on the runner `was` has (too low for any) is no reason against another.
 */
function refusalOf(studioCtx: StudioContext, design: EditorDesign, id: string, was = design): Refusal | undefined {
  const next = withHardwareVariant(studioCtx, design, RUNNER_ENTRY.key, id), product = runnerProduct(studioCtx, next), { sideMm, wallMm } = runnerBoards(product);
  const now = drawersOf(studioCtx, was), walls = design === was ? now.wallsMm : drawersOf(studioCtx, design).wallsMm, side = carcassThicknessMm(studioCtx, design);
  const must = (range: { readonly min: number; readonly max: number }) => `For ${product.name} they must be ${range.min} to ${range.max} mm.`;
  if (side < sideMm.min || side > sideMm.max) return { why: `The cabinet sides are ${side} mm thick. ${must(sideMm)}` };
  const wall = [...walls].find(t => t < wallMm.min || t > wallMm.max);
  if (wall !== undefined) return { why: `The drawer sides are ${wall} mm thick. ${must(wallMm)}`, walls: true };
  const lost = [...drawersOf(studioCtx, next).without].find(([front]) => !now.without.has(front))?.[1];
  return lost === undefined ? undefined : { why: lost === 'shallow'
    ? `This piece is not deep enough for ${product.name}: its shortest is ${runnerGeometry(product).lengths[0]!.lengthMm} mm.`
    : `A drawer here is too ${lost} for ${product.name}.` };
}

/** The piece with its drawers on another runner, or why it cannot be. */
export type RunnerMove<D> = { readonly ok: true; readonly design: D } | { readonly ok: false; readonly why: string };

/**
 * The piece's drawers put on runner `id`: in the boxes they have where it carries them, else in the business's usual ones,
 * else in boxes of a board it offers that the runner does carry (runner-boxes.ts). Refused where none of them can be.
 */
export function moveToRunner<D extends EditorDesign>(studioCtx: StudioContext, design: D, id: string): RunnerMove<D> {
  const moved = withHardwareVariant(studioCtx, design, RUNNER_ENTRY.key, id), refused = refusalOf(studioCtx, design, id);
  if (!refused) return { ok: true, design: moved };
  let { why } = refused;
  if (refused.walls) for (const boxes of [usualBoxes, boxesCarried]) {
    const next = boxes(studioCtx, moved), still = next && refusalOf(studioCtx, next, id, design);
    if (next && !still) return { ok: true, design: next };
    // Its walls can be had thinner or thicker, so what stops the piece is what stops it then: its depth, say.
    if (still && !still.walls) why = still.why;
  }
  return { ok: false, why };
}

/** What to say of a piece put on another runner whose drawer boxes changed with it; undefined where they are as they were. */
export function boxesChangedSaid(studioCtx: StudioContext, before: EditorDesign, after: EditorDesign): string | undefined {
  const product = runnerProduct(studioCtx, after);
  if (runnerProduct(studioCtx, before).key === product.key) return undefined;
  const was = drawerBoxesOf(studioCtx, before), now = drawerBoxesOf(studioCtx, after), { wallMm } = runnerBoards(product);
  if (was.board === now.board && was.wallsMm.join() === now.wallsMm.join()) return undefined;
  const board = findDecor(studioCtx, now.board)?.name ?? now.board, { named } = drawerBoxMakingOf(now.built);
  return `Drawer boxes: ${board}, ${now.wallsMm.join(' and ')} mm, ${named}. This runner takes walls of ${wallMm.min} to ${wallMm.max} mm.`;
}

/** Each other runner the business offers, as the piece's drawers would be on it: why they cannot be, by id, and what would
 * come with the ones they can. */
export function runnerChoices(studioCtx: StudioContext, design: EditorDesign): { readonly refused: Readonly<Record<string, string>>; readonly said: Readonly<Record<string, string>> } {
  const refused: Record<string, string> = {}, said: Record<string, string> = {};
  for (const { key } of offeredRunners(studioCtx)) {
    if (key === runnerProduct(studioCtx, design).key) continue;
    const move = moveToRunner(studioCtx, design, key);
    if (move.ok === false) { refused[key] = move.why; continue; }
    const with_ = boxesChangedSaid(studioCtx, design, move.design);
    if (with_) said[key] = with_;
  }
  return { refused, said };
}
