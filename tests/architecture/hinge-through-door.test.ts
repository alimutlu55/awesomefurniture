import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HINGES } from '../../src/domain/wardrobe/hinges';
import { buildHingeConfig, hingeLinkagePose, hingePoseMm, isZeroProtrusionKind } from '../../src/domain/wardrobe/hinge-kinematics';
import { createHingeAssembly3D } from '../../src/presentation/viewport/hinge-3d';

const DEG = Math.PI / 180;
/** How a door is hung on its upright, cm: the upright's inner face at x 0, the carcass front at z 0. */
const MOUNTS = [
  { name: 'full overlay, door on the carcass', hingeEdgeX: -1.65, doorBackZ: 0 },
  { name: 'full overlay, a 2 mm gap', hingeEdgeX: -1.65, doorBackZ: .2 },
  { name: 'half overlay', hingeEdgeX: -.8, doorBackZ: 0 },
  { name: 'inset', hingeEdgeX: .2, doorBackZ: -1.8 },
] as const;
const THICKNESSES = [1.6, 1.8, 2.2];
const configOf = (h: (typeof HINGES)[number], mount: (typeof MOUNTS)[number], t: number, dir: 1 | -1 = 1) => buildHingeConfig({
  kind: h.role, doorThicknessCm: t, revealCm: .3, uprightFaceX: 0, carcassFrontZ: 0, hingeEdgeX: dir * mount.hingeEdgeX,
  doorBackZ: mount.name === 'inset' ? -t : mount.doorBackZ, dir, cupFromEdgeMm: h.cup?.fromEdge ?? null, cupDepthMm: h.cup?.depth ?? null,
  plateSetbackMm: h.plate.line, maxAngleRad: h.angle * DEG,
});

test('a folding hinge keeps its middle joint out of the door except in its cup, shut and through the swing, and never jumps', () => {
  const folding = HINGES.filter(h => isZeroProtrusionKind(h.role));
  assert.ok(folding.length > 0, 'the registry has hinges that fold');
  for (const h of folding) for (const mount of MOUNTS) for (const t of THICKNESSES) {
    const cfg = configOf(h, mount, t), cup = h.cup!;
    let last: readonly [number, number] | null = null;
    // In tenths of a degree: a joint that jumps from one place to another still jumps, however finely the swing is cut.
    for (let tenth = 0; tenth <= h.angle * 10; tenth++) {
      const deg = tenth / 10, th = deg * DEG, pose = hingeLinkagePose(th, cfg), [xBH, zBH] = hingePoseMm(th, cfg), c = Math.cos(th), s = Math.sin(th);
      const [x, z] = pose.midJointMm!;
      // The joint on the door: u along it from its hinge edge, v from its back face toward its front. Millimetres.
      const u = (x - xBH) * c + (z - zBH) * s, v = -(x - xBH) * s + (z - zBH) * c;
      const inDoor = u > .01 && v > .01, inCup = Math.abs(u - cup.fromEdge) <= cup.d / 2 && v <= cup.depth;
      if (last) assert.ok(Math.hypot(x - last[0], z - last[1]) < 2, `${h.key}, ${mount.name}, ${t * 10} mm door: the joint jumps ${Math.hypot(x - last[0], z - last[1]).toFixed(1)} mm at ${deg}°`);
      last = [x, z];
      assert.ok(!inDoor || inCup, `${h.key}, ${mount.name}, ${t * 10} mm door at ${deg}°: the joint is ${v.toFixed(1)} mm into the door, ${u.toFixed(1)} mm from its edge`);
    }
  }
});

test('no part of any hinge shows through the face of a shut door', () => {
  const metal = new THREE.MeshStandardMaterial();
  for (const h of HINGES) for (const mount of MOUNTS) for (const t of THICKNESSES) for (const dir of [1, -1] as const) {
    const cfg = configOf(h, mount, t, dir), face = cfg.doorBackZ + t;
    const { group } = createHingeAssembly3D(cfg, dir, 50, metal, metal);
    group.updateMatrixWorld(true);
    group.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const reach = new THREE.Box3().setFromObject(o).max.z;
      assert.ok(reach <= face + 1e-6, `${h.key}, ${mount.name}, ${t * 10} mm door, hinged ${dir > 0 ? 'left' : 'right'}: a part reaches ${((reach - face) * 10).toFixed(1)} mm in front of the door's face`);
    });
  }
});
