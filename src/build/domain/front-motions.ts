import { uprightsAround } from '../../furniture/domain/boards/door-hinges';
import { frontOf } from '../../furniture/domain/boards/board-measures';
import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { isTrayFront } from '../../furniture/domain/wardrobe/shoe-tray';
import { frontMotionKind, piecefronts } from '../../furniture/domain/drawings/fronts';
import { cornerFaceWidths } from '../../furniture/domain/boards/corner-widths';
import { APPLIANCE_KIT_ENTRY, HINGE_ENTRY, LIFT_FITTING_ENTRY } from '../../catalogue/domain/hardware/hardware-registry';
import { pieceRunner } from '../../catalogue/domain/hardware/piece-runner';
import { FRONT_TYPES, frontHangsOn } from '../../furniture/domain/wardrobe/front-types';
import { backFaceOf, type PanelStockDesign } from '../../furniture/domain/wardrobe/carcass';
import { drawerExtension, drawerTravel, pullOutSlides, runnerUnder } from '../../furniture/domain/wardrobe/drawer-runners';
import { resolveHinge } from '../../furniture/domain/wardrobe/hinges';
import { buildHingeConfig, type HingeKinematicsConfig } from '../../furniture/domain/wardrobe/hinge-kinematics';
import { doorFit } from '../../furniture/domain/wardrobe/door-fit';
import { cargoPulloutGeometry, onPulloutFrame } from '../../furniture/domain/kitchen/cargo-pullout';
import type { DrawerBox } from '../../furniture/domain/boards/drawer-box';
import { cargoTravel } from '../../catalogue/domain/make/cargo-travel';
import { clampedFront } from '../../furniture/domain/boards/front-weight';
import { slidingGlides } from './make-sliding';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** How a cut front moves as it opens, in the piece's own centimetres (x from its left face, y from the floor, z from its
 * back). `swing`: about its vertical hinge edge at `pivot` [x, z]. `tilt`: about a horizontal edge, its top (a lift-up
 * flap) or its bottom (a drop-down door), at `pivot` [y, z] on its outer face. `slide`: straight out by `by`; `glide`:
 * along the front by `by`. `angle` is the widest opening, in radians. */
export type Motion = { readonly kind: 'swing'; readonly pivot: readonly [number, number]; readonly dir: 1 | -1; readonly angle: number; readonly hinge?: HingeKinematicsConfig | undefined }
  | { readonly kind: 'tilt'; readonly edge: 'top' | 'bottom'; readonly pivot: readonly [number, number]; readonly angle: number }
  | { readonly kind: 'slide'; readonly by: number } | { readonly kind: 'glide'; readonly by: number };
/** How far a front that pulls out comes out, by the depth of its piece: with a drawer's box on the piece's runners, else on
 * the slides of the set behind it. */
export function drawerPull(studioCtx: StudioContext, design: PanelStockDesign & { d: number }, onBox = true): number {
  const slides = pullOutSlides(studioCtx, design, onBox);
  return drawerTravel(slides, drawerExtension(slides, design.d, backFaceOf(studioCtx, design)));
}

const DEGREE = Math.PI / 180;
const openingDeg = (entry: typeof LIFT_FITTING_ENTRY) => entry.motion && 'maxAngleDeg' in entry.motion ? entry.motion.maxAngleDeg : 90;
/** How far a front that tilts opens, in radians, from the hardware it hangs on: a lift-up flap as far as its lift fitting
 * (LIFT_FITTING_ENTRY), a drop-down door as far as the appliance's own hinges let it fall (APPLIANCE_KIT_ENTRY). */
export const tiltAngle = (edge: 'top' | 'bottom') => openingDeg(edge === 'top' ? LIFT_FITTING_ENTRY : APPLIANCE_KIT_ENTRY) * DEGREE;
/** The turn about the x axis of a front tilted `travel` (0 shut, 1 open) of the way: a flap's lower edge comes out and up,
 * a drop-down door's upper edge out and down. */
export const tiltRotation = (motion: Extract<Motion, { kind: 'tilt' }>, travel: number) => (motion.edge === 'top' ? -1 : 1) * motion.angle * travel;
/** Where a point [y, z] of a tilting front is once it has turned `travel` of the way about its edge. */
export function tiltPoint(motion: Extract<Motion, { kind: 'tilt' }>, travel: number, y: number, z: number): [number, number] {
  const a = tiltRotation(motion, travel), c = Math.cos(a), s = Math.sin(a), [py, pz] = motion.pivot;
  return [py + (y - py) * c - (z - pz) * s, pz + (y - py) * s + (z - pz) * c];
}

