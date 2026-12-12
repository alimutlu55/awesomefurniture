import type { Board } from '../drawings/cabinet-boards';
import { piecefronts } from '../drawings/fronts';
import { cornerFaceWidths } from '../drawings/corner-widths';
import type { PlacedPiece } from '../drawings/room-pieces';
import { RUNNER_ENTRY } from '../hardware/hardware-registry';
import { backFaceOf, type PanelStockDesign } from '../wardrobe/carcass';
import { drawerExtension } from '../wardrobe/drawer-runners';
import { drawerTravel } from '../wardrobe/drawer-mechanism';
import { resolveHinge } from '../wardrobe/hinges';
import { buildHingeConfig, type HingeKinematicsConfig } from '../wardrobe/hinge-kinematics';
import { doorFit } from '../wardrobe/door-layout';
import { cargoPulloutGeometry, onPulloutFrame } from '../kitchen/cargo-pullout';
import type { DrawerBox } from './drawer-box';
import { clampedFront } from './front-weight';
import { frontOf, uprightsAround } from './make-hardware';
import { slidingGlides } from './make-sliding';

export type Motion = { readonly kind: 'swing'; readonly pivot: readonly [number, number]; readonly dir: 1 | -1; readonly angle: number; readonly hinge?: HingeKinematicsConfig | undefined }
  | { readonly kind: 'slide'; readonly by: number } | { readonly kind: 'glide'; readonly by: number };
const OPEN_PULL_RATIO = RUNNER_ENTRY.motion?.kind === 'telescope' ? RUNNER_ENTRY.motion.openPullRatio : .7;
export const drawerPull = (design: PanelStockDesign & { d: number }) => drawerTravel(drawerExtension(design.d, backFaceOf(design)));

export function frontMotions(piece: PlacedPiece, pieces: readonly PlacedPiece[], boards: readonly Board[], drawers: readonly DrawerBox[] = []): (Motion | null)[] {
  const { fronts } = piecefronts(piece.design, cornerFaceWidths(piece, pieces)), out: (Motion | null)[] = boards.map(() => null), reveal = doorFit(piece.design).reveal;
  boards.forEach((b, i) => {
    if (b.stock !== 'door' && b.stock !== 'front') return;
    const f = frontOf(fronts, b);
    if (f?.opens === 'side' && !f.label) {
      const left = (f.hinge ?? 'left') === 'left', dir: 1 | -1 = left ? 1 : -1, edgeX = left ? b.x0 : b.x1;
      const kind = resolveHinge(f, piece.design, clampedFront(piece.design, f, b), piece.sides), angle = kind.angle * Math.PI / 180;
      const { left: upL, right: upR } = uprightsAround(boards, left ? edgeX + 3 : edgeX - 3, b.y0 + 10, piece.design.h), post = left ? upL : upR;
      const hinge = post ? buildHingeConfig({
        kind: kind.role, doorThicknessCm: b.z1 - b.z0, revealCm: reveal,
        uprightFaceX: left ? post.b.x1 : post.b.x0, carcassFrontZ: post.b.z1,
        hingeEdgeX: edgeX, doorBackZ: b.z0, dir, cupFromEdgeMm: kind.cup?.fromEdge ?? null,
        plateSetbackMm: kind.plate.line, maxAngleRad: angle,
      }) : undefined;
      out[i] = { kind: 'swing', pivot: [edgeX, b.z1], dir, angle, hinge };
    } else if (f?.opens === 'pull' || b.name === 'Drawer front') {
      const drawer = drawers.find(d => (d.applied ?? d.front) === i);
      const cargo = onPulloutFrame(b) ? cargoPulloutGeometry((b.x0 + b.x1) / 2, b.y0, b.x1 - b.x0, b.y1 - b.y0, piece.design.d) : undefined;
      const travel = cargo ? cargo.runners.length * OPEN_PULL_RATIO : drawer ? drawerTravel(boards[drawer.front]!.z0 - boards[drawer.back]!.z0) : drawerPull(piece.design);
      const motion: Motion = { kind: 'slide', by: travel };
      out[i] = motion;
      if (drawer) for (const k of [drawer.front, ...drawer.sides, drawer.back, drawer.bottom]) out[k] = motion;
    }
  });
  for (const [ids, by] of slidingGlides(piece, boards)) {
    const motion: Motion = { kind: 'glide', by };
    for (const i of ids) out[i] = motion;
  }
  return out;
}
