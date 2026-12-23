import * as THREE from 'three';
import { paxState, type PaxLayout } from '../../../build/domain/pax-assembly';

const PROFILE = 2.15, DIVIDER = .85;
const clamp = (p: number) => Math.min(1, Math.max(0, p));
const ease = (p: number) => { const t = clamp(p); return t * t * (3 - 2 * t); };

/** Purchased-kit hardware, built in the same centimetre frame as Make and sharing its scene and lighting. */
export function createPaxAssembly3d(layout: PaxLayout, layer: number) {
  const { kit: { width: w, height: h }, depth: d, railTop, railBottom, frameWidth, frameHeight, frameDepth } = layout;
  const root = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 18), outline = new THREE.EdgesGeometry(box);
  const ink = new THREE.LineBasicMaterial({ color: 0x2c3032, transparent: true, opacity: .31 });
  const material = (color: number, metalness = 0, roughness = .58) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const cabinet = material(0xc2b7a9), interior = material(0xada599), frame = material(0x687a86, .42, .42);
  const channel = material(0x4e6373, .48, .42), steel = material(0x394751, .38, .42), rubber = material(0x232a2f);
  const infill = material(0xa46e46), catchColor = material(0xb25b21, .22), mat = material(0x6a7475);
  const materials = [cabinet, interior, frame, channel, steel, rubber, infill, catchColor, mat];

  function solid(parent: THREE.Object3D, skin: THREE.Material, x: number, y: number, z: number,
    width: number, height: number, depth: number, geometry: THREE.BufferGeometry = box) {
    const mesh = new THREE.Mesh(geometry, skin);
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth);
    mesh.castShadow = mesh.receiveShadow = true;
    if (geometry === box && (skin === cabinet || skin === frame || skin === infill || skin === channel)) {
      mesh.add(new THREE.LineSegments(outline, ink));
    }
    parent.add(mesh);
    return mesh;
  }
  const plinth = 7.2, t = 1.8;
  // Two pre-assembled frames. The paired uprights at the join are visible as separate parts.
  for (const centre of [-w / 4, w / 4]) {
    const bay = w / 2;
    for (const side of [-1, 1]) solid(root, cabinet, centre + side * (bay - t) / 2, h / 2, 0, t, h, d);
    solid(root, cabinet, centre, h - t / 2, 0, bay - 2 * t, t, d);
    solid(root, cabinet, centre, plinth - t / 2, 0, bay - 2 * t, t, d);
    solid(root, cabinet, centre, (plinth - t) / 2, d / 2 - 2, bay - 2 * t, plinth - t, t);
    solid(root, interior, centre, (h + plinth) / 2, -d / 2 + .4, bay - 2 * t, h - plinth, .6);
  }
  function screw(parent: THREE.Object3D, x: number, y: number, z: number, flip = false) {
    const group = new THREE.Group(); group.position.set(x, y, z);
    if (flip) group.rotateX(Math.PI);
    solid(group, steel, 0, -.67, 0, .22, 1.26, .22, cylinder);
    solid(group, steel, 0, 0, 0, .42, .16, .42, cylinder);
    solid(group, rubber, 0, .087, 0, .46, .018, .075);
    solid(group, rubber, 0, .087, 0, .075, .018, .46);
    parent.add(group);
    return group;
  }
  const joiners = [plinth + 14, h - 14].map(y => {
    const set = screw(root, 0, y, d / 2 - 4); set.rotateZ(Math.PI / 2); return set;
  });
  function rail(top: boolean) {
    const base = new THREE.Group(), y = top ? railTop : railBottom;
    const originZ = d / 2 + 4.1;
    base.name = top ? 'upper-track' : 'lower-track';
    base.position.set(0, y, originZ); root.add(base);
    solid(base, channel, 0, top ? -.64 : -.18, -.4, w, top ? .42 : .45, 7.4);
    for (const leaf of layout.leaves) {
      const z = (top ? leaf.upperAxleZ : leaf.z) - originZ;
      solid(base, steel, 0, top ? -.49 : .12, z, w, .4, 1.65);
      for (const side of [-1, 1]) solid(base, channel, 0, top ? -.16 : .44, z + side * .84, w, .68, .25);
      for (const x of [-w / 2 + 4, w / 2 - 4]) {
        solid(base, rubber, x, top ? 0 : .3, z, 5.2, .65, .95);
        if (!top) solid(base, catchColor, x, .66, z, 1.5, .45, .72);
      }
    }
    const endFixings = [-1, 1].map(side => {
      solid(base, steel, side * (w / 2 - .72), -.25, -2.8, 1.5, 1.5, 3.2);
      const end = screw(base, side * (w / 2 - .8), -.26, -1.25);
      end.rotateX(Math.PI / 2);
      return end;
    });
    const fixing = [...endFixings, ...[-.4, -.16, .16, .4].map(f => screw(base, w * f, top ? -1.03 : .48, -2.05, top))]
      .map(s => ({ screw: s, home: s.position.clone(), axis: new THREE.Vector3(0, 1, 0).applyQuaternion(s.quaternion), rotation: s.quaternion.clone() }));
    return { base, fixing, y, z: originZ };
  }
  const upper = rail(true), lower = rail(false);
  const trims = [-1, 1].map(side => solid(root, frame, side * (w / 2 - .49), (railTop + railBottom) / 2, d / 2 + 4.15, .95, railTop - railBottom, 7.6));
  const topCover = solid(root, frame, 0, railTop + .6, d / 2 + 4, w, 1.7, 7.7);
  const surface = solid(root, mat, 0, .07, d / 2 + frameHeight / 2 + 33, w + 23, .14, frameHeight + 10);
  const frames = layout.leaves.map(leaf => {
    const carrier = new THREE.Group(), face = new THREE.Group();
    carrier.name = leaf.outer ? 'outer-leaf' : 'inner-leaf';
    face.position.z = leaf.z - leaf.upperAxleZ;
    root.add(carrier); carrier.add(face);
    const slats: { member: THREE.Object3D; x: number; y: number; dx: number; dy: number }[] = [];
    function extrusion(x: number, y: number, length: number, vertical: boolean, sign: number) {
      const group = new THREE.Group();
      face.add(group);
      const wide = vertical ? PROFILE : length, tall = vertical ? length : PROFILE;
      solid(group, frame, 0, 0, 0, wide, tall, .5);
      const web = vertical ? .42 : wide, webHeight = vertical ? tall : .42;
      const webX = vertical ? -sign * (PROFILE - .42) / 2 : 0;
      const webY = vertical ? 0 : -sign * (PROFILE - .42) / 2;
      solid(group, frame, webX, webY, -.89, web, webHeight, 1.68);
      solid(group, steel, webX * .84, webY * .84, -.32, vertical ? .16 : wide, vertical ? tall : .16, .22);
      slats.push({ member: group, x, y, dx: vertical ? sign * 9 : 0, dy: vertical ? 0 : sign * 9 });
    }
    for (const dir of [-1, 1]) {
      extrusion(dir * (frameWidth - PROFILE) / 2, -frameHeight / 2, frameHeight, true, dir);
      extrusion(0, dir < 0 ? -frameHeight + PROFILE / 2 : -PROFILE / 2, frameWidth - 2 * PROFILE, false, dir);
    }
    const corners = [-1, 1].flatMap(sign => [0, -frameHeight + PROFILE].map(y => {
      const cap = new THREE.Group(); cap.position.set(sign * (frameWidth / 2 - PROFILE), y - .55, -.95); face.add(cap);
      solid(cap, channel, 0, 0, 0, 2.7, 2.05, .6);
      screw(cap, .45, 0, -.38).rotateX(-Math.PI / 2);
      return cap;
    }));
    const gearAt = frameWidth / 2 - 9;
    const rollers = [-gearAt, gearAt].map(x => {
      const gear = new THREE.Group(); gear.position.x = x; gear.name = 'upper-roller'; carrier.add(gear);
      const reach = face.position.z, rise = leaf.outer ? 1.8 : .9;
      solid(gear, steel, 0, -.72, reach, 4.8, .36, 1.65);
      solid(gear, steel, 0, rise / 2 - .72, reach - .26, 2.8, rise, .4);
      solid(gear, steel, 0, rise - .72, reach / 2, 2.8, .39, reach + .52);
      const wheel = new THREE.Group(); wheel.position.y = .3; gear.add(wheel);
      solid(wheel, rubber, 0, 0, 0, .6, .69, .6, cylinder).rotateX(Math.PI / 2);
      solid(wheel, channel, 0, 0, .37, .25, .13, .25, cylinder).rotateX(Math.PI / 2);
      solid(wheel, steel, 0, .31, .45, .2, .14, .14);
      return { gear, wheel };
    });
    const guides = [-gearAt, gearAt].map(x => {
      const guide = new THREE.Group(); guide.position.x = x; guide.name = 'lower-guide'; face.add(guide);
      solid(guide, steel, 0, .45, leaf.outer ? -.9 : -.55, 4.3, 1.85, 1.7);
      solid(guide, rubber, 0, -.72, 0, 2.6, 1.5, 1.3);
      const lock = solid(guide, catchColor, 0, -.76, -.4, 1.7, .56, .8);
      return { guide, lock };
    });
    const height = (frameHeight - 2 * PROFILE - DIVIDER * 3) / 4;
    const panels = Array.from({ length: 4 }, (_, n) => {
      const home = -frameHeight + PROFILE + n * (height + DIVIDER);
      const pivot = new THREE.Group(); pivot.name = 'infill-panel'; face.add(pivot);
      solid(pivot, infill, 0, height / 2, 0, frameWidth - 2 * PROFILE + .65, height, frameDepth / 2);
      const bar = n < 3 ? solid(face, frame, 0, home + height + DIVIDER / 2, .37, frameWidth - 2 * PROFILE, DIVIDER, 1.55) : null;
      const pins = bar ? [-1, 1].map(side => screw(face, side * (frameWidth / 2 - PROFILE - 2), home + height, -.46)) : [];
      return { pivot, bar, pins, home };
    });
    const retainers = [-1, 1].map(side => {
      const pivot = new THREE.Group();
      pivot.position.set(side * (frameWidth - PROFILE) / 2, -frameHeight / 2, -.93);
      solid(pivot, frame, -side * .67, 0, 0, .84, frameHeight - 2 * PROFILE, .42); face.add(pivot);
      return pivot;
    });
    const cap = solid(face, frame, 0, -PROFILE / 2, -.83, frameWidth - 2 * PROFILE, 1.12, .47);
    return { carrier, slats, rollers, guides, panels, retainers, cap, corners };
  });
  root.traverse(o => { o.layers.set(layer); o.userData.make = true; });

  function mountRail(track: typeof upper, p: number, top: boolean) {
    const placed = ease(p / .52);
    track.base.visible = p > 0;
    track.base.position.set((1 - placed) * 4, track.y + (top ? 9 : -4) * (1 - placed), track.z + 24 * (1 - placed));
    track.fixing.forEach(({ screw, home, axis, rotation }, i) => {
      const t = clamp((p - .54 - i * .052) / .16);
      screw.visible = t > 0;
      screw.position.copy(home).addScaledVector(axis, (1 - t) * 4);
      screw.quaternion.copy(rotation); screw.rotateY(t * Math.PI * 6);
    });
  }
  function show(chapter: number, progress: number) {
    const state = paxState(layout, chapter, progress);
    mountRail(upper, state.upperRail, true); mountRail(lower, state.lowerRail, false);
    joiners.forEach((s, i) => { s.position.x = -(1 - ease(state.join * 2 - i)) * 4; s.visible = state.join > i / 2; });
    trims.forEach(trim => { trim.visible = state.trim > 0; trim.position.z = d / 2 + 4.15 + 13 * (1 - ease(state.trim * 1.7)); });
    topCover.visible = state.trim > .55;
    topCover.position.y = railTop + .6 + 9 * (1 - ease((state.trim - .55) / .45));
    surface.visible = state.leaves.some(leaf => leaf.tilt < -1.5 && leaf.assembled > 0);

    frames.forEach((mesh, n) => {
      const leaf = state.leaves[n]!;
      mesh.carrier.visible = leaf.assembled > 0;
      mesh.carrier.position.set(leaf.x, leaf.y, leaf.z); mesh.carrier.rotation.x = -leaf.tilt;
      const lean = (n === 0 ? 1 : -1) * leaf.adjust * .006;
      mesh.carrier.rotation.z = lean;
      mesh.slats.forEach(({ member, x, y, dx, dy }) => member.position.set(x + (1 - leaf.assembled) * dx, y + (1 - leaf.assembled) * dy, 0));
      mesh.corners.forEach(cap => { cap.visible = leaf.assembled > .8; });
      mesh.rollers.forEach(({ gear, wheel }) => {
        gear.visible = leaf.carriers > 0;
        gear.position.y = (1 - leaf.carriers) * 9 - gear.position.x * Math.tan(lean);
        wheel.rotation.z = (layout.leaves[n]!.x - leaf.x) / .6;
      });
      mesh.guides.forEach(({ guide, lock }, j) => {
        guide.visible = leaf.guides > 0; guide.position.y = -frameHeight + (railBottom - railTop + frameHeight) * ease(1 - leaf.tilt / .13) * Number(leaf.track) + (1 - leaf.guides) * 8;
        lock.position.z = .85 - leaf.locks[n === j ? 0 : 1] * 1.25;
      });
      mesh.panels.forEach(({ pivot, bar, pins, home }, j) => {
        const p = leaf.panels[j]!, into = ease(p / .68), seat = ease((p - .57) / .32);
        pivot.visible = p > 0;
        pivot.position.set(0, home + (1 - seat) * 4.3, (1 - into) * 22);
        pivot.rotation.x = .18 * (1 - seat);
        if (bar) { bar.visible = p > .87; bar.position.z = .37 + 8 * (1 - ease((p - .87) / .13)); }
        pins.forEach(pin => { pin.visible = p > .95; pin.position.z = -.46 + (1 - ease((p - .95) / .05)) * 1.6; });
      });
      const open = leaf.unseal * (1 - leaf.retaining);
      mesh.retainers.forEach((r, i) => { r.rotation.y = (i === 0 ? 1 : -1) * open * Math.PI / 2; });
      mesh.cap.rotation.x = -open * Math.PI / 2;
    });
  }
  return { root, show, visibleExtent() {
    const bounds = new THREE.Box3();
    root.updateWorldMatrix(true, true);
    root.traverseVisible(object => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.computeBoundingBox();
      bounds.union(object.geometry.boundingBox!.clone().applyMatrix4(object.matrixWorld));
    });
    return bounds;
  }, dispose() { box.dispose(); cylinder.dispose(); outline.dispose(); ink.dispose(); materials.forEach(m => m.dispose()); root.parent?.remove(root); } };
}