/**
 * Each board's motion as the piece opens, null for one that stays. A cut front moves as it opens (fronts.ts
 * frontMotionKind): a side-hung door swings on its hinges (an appliance's door too; a split fridge's two), a lift-up flap
 * tilts about its top, a drop-down door about its bottom, a drawer or pull-out slides out with its box, a sliding door
 * glides. A fixed panel (a blind corner's) and an appliance's own face stay. Door angles are the hinge's (resolveHinge),
 * a tilt's its fitting's (tiltAngle).
 */
export function frontMotions(studioCtx: StudioContext, piece: PlacedPiece, pieces: readonly PlacedPiece[], boards: readonly Board[], drawers: readonly DrawerBox[] = []): (Motion | null)[] {
  const { fronts } = piecefronts(studioCtx, piece.design, cornerFaceWidths(studioCtx, piece, pieces)), out: (Motion | null)[] = boards.map(() => null), reveal = doorFit(studioCtx, piece.design).reveal;
  const runner = pieceRunner(studioCtx, piece.design);
  /** The length of the runner under a box `deep` front to back: longer than the box by what its maker says. */
  const lengthUnder = (deep: number) => { const { lengthMm, boxMm } = runnerUnder(runner, deep); return deep + (lengthMm - boxMm) / 10; };
  boards.forEach((b, i) => {
    if (b.stock !== 'door' && b.stock !== 'front' && !isTrayFront(b)) return;
    // A shoe tray's front slides out with its box, as a drawer's (shoe-tray.ts).
    const f = frontOf(fronts, b), moves = f ? frontMotionKind(f) : b.name === 'Drawer front' || isTrayFront(b) ? FRONT_TYPES.drawer.motion : null;
    if (f && moves === 'swing') {
      const left = (f.hinge ?? 'left') === 'left', dir: 1 | -1 = left ? 1 : -1, edgeX = left ? b.x0 : b.x1;
      const kind = resolveHinge(studioCtx, f, piece.design, clampedFront(studioCtx, piece.design, f, b), piece.sides), angle = kind.angle * DEGREE;
      const { left: upL, right: upR } = uprightsAround(boards, left ? edgeX + 3 : edgeX - 3, b.y0 + 10, piece.design.h), post = left ? upL : upR;
      // An appliance's door hangs on the appliance's own hinges, not on a cup hinge in the carcass: it turns about its edge.
      const hinge = post && frontHangsOn(f.type, !!f.label) === HINGE_ENTRY.key ? buildHingeConfig({
        kind: kind.role, doorThicknessCm: b.z1 - b.z0, revealCm: reveal,
        uprightFaceX: left ? post.b.x1 : post.b.x0, carcassFrontZ: post.b.z1,
        hingeEdgeX: edgeX, doorBackZ: b.z0, dir, cupFromEdgeMm: kind.cup?.fromEdge ?? null, cupDepthMm: kind.cup?.depth ?? null,
        plateSetbackMm: kind.plate.line, maxAngleRad: angle,
      }) : undefined;
      out[i] = { kind: 'swing', pivot: [edgeX, b.z1], dir, angle, hinge };
    } else if (moves === 'tilt-top' || moves === 'tilt-bottom') {
      const edge = moves === 'tilt-top' ? 'top' : 'bottom';
      out[i] = { kind: 'tilt', edge, pivot: [edge === 'top' ? b.y1 : b.y0, b.z1], angle: tiltAngle(edge) };
    } else if (moves === 'slide') {
      const drawer = drawers.find(d => (d.applied ?? d.front) === i);
      const cargo = onPulloutFrame(b) ? cargoPulloutGeometry((b.x0 + b.x1) / 2, b.y0, b.x1 - b.x0, b.y1 - b.y0, piece.design.d) : undefined;
      const travel = cargo ? cargoTravel(cargo) : drawer ? drawerTravel(runner, lengthUnder(boards[drawer.front]!.z0 - boards[drawer.back]!.z0)) : f?.pullsOut ?? drawerPull(studioCtx, piece.design, f?.drawerBox !== false);
      const motion: Motion = { kind: 'slide', by: travel };
      out[i] = motion;
      if (drawer) for (const k of [drawer.front, ...drawer.sides, drawer.back, drawer.bottom]) out[k] = motion;
    }
  });
  for (const [ids, by] of slidingGlides(studioCtx, piece, boards)) {
    const motion: Motion = { kind: 'glide', by };
    for (const i of ids) out[i] = motion;
  }
  return out;
}
