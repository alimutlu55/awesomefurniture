import * as THREE from 'three';
import { FRAME } from '../../../furniture/domain/wardrobe/sliding-doors';
import type { SlidingAssembly, SlidingFilm } from '../../../build/domain/sliding-film';
import type { MakePiece } from '../../../build/domain/make-parts';

const progress = (p: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (p - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Hardware in the normal Make film. The infill meshes belong to Make; they use the same poses as these frames. */
export function createSlidingAssembly3d(piece: MakePiece, assembly: SlidingAssembly, layer: number) {
  const root = new THREE.Group();
  const box = new THREE.BoxGeometry(1, 1, 1), cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
  const metal = new THREE.MeshLambertMaterial({ color: 0x65727c });
  const wheel = new THREE.MeshLambertMaterial({ color: 0x2d3539 });
  const catchMaterial = new THREE.MeshLambertMaterial({ color: 0xa9602b });
  const radius = .48;
  const byBoard = new Map<number, readonly [number, number]>();
  const { width, depth, opening, setup } = assembly;

  function solid(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number,
    w: number, h: number, d: number, geometry: THREE.BufferGeometry = box) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const tracks = assembly.cuts.map(cut => {
    const channel = new THREE.Group(), top = cut.at === 'head', rim = cut.z1 - cut.z0, w = cut.x1 - cut.x0;
    const home = new THREE.Vector3((cut.x0 + cut.x1 - width) / 2, top ? opening.top : opening.floor, (cut.z0 + cut.z1 - depth) / 2);
    // The thin visible flanges meet the panel face. The body of the channel occupies the routed groove.
    const into = top ? 1 : -1;
    solid(channel, metal, 0, into * (cut.depth - .12), 0, w, .22, rim);
    for (const side of [-1, 1]) solid(channel, metal, 0, into * (cut.depth - .08) / 2, side * rim / 2,
      w, cut.depth + .18, .24);
    solid(channel, wheel, 0, -into * .015, 0, w, .035, rim * .55);
    root.add(channel);
    return { channel, home, into };
  });
  const leaves = assembly.leaves.map((leaf, i) => {
    leaf.boards.forEach((id, panel) => byBoard.set(id, [i, panel]));
    const group = new THREE.Group();
    group.name = 'sliding-leaf-' + (i + 1);
    root.add(group);
    const w = leaf.x1 - leaf.x0, h = leaf.y1 - leaf.y0;
    const profiles: { mesh: THREE.Object3D; axis: 'x' | 'y'; rest: number; offset: number; from: number; until: number }[] = [];
    function member(x: number, y: number, w: number, h: number, d: number, axis: 'x' | 'y', offset: number, from: number, until: number) {
      profiles.push({ mesh: solid(group, metal, x, y, 0, w, h, d), axis, rest: axis === 'x' ? x : y, offset, from, until });
    }
    if (leaf.build === 'aluminium') {
      const side = (w - FRAME.stile) / 2, across = w - 2 * FRAME.stile;
      member(-side, -h / 2, FRAME.stile, h, FRAME.depth, 'x', -7, .01, .16);
      member(0, -h + FRAME.rail / 2, across, FRAME.rail, FRAME.depth * .9, 'y', -6, .02, .16);
      leaf.panels.slice(1).forEach((panel, k) => {
        const at = .16 + (k + 1) / leaf.panels.length * .48;
        member(0, panel.y0 - leaf.y1, across, FRAME.transom, FRAME.depth * .8, 'x', 9, at - .04, at + .06);
      });
      member(side, -h / 2, FRAME.stile, h, FRAME.depth, 'x', 7, .54, .74);
      member(0, -FRAME.rail / 2, across, FRAME.rail, FRAME.depth * .9, 'y', 7, .62, .76);
    }
    const where = [-1, 1].map(side => side * (w / 2 - Math.min(8, w / 4)));
    const mechanisms = where.flatMap(x => ['head', 'floor'].map(end => {
      const head = end === 'head', sign = head ? 1 : -1, carries = head === (setup.system.carriage === 'top');
      const gap = head ? setup.system.leafTop : setup.system.leafBottom, edge = head ? 0 : -h;
      const frame = new THREE.Group(), moving = new THREE.Group();
      frame.name = carries ? 'carrying-roller' : 'retaining-guide';
      frame.position.x = x; group.add(frame); frame.add(moving);
      const adjuster = solid(frame, metal, 0, edge - sign * .55, leaf.depth / 2 + .09, .27, .16, .27, cylinder);
      adjuster.rotateX(Math.PI / 2);
      solid(frame, metal, 0, edge - sign * .45, 0, 3.5, 1.05, Math.min(leaf.depth, 1.18));
      const disk = carries
        ? solid(moving, wheel, 0, edge + sign * (gap - radius), 0, radius, .54, radius, cylinder)
        : solid(moving, catchMaterial, 0, edge + sign * gap / 2, 0, .8, gap + .25, .48);
      if (carries) disk.rotateX(Math.PI / 2);
      return { frame, moving, adjuster, disk, sign, carries };
    }));
    const activators = setup.softClose ? [-1, 1].map(side =>
      solid(group, catchMaterial, side * (w / 2 - 7.5), setup.system.leafTop / 2, 0, 1.4, .45, .68)) : [];
    return { group, profiles, mechanisms, activators };
  });
  const dampers = piece.fittings.filter(f => f.kind === 'slidingDamper').map(f => {
    const holder = solid(root, catchMaterial, f.at[0] - width / 2, opening.top - .32, f.at[2] - depth / 2, 9.5, .61, .94);
    return { holder, home: holder.position.y, leaf: f.slidingLeaf ?? -1 };
  });
  root.traverse(o => { o.layers.set(layer); o.userData.make = true; });

  function show(state?: SlidingFilm) {
    root.visible = !!state;
    if (!state) return;
    tracks.forEach(({ channel, home, into }, i) => {
      const p = state.rails[i]!;
      channel.visible = p > 0;
      channel.position.copy(home);
      channel.position.z += 21 * (1 - progress(p, 0, .58));
      channel.position.y -= into * 5 * (1 - progress(p, .47, 1));
    });
    leaves.forEach(({ group, profiles, mechanisms, activators }, i) => {
      const leaf = state.leaves[i]!, { angle, at } = leaf.pose;
      group.position.set(at[0] - width / 2, at[1], at[2] - depth / 2);
      group.rotation.x = angle;
      for (const { mesh, axis, rest, offset, from, until } of profiles) {
        const p = progress(leaf.profiles, from, until);
        mesh.visible = p > 0;
        mesh.position[axis] = rest + offset * (1 - p);
      }
      for (const activator of activators) activator.visible = leaf.adjustment > .45;
      for (const { frame, moving, adjuster, disk, sign, carries } of mechanisms) {
        frame.visible = leaf.gear > 0;
        frame.position.y = sign * 5.5 * (1 - leaf.gear);
        moving.position.y = carries ? 0 : -sign * .24 * (1 - leaf.engagement);
        adjuster.rotation.y = Math.PI * 3 * leaf.adjustment;
        if (carries) disk.rotation.y = -leaf.shift / radius;
      }
    });
    for (const { holder, home, leaf } of dampers) {
      const p = state.leaves[leaf]?.adjustment ?? 0;
      holder.visible = p > 0;
      holder.position.y = home - 5 * (1 - p);
    }
  }
  return {
    root, show,
    board(id: number, state: SlidingFilm | undefined) {
      const entry = byBoard.get(id);
      if (!state || !entry) return;
      const leaf = state.leaves[entry[0]]!;
      return { pose: leaf.pose, progress: leaf.infill[entry[1]]! };
    },
    dispose() {
      root.parent?.remove(root); box.dispose(); cylinder.dispose();
      metal.dispose(); wheel.dispose(); catchMaterial.dispose();
    },
  };
}
