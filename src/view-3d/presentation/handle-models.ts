import type { FrontStyleDef } from '../../catalogue/domain/wardrobe/front-style-items';
import type { HandleKind } from '../../design/domain/wardrobe/material-choices';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EDGE_LIP_CM, handleCentres, handleExtent, type resolveHandle } from '../../catalogue/domain/wardrobe/handles';
import { mountingDepth } from './front-relief-3d';
import { HANDLE_ENTRY } from '../../catalogue/domain/hardware/handles-hardware';

type Handle = ReturnType<typeof resolveHandle>;
type Shape = { metal: THREE.BufferGeometry[]; pocket?: THREE.BufferGeometry };
type Builder = (span: number, projection: number, extent: ReturnType<typeof handleExtent>) => Shape;

// A handle is built upright about Y, with the door surface at Z = 0. Keep fastenings on Make's centres.
const block = (w: number, h: number, d: number, r: number, x: number, y: number, z: number) =>
  new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y, z);
const turned = (profile: [number, number][], segments = 20) =>
  new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), segments);
const post = (y: number, z: number, radius: number) => turned([
  [0, 0], [radius * 1.42, 0], [radius * 1.42, .11], [radius * 1.28, .17],
  [radius, .19], [radius, z], [0, z],
], 14).rotateX(Math.PI / 2).translate(0, y, 0);

function rail(length: number, radius: number, z: number) {
  const end = length / 2, r = radius;
  return turned([[0, -end], [r * .84, -end], [r, -end + .08], [r, end - .08], [r * .84, end], [0, end]], 16).translate(0, 0, z);
}

const bar: Builder = (span, projection, { along }) => {
  const [grip, foot] = HANDLE_ENTRY.display.model3d.primitives;
  const r = grip!.sizeMm[0] / 20, z = projection - r, p = foot!.sizeMm[0] / 20;
  return { metal: [rail(along, r, z), post(-span / 2, z, p), post(span / 2, z, p)] };
};

/** A continuous curved strap, extruded across its width with a soft edge. */
const bow: Builder = (span, projection, { across }) => {
  const s = new THREE.Shape(), end = span / 2, shoulder = end * .85, z = projection - .1;
  s.moveTo(.1, -end - .36);
  s.bezierCurveTo(z, -shoulder, z, -end * .58, z, 0);
  s.bezierCurveTo(z, end * .58, z, shoulder, .1, end + .36);
  s.lineTo(.1, end - .36);
  s.bezierCurveTo(z - .48, shoulder - .65, z - .48, end * .48, z - .48, 0);
  s.bezierCurveTo(z - .48, -end * .48, z - .48, -shoulder + .65, .1, -end + .36);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: across - .2, bevelThickness: .1, bevelSize: .1, bevelSegments: 3, curveSegments: 8 });
  return { metal: [g.translate(0, 0, .1 - across / 2).rotateY(-Math.PI / 2)] };
};

/** A low rim and a dark well represent an inset pull on the uncut face. Keep the lip flush for passing doors. */
const pocket = (w: number, h: number, x: number): Shape => ({
  metal: [block(w, h, .055, .025, x, 0, .0275)],
  pocket: block(w - .52, h - .56, .035, .015, x, 0, .059),
});

const models: Record<HandleKind, Builder> = {
  bar, full: bar, bow,
  bridge: (span, d, { along, across }) => ({ metal: [
    block(across, along, 1.04, .18, 0, 0, d - .52),
    ...[-1, 1].map(side => block(across, across, d - .45, .16, 0, side * span / 2, (d - .45) / 2)),
  ] }),
  tbar: (_, d, { along, across }) => ({ metal: [post(0, d - across / 2, .54), rail(along, across / 2, d - across / 2)] }),
  knob: (_, d, { across }) => ({ metal: [turned([
    [0, 0], [.78, 0], [.78, .12], [.65, .2], [.56, .28], [.56, d - 1.1],
    [.67, d - .94], [1.38, d - .72], [across / 2, d - .59], [across / 2, d - .13], [1.41, d - .035], [0, d],
  ], 32).rotateX(Math.PI / 2)] }),
  recessed: (_, __, { across, along }) => pocket(across, along, 0),
  profile: (_, __, { across, along }) => pocket(across, along, -(across - EDGE_LIP_CM) / 2),
  edge: (_, d, { along, across }) => ({ metal: [
    block(EDGE_LIP_CM, along, d, .055, 0, 0, d / 2),
    block(across, along, .22, .09, -(across - EDGE_LIP_CM) / 2, 0, d - .11),
  ] }),
};

export function pullModel(handle: Handle, run: number, material: THREE.Material, vertical: boolean, reverse = false, front?: FrontStyleDef) {
  if (handle.none) return null;
  const { kind, size } = handle, centres = handleCentres(kind, size, run);
  const span = size === 'full' ? Math.max(0, 2 * (centres[1] ?? 0)) : (size ?? 0) / 10;
  const extent = handleExtent(handle, run), projection = extent.proud;
  const parts = models[kind.role](span, Math.max(1.5, projection), extent);
  // A supplier's low-profile variant still has room for a shaped grip in local coordinates.
  if (!parts.pocket && projection < 1.5) {
    for (const part of parts.metal) part.scale(1, 1, Math.max(.02, projection) / 1.5);
  }
  // Mounts reach the recessed panel or backing board even when a fixing lands between two slats.
  const depth = mountingDepth(front);
  if (depth && (kind.fixing === 'through' || kind.fixing === 'single')) {
    for (const y of centres) parts.metal.push(new THREE.CylinderGeometry(.34, .34, depth + .04, 12)
      .rotateX(Math.PI / 2).translate(0, y, -depth / 2));
  }
  const group = new THREE.Group();
  // One draw for all turned parts, with the same finish on the posts and the grip.
  const metal = mergeGeometries(parts.metal.map(g => g.index ? g.toNonIndexed() : g))!;
  for (const part of parts.metal) part.dispose();
  const mesh = new THREE.Mesh(metal, material);
  mesh.castShadow = kind.projectionMm > 0;
  group.add(mesh);
  if (parts.pocket) group.add(new THREE.Mesh(parts.pocket, new THREE.MeshStandardMaterial({ color: 0x080705, roughness: .8 })));
  if (!vertical) group.rotation.z = Math.PI / 2;
  if (reverse) group.rotation.z += Math.PI;
  group.userData.handle = true;
  return group;
}
