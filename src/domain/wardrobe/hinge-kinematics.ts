/**
 * Real concealed-hinge planar kinematics (Blum CLIP top BLUMOTION reference geometry).
 *
 * Coordinate convention in hinge-local millimetres (mirrored across x = 0 for right-hinged doors):
 *   x = 0  upright inner face (+x enters the bay opening; -x crosses into/past the upright)
 *   z = 0  carcass front edge (+z forward out of the cabinet; -z back into the carcass)
 *
 * Reference configurations (published Blum catalog data):
 * - Zero-protrusion 155° (`zero`, `wide`): Blum 71B7550 (full overlay, 0 mm crank, MD = 0 mm)
 *   and 71B7650 (half overlay / twin, 9.5 mm crank, MD = 0 mm; inset with MD = 9 mm).
 *   Cup Ø35 × 11.7 mm (13 mm bore), TB = 5 mm (fromEdge = 22.5 mm), System 32 line = 37 mm.
 *   Published clearance points (18 mm door, TB = 5 mm, R = 1 mm):
 *     • Minimum reveal F during opening: 0.5 mm (16 mm), 0.9 mm (18–19 mm), 1.7 mm (20 mm),
 *       2.4 mm (22 mm), 3.4 mm (24 mm).
 *     • Door protrusion past upright inner face at 90° and 155°: 0 mm at nominal plate height.
 * - Standard 110° (`standard`) and 95° (`thick`, `glass`, `corner`): Blum 71B3550/71B3650/71B3750.
 *   Published clearance points (18–19 mm door, TB = 5 mm):
 *     • Minimum reveal F: 0.9 mm (18–19 mm), 1.7 mm (22 mm), 2.4 mm (24 mm).
 *     • Door protrusion at 90°: ~12 mm into clear opening (full/half overlay, MD = 0 mm).
 *
 * Model limits:
 *   This is a calibrated analytical trajectory matched to the published closed pose, minimum
 *   reveal F across 0°–90°, 90° protrusion, and full-open stop, paired with a rigid 2-bar IK
 *   linkage solver for the visible scissor/4-bar arms. It does not model exact stamped-steel
 *   link tolerances, soft-close cam forces, or ±2 mm post-install adjustment screw offsets.
 */
export type HingeCranking = 'full' | 'half' | 'inset';

/**
 * Hardware-family geometry parameters (millimetres unless noted) for concealed hinges.
 * Defaults match Blum CLIP top BLUMOTION 155° / 110°; multi-tenant workshops using other
 * hardware families (Hettich Sensys, Grass Tiomos, Salice) can override any field via `spec`.
 */
export interface HingeGeometrySpec {
  readonly cupDiameterMm: number;
  readonly plateBaseThicknessMm: number;
  readonly insetPlateHeightMm: number;
  readonly standardProtrusion90Mm: number;
  readonly zeroClearZMm: number;
  readonly zeroThrowStartRatio: number;
  readonly scissorLinkMm: number;
  readonly crankFullArmMm: number;
  readonly crankHalfArmMm: number;
  readonly crankInsetArmMm: number;
  readonly glassClampOffsetMm: number;
}

export const DEFAULT_HINGE_SPEC: HingeGeometrySpec = Object.freeze({
  cupDiameterMm: 35,
  plateBaseThicknessMm: 8.5,
  insetPlateHeightMm: 9,
  standardProtrusion90Mm: 12,
  zeroClearZMm: 5.0,
  zeroThrowStartRatio: 0.74,
  scissorLinkMm: 26,
  crankFullArmMm: 2.5,
  crankHalfArmMm: 5.5,
  crankInsetArmMm: 9.5,
  glassClampOffsetMm: 18,
});

