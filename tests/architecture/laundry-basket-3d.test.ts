import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pieceRunner } from '../../src/catalogue/domain/hardware/piece-runner';
import * as THREE from 'three';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenShelfSpan } from '../../src/furniture/domain/kitchen/kitchen-shelves';
import { drawerPull } from '../../src/build/domain/front-motions';
import { backFaceOf } from '../../src/furniture/domain/wardrobe/carcass';
import { createKitchenFittingRenderer } from '../../src/view-3d/presentation/kitchen-fitting-renderer';
import { slidingPart } from '../../src/view-3d/presentation/drawer-slide';

for (const preset of ['laundry-baskets', 'laundry-tower', 'laundry-cleaning']) {
  test(preset + ' pulls the wire basket and front together on fixed runners', () => {
    const design = createKitchenDesign(PLATFORM_STUDIO, preset === 'laundry-baskets' ? 'base' : 'tall', preset);
    const M = (color: string) => new THREE.MeshStandardMaterial({ color });
    const front = M('#fff'), sw = design.w - 3.6;
    let floor = 10, count = 0;
    for (const item of design.secs[0]!) {
      const y = floor;
      floor += item.h;
      if (item.k !== 'basket') continue;
      count++;
      const group = new THREE.Group();
      const renderer = createKitchenFittingRenderer({ studioCtx: PLATFORM_STUDIO, runner: pieceRunner(PLATFORM_STUDIO, {}),
        group, d: design.d, rearFace: backFaceOf(PLATFORM_STUDIO, design), unit: design.unit,
        materials: { front, inside: M('#eee'), M }, reveal: .3,
        shelfSpan: (x0, x1) => kitchenShelfSpan(PLATFORM_STUDIO, design, x0, x1),
        box(w,h,d,x,cy,z,material,parent = group) {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
          mesh.position.set(x,cy,z);
          parent.add(mesh);
          return mesh;
        },
      });
      renderer.kitchenFitting(item, 0, y, sw, { bottom: 10, top: design.h - 2 });
      const { part, travel } = slidingPart(group, 0);
      assert.ok(part !== group, 'cabinet runners must stay behind when the basket opens');
      assert.equal(travel, drawerPull(PLATFORM_STUDIO, design));
      const fixed = group.children.filter(o => o !== part);
      assert.equal(fixed.length, 2);
      const panel = part.children.find(o => o instanceof THREE.Mesh && o.material === front);
      assert.ok(panel, 'front mounted on slide');
      const wires = part.children.filter(o => o instanceof THREE.Mesh && o !== panel && o.position.z < design.d / 2);
      const bounds = new THREE.Box3();
      for (const wire of wires) bounds.expandByObject(wire);
      assert.ok(wires.length > 12 && bounds.max.y - bounds.min.y > item.h / 2, 'deep open basket');
      assert.ok(bounds.min.y >= y - .001 && bounds.max.y < floor, 'clears adjacent fittings');
      assert.ok(bounds.min.z >= backFaceOf(PLATFORM_STUDIO, design) - design.d / 2 && bounds.max.z <= design.d / 2 + .001);
      const positions = [...fixed, panel, ...wires].map(o => o.getWorldPosition(new THREE.Vector3()).z);
      part.position.z = travel;
      [...fixed, panel, ...wires].forEach((o,i) => {
        const delta = o.getWorldPosition(new THREE.Vector3()).z - positions[i]!;
        assert.ok(Math.abs(delta - (i < fixed.length ? 0 : travel)) < 1e-5);
      });
    }
    assert.equal(count, preset === 'laundry-baskets' ? 2 : 1);
  });
}
