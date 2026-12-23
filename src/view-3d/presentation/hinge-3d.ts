import * as THREE from 'three';
import { hingeLinkagePose, type HingeKinematicsConfig } from '../../furniture/domain/wardrobe/hinge-kinematics';
import type { MakePiece } from '../../build/domain/make-parts';

export interface HingeAssembly3D {
  readonly group: THREE.Group;
  readonly fixedGroup: THREE.Group;
  readonly movingGroup: THREE.Group;
  update(thetaRad: number): void;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 18);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function makeBox(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(BOX, mat);
  m.scale.set(w, h, d);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeCyl(r: number, h: number, mat: THREE.Material, axis: 'x' | 'y' | 'z' = 'y'): THREE.Mesh {
  const m = new THREE.Mesh(CYL, mat);
  m.scale.set(r, h, r);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  else if (axis === 'z') m.rotation.x = Math.PI / 2;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Position and orient a horizontal link bar in the XZ plane between 2D points `a` and `b` (cm). */
function placeLink(
  mesh: THREE.Mesh,
  a: readonly [number, number],
  b: readonly [number, number],
  y: number,
  heightCm: number,
  thickCm: number,
) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.max(0.05, Math.hypot(dx, dz));
  mesh.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
  mesh.scale.set(len, heightCm, thickCm);
  mesh.rotation.set(0, -Math.atan2(dz, dx), 0);
}

/**
 * Shared 3D concealed-hinge assembly (mounting plate fixed to the cabinet upright,
 * cup or glass clamp attached to the door, and articulated linkage moving between them).
 *
 * Driven directly by `hingeLinkagePose(theta, cfg)` in cabinet-local cm, so both the
 * editor viewport and Make 3D render the exact same hardware motion as the collision solver.
 */
export function createHingeAssembly3D(
  cfg: HingeKinematicsConfig,
  dir: 1 | -1,
  yCm: number,
  metal: THREE.Material,
  darkMetal?: THREE.Material,
): HingeAssembly3D {
  const pinMat = darkMetal ?? metal;
  const group = new THREE.Group();
  group.userData.hingeAssembly = true;

  const fixedGroup = new THREE.Group();
  const movingGroup = new THREE.Group();
  group.add(fixedGroup, movingGroup);

  // Convert hinge-local mm (x=0 upright inner face, z=0 carcass front) -> cabinet-local cm.
  const toWorld = (pMm: readonly [number, number]): readonly [number, number] => [
    cfg.uprightFaceX + dir * (pMm[0] / 10),
    cfg.carcassFrontZ + pMm[1] / 10,
  ];

  const rest = hingeLinkagePose(0, cfg);
  const platePt = toWorld(rest.plateAnchorMm);
  const armKnuckle = toWorld(rest.armKnuckleMm);
  const armInner = toWorld(rest.armInnerMm);
  const plateHeightCm = (cfg.spec.plateBaseThicknessMm + cfg.plateHeightMm) / 10;

  // 1. Cruciform mounting plate fixed to the upright's inner face on the System 32 line.
  const plateFlange = makeBox(0.24, 5.2, 1.8, metal);
  plateFlange.position.set(cfg.uprightFaceX + dir * 0.12, yCm, platePt[1]);
  fixedGroup.add(plateFlange);

  const plateBoss = makeBox(plateHeightCm, 1.9, 3.6, metal);
  plateBoss.position.set(cfg.uprightFaceX + dir * (plateHeightCm / 2), yCm, platePt[1] + 0.5);
  fixedGroup.add(plateBoss);

  // Two System 32 Euro screw heads at y ± 16 mm.
  for (const dy of [-1.6, 1.6]) {
    const screw = makeCyl(0.32, 0.28, pinMat, 'x');
    screw.position.set(cfg.uprightFaceX + dir * 0.26, yCm + dy, platePt[1]);
    fixedGroup.add(screw);
  }

  // Hinge arm body clipped onto the mounting plate and reaching forward to the knuckle.
  const armRearZ = platePt[1] - 1.1;
  const armLenZ = Math.max(2.0, armKnuckle[1] - armRearZ + 0.3);
  const armBody = makeBox(0.95, 1.5, armLenZ, metal);
  armBody.position.set(armKnuckle[0], yCm, armRearZ + armLenZ / 2);
  fixedGroup.add(armBody);

  // Side/depth adjustment screw detail on the hinge arm.
  const adjScrew = makeCyl(0.22, 0.3, pinMat, 'x');
  adjScrew.position.set(armKnuckle[0] + dir * 0.45, yCm, platePt[1] + 0.8);
  fixedGroup.add(adjScrew);

  // Fixed knuckle pins on the hinge arm.
  const armOuterPin = makeCyl(0.2, 1.65, pinMat, 'y');
  armOuterPin.position.set(armKnuckle[0], yCm, armKnuckle[1]);
  const armInnerPin = makeCyl(0.18, 1.5, pinMat, 'y');
  armInnerPin.position.set(armInner[0], yCm, armInner[1]);
  fixedGroup.add(armOuterPin, armInnerPin);

  // 2. Cup (Ø35 mm bored into door back) or glass clamp attached to the door.
  const cupGroup = new THREE.Group();
  if (rest.isGlassClamp) {
    // Keep the glass/mirror clamp within the door thickness so it never pokes through a 6 mm glass front face.
    const clampD = Math.min(0.45, Math.max(0.25, cfg.doorThicknessMm / 10 - 0.1));
    const clamp = makeBox(3.0, 4.0, clampD, metal);
    clamp.position.set(0, 0, clampD / 2);
    cupGroup.add(clamp);
  } else {
    const cup = makeCyl(cfg.spec.cupDiameterMm / 20, 1.15, metal, 'z');
    cup.position.set(0, 0, 0.58);
    const flange = makeBox(2.2, 5.4, 0.22, metal);
    flange.position.set(-dir * 0.4, 0, -0.06);
    cupGroup.add(cup, flange);
    for (const dy of [-2.25, 2.25]) {
      const earScrew = makeCyl(0.24, 0.24, pinMat, 'z');
      earScrew.position.set(-dir * 0.95, dy, -0.14);
      cupGroup.add(earScrew);
    }
  }
  movingGroup.add(cupGroup);

  // 3. Articulated linkage bars and pivot pins.
  const linkA = makeBox(1, 1.05, 0.36, metal);
  const linkB = rest.isZeroProtrusion ? makeBox(1, 1.05, 0.36, metal) : null;
  const linkInner = makeBox(1, 0.75, 0.28, pinMat);
  const midPin = rest.isZeroProtrusion ? makeCyl(0.24, 1.55, pinMat, 'y') : null;
  const cupOuterPin = makeCyl(0.2, 1.5, pinMat, 'y');
  const cupInnerPin = makeCyl(0.18, 1.3, pinMat, 'y');
  movingGroup.add(linkA, linkInner, cupOuterPin, cupInnerPin);
  if (linkB) movingGroup.add(linkB);
  if (midPin) movingGroup.add(midPin);

  function update(thetaRad: number) {
    const pose = hingeLinkagePose(thetaRad, cfg);
    const cupCenter = toWorld(pose.cupCenterMm);
    const cupOuter = toWorld(pose.cupOuterMm);
    const cupInner = toWorld(pose.cupInnerMm);
    const rotY = -dir * Math.max(0, Math.min(cfg.maxAngleRad, thetaRad));

    cupGroup.position.set(cupCenter[0], yCm, cupCenter[1]);
    cupGroup.quaternion.setFromAxisAngle(Y_AXIS, rotY);

    cupOuterPin.position.set(cupOuter[0], yCm, cupOuter[1]);
    cupInnerPin.position.set(cupInner[0], yCm, cupInner[1]);

    if (pose.midJointMm && linkB && midPin) {
      const mid = toWorld(pose.midJointMm);
      midPin.position.set(mid[0], yCm, mid[1]);
      placeLink(linkA, armKnuckle, mid, yCm + 0.12, 0.95, 0.34);
      placeLink(linkB, mid, cupOuter, yCm - 0.12, 0.95, 0.34);
      placeLink(linkInner, armInner, cupInner, yCm, 0.65, 0.26);
    } else {
      placeLink(linkA, armKnuckle, cupOuter, yCm + 0.1, 0.95, 0.34);
      placeLink(linkInner, armInner, cupInner, yCm - 0.15, 0.65, 0.26);
    }
  }

  update(0);
  return { group, fixedGroup, movingGroup, update };
}

export interface MakeHingeBinding {
  readonly assembly: HingeAssembly3D;
  readonly doorBoard: number;
  readonly postBoard: number | null;
  readonly fittingIndex: number;
  readonly angleRad: number;
}

/** Build moving concealed-hinge 3D assemblies in Make's centered frame from Make's own fittings & motions. */
export function buildMakeHinges(
  piece: MakePiece,
  metal: THREE.Material,
  darkMetal: THREE.Material,
  tag: <T extends THREE.Object3D>(o: T) => T,
  root: THREE.Object3D,
): MakeHingeBinding[] {
  const out: MakeHingeBinding[] = [];
  const halfW = piece.size.w / 2, halfD = piece.size.d / 2;
  piece.fittings.forEach((f, fittingIndex) => {
    if (f.kind !== 'hinge') return;
    const doorBoard = f.boards[0];
    if (doorBoard === undefined) return;
    const motion = piece.motions[doorBoard];
    if (motion?.kind !== 'swing' || !motion.hinge) return;
    const centeredCfg: HingeKinematicsConfig = {
      ...motion.hinge,
      uprightFaceX: motion.hinge.uprightFaceX - halfW,
      carcassFrontZ: motion.hinge.carcassFrontZ - halfD,
      hingeEdgeX: motion.hinge.hingeEdgeX - halfW,
      doorBackZ: motion.hinge.doorBackZ - halfD,
    };
    const assembly = createHingeAssembly3D(centeredCfg, motion.dir, f.at[1], metal, darkMetal);
    tag(assembly.group);
    root.add(assembly.group);
    out.push({ assembly, doorBoard, postBoard: f.boards[1] ?? null, fittingIndex, angleRad: motion.angle });
  });
  return out;
}

export function syncMakeHingeVisibility(
  hinges: readonly MakeHingeBinding[],
  shownFittings: ((index: number) => number | null) | null,
  hidden: ReadonlySet<number>,
) {
  for (const h of hinges) {
    const p = shownFittings ? shownFittings(h.fittingIndex) : 1;
    const showFixed = p !== null && !(h.postBoard !== null && hidden.has(h.postBoard));
    const showMoving = p !== null && !hidden.has(h.doorBoard);
    h.assembly.fixedGroup.visible = showFixed;
    h.assembly.movingGroup.visible = showMoving;
    h.assembly.group.visible = showFixed || showMoving;
  }
}