export interface HingeKinematicsConfig {
  readonly kind: string;
  readonly cranking: HingeCranking;
  /** Door leaf thickness FD, mm. */
  readonly doorThicknessMm: number;
  /** Overlay FA past the upright inner face toward the upright edge, mm (negative for inset). */
  readonly overlayMm: number;
  /** Design reveal R between neighbouring leaves or to the carcass, mm. */
  readonly revealMm: number;
  /** Gap g between carcass front edge and closed door back face, mm (negative for inset). */
  readonly standoffMm: number;
  /** Distance from door hinge edge to cup centre (TB + 17.5), mm. 0 for glass clamp. */
  readonly cupFromEdgeMm: number;
  /** Cup boring distance TB from door hinge edge to cup rim, mm. */
  readonly cupDrillingDistanceMm: number;
  /** How deep the cup is bored into the door's back, mm: the only room steel has inside the door. 0 where none is known. */
  readonly cupDepthMm: number;
  /** Mounting plate spacer height MD (0, 3, 6 or 9 mm). */
  readonly plateHeightMm: number;
  /** How far the mounting plate stands back from the carcass front edge, mm (plateSetback). */
  readonly plateSetbackMm: number;
  /** Upright inner face X in the motion's cabinet-local cm frame. */
  readonly uprightFaceX: number;
  /** Carcass front edge Z in the motion's cabinet-local cm frame. */
  readonly carcassFrontZ: number;
  /** Closed door hinge-edge X in cabinet-local cm. */
  readonly hingeEdgeX: number;
  /** Closed door back-face Z in cabinet-local cm. */
  readonly doorBackZ: number;
  /** Opening stop angle, radians. */
  readonly maxAngleRad: number;
  /** Hardware-family geometry parameters (defaults to DEFAULT_HINGE_SPEC). */
  readonly spec: HingeGeometrySpec;
}

export interface SwingTransform {
  readonly rotY: number;
  readonly dx: number;
  readonly dz: number;
}

export interface HingeLinkagePose {
  readonly plateAnchorMm: readonly [number, number];
  readonly armKnuckleMm: readonly [number, number];
  readonly armInnerMm: readonly [number, number];
  readonly cupCenterMm: readonly [number, number];
  readonly cupOuterMm: readonly [number, number];
  readonly cupInnerMm: readonly [number, number];
  readonly midJointMm: readonly [number, number] | null;
  readonly cupNormalMm: readonly [number, number];
  readonly isZeroProtrusion: boolean;
  readonly isGlassClamp: boolean;
}

const ss = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export const isZeroProtrusionKind = (kind: string): boolean =>
  kind === 'zero' || kind === 'wide' || kind === 'widest';

export interface HingeConfigInput {
  readonly kind: string;
  readonly doorThicknessCm: number;
  readonly revealCm: number;
  readonly uprightFaceX: number;
  readonly carcassFrontZ: number;
  readonly hingeEdgeX: number;
  readonly doorBackZ: number;
  readonly dir: 1 | -1;
  readonly cupFromEdgeMm: number | null;
  /** The hinge's cup depth, mm (hinges.ts `cup.depth`); absent or null: nothing of the hinge goes into the door. */
  readonly cupDepthMm?: number | null | undefined;
  readonly plateSetbackMm: number;
  readonly maxAngleRad: number;
  readonly plateHeightMm?: number | undefined;
  readonly spec?: Partial<HingeGeometrySpec> | undefined;
}

/** How far behind the upright's front edge a hinge's plate is screwed, mm: on its System 32 `line` for a door over the
 * carcass; as much further back as a door stands inside it (`standoffMm` negative), since the arm reaches the same way
 * to the door's back. */
export const plateSetback = (line: number, standoffMm: number) => line + Math.max(0, -standoffMm);

/** How far behind the upright's front edge a hinge's plate reaches, cm, screwed at `setbackMm` (plateSetback). */
export const hingeBehind = (setbackMm: number) => (setbackMm + 12) / 10;

/** How high a hinge's plate and arm stand, about the height its cup is bored at. Centimetres. */
export const hingeRise = (yCm: number) => ({ y0: yCm - 2.6, y1: yCm + 2.6 });

/** Derive the full mounting configuration from the actual door and upright geometry. */
export function buildHingeConfig(input: HingeConfigInput): HingeKinematicsConfig {
  const spec: HingeGeometrySpec = input.spec ? { ...DEFAULT_HINGE_SPEC, ...input.spec } : DEFAULT_HINGE_SPEC;
  const doorThicknessMm = input.doorThicknessCm * 10;
  const overlayMm = input.dir * (input.uprightFaceX - input.hingeEdgeX) * 10;
  const standoffMm = (input.doorBackZ - input.carcassFrontZ) * 10;
  const cranking: HingeCranking = overlayMm < -0.5 ? 'inset' : overlayMm < 12 ? 'half' : 'full';
  const cupFromEdgeMm = input.cupFromEdgeMm ?? 0;
  const cupDrillingDistanceMm = input.cupFromEdgeMm !== null ? Math.max(3, cupFromEdgeMm - spec.cupDiameterMm / 2) : 0;
  const plateHeightMm = input.plateHeightMm ?? (cranking === 'inset' && isZeroProtrusionKind(input.kind) ? spec.insetPlateHeightMm : 0);
  return {
    kind: input.kind,
    cranking,
    doorThicknessMm,
    overlayMm,
    revealMm: input.revealCm * 10,
    standoffMm,
    cupFromEdgeMm,
    cupDrillingDistanceMm,
    cupDepthMm: input.cupFromEdgeMm !== null ? Math.max(0, input.cupDepthMm ?? 0) : 0,
    plateHeightMm,
    plateSetbackMm: plateSetback(input.plateSetbackMm, standoffMm),
    uprightFaceX: input.uprightFaceX,
    carcassFrontZ: input.carcassFrontZ,
    hingeEdgeX: input.hingeEdgeX,
    doorBackZ: input.doorBackZ,
    maxAngleRad: input.maxAngleRad,
    spec,
  };
}

/**
 * Position of the door's back-hinge corner BH = (xBH, zBH) in hinge-local mm at opening angle `theta` (rad).
 * Any point (u, v) on the door (u along width from hinge edge, v from back face toward front face) is at:
 *   x(u, v) = xBH + u * cos(theta) - v * sin(theta)
 *   z(u, v) = zBH + u * sin(theta) + v * cos(theta)
 */
export function hingePoseMm(theta: number, cfg: HingeKinematicsConfig): readonly [number, number] {
  const a = Math.max(0, Math.min(cfg.maxAngleRad, theta));
  const { doorThicknessMm: FD, overlayMm: FA, standoffMm: g, cupDrillingDistanceMm: TB, plateHeightMm: MD } = cfg;
  const s = Math.sin(a), c = Math.cos(a);
  const u90 = Math.min(1, a / (Math.PI / 2));

  // Small outward edge-swing bump during early opening (0..60°), matching Blum F table:
  // increases with door thickness FD and decreases slightly with cup boring distance TB.
  const fBump = Math.max(0, (FD - 15) * 0.12 - (TB - 5) * 0.05) * Math.sin(Math.min(a, Math.PI / 2) * 2);

  if (isZeroProtrusionKind(cfg.kind)) {
    const nominalMD = cfg.cranking === 'inset' ? cfg.spec.insetPlateHeightMm : 0;
    const protrusion90 = Math.max(0, MD - nominalMD);
    const dx90 = protrusion90 - (-FA + FD);
    // Forward scissor throw clears the closed adjacent door (z = g + FD) before the outward throw ramps in.
    const clearZ = (g < 0 ? -g : 0) + cfg.spec.zeroClearZMm;
    const zThrow = clearZ * Math.sin(Math.min(a, Math.PI * 0.75) * (2 / 3));
    const throwStart = cfg.spec.zeroThrowStartRatio;
    const mainThrow = ss((u90 - throwStart) / (1 - throwStart));
    if (a <= Math.PI / 2) {
      return [
        -FA + FD * s + dx90 * mainThrow - fBump * (1 - mainThrow),
        g + FD * (1 - c) + zThrow,
      ];
    }
    const past90 = a - Math.PI / 2;
    const zBH90 = g + FD + clearZ * Math.sin(Math.PI / 3);
    return [
      protrusion90 - 6 * Math.sin(past90),
      zBH90 - 4 * (1 - Math.cos(past90)),
    ];
  }

  // Standard 4-bar concealed hinge (110° standard, 95° thick / glass / corner):
  // Protrudes ~12 mm into clear opening at 90° (Blum 71B3550/3650); inset pulls forward out of carcass first.
  const pullOut = g < 0 ? (-g + 2) * Math.sin(Math.min(a, Math.PI / 2)) : 1.5 * Math.sin(Math.min(a, Math.PI / 2));
  const targetP90 = Math.max(-FA + FD, cfg.spec.standardProtrusion90Mm + MD);
  const dx90 = (targetP90 - (-FA + FD)) * ss(u90);
  return [
    -FA + FD * s + dx90 - fBump,
    g + FD * (1 - c) + pullOut,
  ];
}

/**
 * Rigid-body transform of a swinging door around its closed `pivot` in cabinet-local cm.
 * Shared by collision solving (front-travel.ts), the editor viewport, and Make 3D.
 */
export function swingPose(
  motion: { readonly pivot: readonly [number, number]; readonly dir: 1 | -1; readonly angle: number; readonly hinge?: HingeKinematicsConfig | undefined },
  travel: number,
): SwingTransform {
  const theta = motion.angle * travel;
  const rotY = -motion.dir * theta;
  const cfg = motion.hinge;
  if (!cfg) return { rotY, dx: 0, dz: 0 };
  const [xBHmm, zBHmm] = hingePoseMm(theta, cfg);
  const bhX = cfg.hingeEdgeX, bhZ = cfg.doorBackZ;
  const bhXNow = cfg.uprightFaceX + motion.dir * (xBHmm / 10);
  const bhZNow = cfg.carcassFrontZ + zBHmm / 10;
  const [px, pz] = motion.pivot;
  const c = Math.cos(rotY), s = Math.sin(rotY);
  return {
    rotY,
    dx: bhXNow + (px - bhX) * c + (pz - bhZ) * s - px,
    dz: bhZNow - (px - bhX) * s + (pz - bhZ) * c - pz,
  };
}

/** Exact 2-bar circle-circle elbow solver for the zero-protrusion scissor knuckle. */
function solveElbow(
  a: readonly [number, number],
  b: readonly [number, number],
  l1: number,
  l2: number,
  bendSign: 1 | -1,
): readonly [number, number] {
  const vx = b[0] - a[0], vz = b[1] - a[1];
  const dist = Math.max(1e-4, Math.hypot(vx, vz));
  const clamped = Math.min(dist, l1 + l2 - 0.05);
  const along = Math.max(0, Math.min(l1, (l1 * l1 - l2 * l2 + clamped * clamped) / (2 * clamped)));
  const perp = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const ux = vx / dist, uz = vz / dist;
  return [
    a[0] + ux * along + bendSign * (-uz) * perp,
    a[1] + uz * along + bendSign * ux * perp,
  ];
}

/** The room a joint's pin and its links take round its centre, mm: kept between the joint and the wood. */
const JOINT_ROOM_MM = 4;

/**
 * A joint kept where steel can be: behind the door's back, in the cup bored in it, or past its hinge edge. The two rigid
 * links alone fold up to their own length into the door when it is shut, and out through its face. So a joint is no
 * further forward of the door's back than there is room for it where it stands along the door: none over the wood, the
 * cup's depth in the cup (less toward its rim), and as much past the hinge edge as it stands clear of that edge. The room
 * changes evenly along the door, so the joint never jumps as the door swings.
 * `bh` is the door's back-hinge corner, `c` and `s` the cosine and sine of its angle (hingePoseMm).
 */
function clearOfDoor(p: readonly [number, number], bh: readonly [number, number], c: number, s: number, cfg: HingeKinematicsConfig): readonly [number, number] {
  // On the door: u along it from its hinge edge, v from its back face toward its front.
  const u = (p[0] - bh[0]) * c + (p[1] - bh[1]) * s, v = -(p[0] - bh[0]) * s + (p[1] - bh[1]) * c;
  const rim = cfg.spec.cupDiameterMm / 2 - JOINT_ROOM_MM, depth = Math.min(cfg.cupDepthMm, cfg.doorThicknessMm) - JOINT_ROOM_MM;
  const room = u <= 0 ? -u : Math.max(0, Math.min(depth, rim - Math.abs(u - cfg.cupFromEdgeMm)));
  if (v <= room) return p;
  return [bh[0] + u * c - room * s, bh[1] + u * s + room * c];
}

/**
 * Exact 2D linkage geometry (in hinge-local mm) connecting the fixed mounting plate on the upright
 * to the moving cup/clamp in the door at opening angle `theta` (rad).
 */
export function hingeLinkagePose(theta: number, cfg: HingeKinematicsConfig): HingeLinkagePose {
  const a = Math.max(0, Math.min(cfg.maxAngleRad, theta));
  const [xBH, zBH] = hingePoseMm(a, cfg);
  const c = Math.cos(a), s = Math.sin(a);
  const isZero = isZeroProtrusionKind(cfg.kind);
  const isGlass = cfg.kind === 'glass';

  const plateHeight = cfg.spec.plateBaseThicknessMm + cfg.plateHeightMm;
  const plateAnchorMm: readonly [number, number] = [0, -cfg.plateSetbackMm];
  // Hinge arm projects forward from the mounting plate to the front knuckle near the carcass edge.
  const crankArm = cfg.cranking === 'half' ? cfg.spec.crankHalfArmMm : cfg.cranking === 'inset' ? cfg.spec.crankInsetArmMm : cfg.spec.crankFullArmMm;
  const armX = plateHeight + crankArm;
  // For a door inside the carcass it all stands that much further back, behind the door.
  const behind = Math.min(0, cfg.standoffMm);
  const armKnuckleMm: readonly [number, number] = [armX, behind - 6];
  const armInnerMm: readonly [number, number] = [armX + 2.5, behind - 16];

  const cupU = isGlass ? cfg.spec.glassClampOffsetMm : cfg.cupFromEdgeMm;
  const cupCenterMm: readonly [number, number] = [xBH + cupU * c, zBH + cupU * s];
  const cupOuterMm: readonly [number, number] = [xBH + (cupU - 7) * c, zBH + (cupU - 7) * s];
  const cupInnerMm: readonly [number, number] = [xBH + (cupU + 6) * c, zBH + (cupU + 6) * s];
  const cupNormalMm: readonly [number, number] = [-s, c];

  // For zero-protrusion 7-joint hinges, solve the central scissor knuckle between armKnuckle and cupOuter
  // so the two scissor arms unfold visibly without detaching or stretching; folded, it lies in the cup, never in the wood.
  const midJointMm = isZero ? clearOfDoor(solveElbow(armKnuckleMm, cupOuterMm, cfg.spec.scissorLinkMm, cfg.spec.scissorLinkMm, -1), [xBH, zBH], c, s, cfg) : null;

  return {
    plateAnchorMm,
    armKnuckleMm,
    armInnerMm,
    cupCenterMm,
    cupOuterMm,
    cupInnerMm,
    midJointMm,
    cupNormalMm,
    isZeroProtrusion: isZero,
    isGlassClamp: isGlass,
  };
}

/**
 * 3D bounding box (in cabinet-local cm) of the fixed hinge mounting plate and clipped arm
 * protruding into the bay from the upright's inner face at height `yCm`.
 * Included as a static obstacle in `solveFrontTravel` so drawers cannot pass through steel hardware.
 */
export function hingeFixedBox(
  cfg: HingeKinematicsConfig,
  dir: 1 | -1,
  yCm: number,
): { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number } {
  const plateHeight = cfg.spec.plateBaseThicknessMm + cfg.plateHeightMm;
  const crankArm = cfg.cranking === 'half' ? cfg.spec.crankHalfArmMm : cfg.cranking === 'inset' ? cfg.spec.crankInsetArmMm : cfg.spec.crankFullArmMm;
  const armReachCm = (plateHeight + crankArm + 5) / 10;
  const a = cfg.uprightFaceX, b = a + dir * armReachCm;
  return {
    x0: Math.min(a, b),
    x1: Math.max(a, b),
    ...hingeRise(yCm),
    z0: cfg.carcassFrontZ - hingeBehind(cfg.plateSetbackMm),
    z1: cfg.carcassFrontZ + Math.min(0, cfg.standoffMm) / 10 - 0.2,
  };
}

/** Validate a hinge configuration against published clearance metrics across its entire opening range. */
export function verifyHingeClearance(cfg: HingeKinematicsConfig): {
  readonly minRevealMm: number;
  readonly protrusionAt90Mm: number;
  readonly protrusionAtMaxMm: number;
  readonly clearsCarcass: boolean;
} {
  let minRevealMm = 0;
  let clearsCarcass = true;
  const maxDeg = Math.round(cfg.maxAngleRad * 180 / Math.PI);
  for (let deg = 0; deg <= Math.min(90, maxDeg); deg += 1) {
    const th = deg * Math.PI / 180;
    const [xBH, zBH] = hingePoseMm(th, cfg);
    const s = Math.sin(th), c = Math.cos(th);
    for (let v = 0; v <= cfg.doorThicknessMm; v += 0.5) {
      const px = xBH - v * s;
      const pz = zBH + v * c;
      if (pz >= cfg.standoffMm - 0.01 && pz <= cfg.standoffMm + cfg.doorThicknessMm + 0.01) {
        const out = -cfg.overlayMm - px;
        if (out > minRevealMm) minRevealMm = out;
      }
      if (px > -18 && px < 0 && pz < -0.1 && cfg.standoffMm >= 0) clearsCarcass = false;
    }
  }
  const [x90] = hingePoseMm(Math.min(Math.PI / 2, cfg.maxAngleRad), cfg);
  const [xMax] = hingePoseMm(cfg.maxAngleRad, cfg);
  return {
    minRevealMm: Math.round(minRevealMm * 100) / 100,
    protrusionAt90Mm: Math.round(x90 * 100) / 100,
    protrusionAtMaxMm: Math.round(xMax * 100) / 100,
    clearsCarcass,
  };
}
