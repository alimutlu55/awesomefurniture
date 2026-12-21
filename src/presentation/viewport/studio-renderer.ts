import { pieceWall, selectedPiece } from '../../domain/pieces/pieces';
import * as THREE from 'three';
import { twoViewGeometry } from './two-view-geometry';
import { isInsideCorner, studioBounds, wallExtent, wallFace, wallLine, type Studio, type StudioOpening, type StudioWall } from '../../domain/studio/studio';
import { contactShade, disposeMaps, roomOutline, planks } from './studio-surfaces';
import { createCeilingViews } from './studio-ceilings';
import { WALL_FINISHES, wallAppearance } from '../../domain/studio/studio-paint';
import { isWallUtility, wallUtilitySpec } from '../../domain/studio/wall-utilities';
import { addWallUtilityView } from './wall-utility-views';
import { createFixtureViews } from './fixture-views';
import { createFurnishingViews } from './furnishing-views';
import { createLightShell } from './room-light-shell';
import { wallFaceShape, type FacePoint } from '../../domain/studio/wall-face';
import { CASING_WIDTH } from '../../domain/studio/opening-fit';
import { viewCutaway } from '../../domain/studio/view-cutaway';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** Colours of the room (sRGB). Plain, light finishes so the wardrobe stays the subject. */
const LOOK = Object.freeze({
  cut: '#857a6b', skirting: '#f6f3ee', frame: '#eee9e1', door: '#f3efe7', handle: '#9d978e', glass: '#bcd5df', select: '#2f2a22',
});
/** Height of a wall lowered because it stands between the camera and the room: low enough to see over,
 * tall enough to still read as the room's outline. A camera near eye level would see a stub as a band
 * across the floor, so there it lowers to a line on the floor. */
const STUB = 14;
/** Stub height for how steeply the camera looks down: a line on the floor near eye level, the full stub from above. */
const stubFor = (downward: number) => Math.max(1, Math.min(STUB, STUB * (downward - .1) / .3));
const SKIRTING = { height: 8, depth: 1.5 }, CASING = { width: CASING_WIDTH, depth: 2 }, LEAF = 4;
const linear = (hex: string) => new THREE.Color(hex).convertSRGBToLinear();

/** Where a wardrobe stands: its centre, turn (degrees) and size. Centimetres. */
export interface Footprint { x: number; z: number; angle: number; w: number; d: number }

/** What is selected in the room: drawn with its outline at full height, even while its wall is lowered. */
export type RoomSelection = { readonly kind: 'wall' | 'opening' | 'ceiling' | 'fixture' | 'furnishing'; readonly id: string } | null;
interface WallView { id: string; group: THREE.Group; body: THREE.Group; details: THREE.Group; cap: THREE.Mesh; height: number; lift: number }

/** Draws the studio around the wardrobes. Walls between the camera and the room lower to a short cut
 * stub, so nothing ghosts over the wardrobes; the ceiling shows only from inside the room. `sync`
 * rebuilds when the room changes (keeping how far each wall is lowered); `frame` runs every frame.
 * Centimetres, scene axes. */
export function createStudioRenderer(studioCtx: StudioContext, scene: THREE.Scene) {
  requireStudioCtx(studioCtx, 'createStudioRenderer');
  const root = new THREE.Group();
  root.name = 'studio';
  scene.add(root);
  let key = '', walls: WallView[] = [], hits: THREE.Object3D[] = [], ceiling: THREE.Mesh | null = null, outline: { x: number; z: number }[] = [];
  let selection: RoomSelection = null, selected: THREE.Object3D | null = null, room: Studio | undefined;
  const boards = planks(), materials = new Map<string, THREE.MeshStandardMaterial>();
  /** Shared materials: rebuilding during a drag reuses them. */
  const material = (color: string, options: THREE.MeshStandardMaterialParameters = {}) => {
    const id = color + JSON.stringify(options);
    let m = materials.get(id);
    // Matte plaster and paint: they take the light but barely reflect the environment.
    if (!m) { m = new THREE.MeshStandardMaterial({ color: linear(color), roughness: .92, metalness: 0, envMapIntensity: .35, ...options }); materials.set(id, m); }
    return m;
  };
  // Lacquered oak boards: a soft reflection of the room, not a mirror.
  const floorMaterial = new THREE.MeshStandardMaterial({ ...boards, normalScale: new THREE.Vector2(.45, .45), roughness: .9, envMapIntensity: .45, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const shade = contactShade();
  const shadeMaterial = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  /** A shading quad: dark along its first edge (a0 to a1), fading out towards the opposite edge. */
  const shadeQuad = (a0: number[], a1: number[], b1: number[], b0: number[]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([...a0, ...a1, ...b1, ...b0], 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const mesh = new THREE.Mesh(geometry, shadeMaterial);
    mesh.renderOrder = 1;
    return mesh;
  };
  // A downlight: a white trim ring around a warm, glowing lens, facing down.
  const downlight = {
    trim: new THREE.RingGeometry(4.2, 6, 24).rotateX(Math.PI / 2), lamp: new THREE.CircleGeometry(4.2, 24).rotateX(Math.PI / 2),
    trimMaterial: material('#fbfaf7', { side: THREE.DoubleSide }), lampMaterial: new THREE.MeshBasicMaterial({ color: linear('#fff3dc'), side: THREE.DoubleSide, toneMapped: false }),
  };
  const lineMaterial = new THREE.LineBasicMaterial({ color: linear(LOOK.select), toneMapped: false, transparent: true, opacity: .85, depthTest: false });
  // Match the wall paint on every ceiling, with indirect fill to keep downward faces from turning brown.
  const paintMaterial = (wall?: StudioWall, ceiling = false) => {
    const paint = wallAppearance(wall), finish = WALL_FINISHES.find(f => f.id === paint.finish)!;
    return material(paint.color, { roughness: finish.roughness, envMapIntensity: finish.reflection,
      ...(ceiling ? { emissive: linear(paint.color), emissiveIntensity: .3 } : {}) });
  };
  const ceilings = createCeilingViews(scene, id => paintMaterial(room?.walls.find(w => w.id === id), true), lineMaterial);
  const fixtures = createFixtureViews(scene, lineMaterial), furnishings = createFurnishingViews(scene, lineMaterial);

  function clear() {
    root.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose(); });
    root.clear();
    walls = []; hits = []; outline = []; ceiling = null; selected = null;
  }

  let builds = 0;
  let standing: readonly Footprint[] = [];
  function sync(studio: Studio | undefined, footprints: readonly Footprint[] = []) {
    const next = studio ? JSON.stringify([studio, footprints]) : '';
    if (next === key) return;
    key = next;
    builds++;
    room = studio;
    standing = footprints;
    const lifts = new Map(walls.map(v => [v.id, v.lift]));
    clear();
    ceilings.sync(studio);
    fixtures.sync(studio);
    furnishings.sync(studio);
    if (!studio?.walls.length) return;
    outline = roomOutline(studio) ?? [];
    root.add(floor(studio));
    if (outline.length) root.add(ceiling = roof(studio));
    for (const w of studio.walls) {
      const view = wallView(studio, w);
      if (!view) continue;
      root.add(view.group);
      walls.push(view);
      setLift(view, lifts.get(w.id) ?? 1);
    }
    // Daylight comes in through the windows only: the sun sees the room closed, whatever the view lowers or hides.
    if (studio.openings.some(o => o.kind === 'window')) root.add(createLightShell(studio, outline, (w, s, e) => wallSolid(w, s, e, studio.openings.filter(o => o.wall === w.id))));
    drawSelection();
  }

  /** A mirror reflects the room as it stands, not as the view cuts it open: while it renders its reflection every wall
   * stands full height and the ceiling closes the room (mirror-surface.ts), then the view's lowered walls come back. */
  scene.userData.wholeRoom = () => {
    const lifts = walls.map(v => v.lift), roof = ceiling?.visible;
    for (const view of walls) setLift(view, 1);
    if (ceiling) ceiling.visible = true;
    return () => {
      walls.forEach((view, i) => setLift(view, lifts[i]!));
      if (ceiling && roof !== undefined) ceiling.visible = roof;
      // The reflection's render moved the walls' world matrices to full height; the view's own render, which is under
      // way, draws with them, so they are put back now.
      root.updateMatrixWorld(true);
    };
  };
  /** The wall that stands whatever the view: the selected wall, or the wall of the selected opening or wall piece. */
  const keptWall = () => selection?.kind === 'wall' ? selection.id : selection?.kind === 'opening' ? room?.openings.find(o => o.id === selection!.id)?.wall
    : pieceWall(selectedPiece(studioCtx, room, selection), room) ?? undefined;
  /** Lowers the walls the view cuts away (domain/studio/view-cutaway.ts: by itself, those the camera stands behind),
   * smoothly so orbiting never flickers. */
  function frame(camera: THREE.Camera, dt: number, lowered: readonly string[] = viewCutaway(room, [], { eye: camera.position, keep: keptWall() }).walls) {
    const k = 1 - Math.exp(-dt * 12), stub = stubFor(-camera.getWorldDirection(new THREE.Vector3()).y);
    for (const view of walls) {
      const target = lowered.includes(view.id) ? Math.min(1, stub / view.height) : 1;
      if (view.lift !== target) setLift(view, Math.abs(view.lift - target) < .003 ? target : view.lift + (target - view.lift) * k);
    }
    // The ceiling closes the room whenever you look from below it, as in a photograph of the room.
    if (ceiling) ceiling.visible = camera.position.y < ceiling.position.y - 5;
    ceilings.frame(camera, id => (walls.find(v => v.id === id)?.lift ?? 1) > .6);
  }
  function setLift(view: WallView, lift: number) {
    view.lift = lift;
    view.body.scale.y = lift;
    // Doors and windows belong to a standing wall; a lowered one shows its cut top instead.
    view.details.visible = lift > .6;
    view.cap.visible = lift < .999;
    view.cap.position.y = view.height * lift + .35;
  }
  const inside = (x: number, z: number) => {
    let hit = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const a = outline[i]!, b = outline[j]!;
      if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) hit = !hit;
    }
    return hit;
  };

  function wallView(studio: Studio, w: StudioWall): WallView | null {
    const line = wallLine(studio, w);
    if (!line) return null;
    const group = new THREE.Group(), body = new THREE.Group(), details = new THREE.Group();
    group.add(body);
    body.add(details);
    const { start, end } = wallExtent(studio, w, line.length), openings = studio.openings.filter(o => o.wall === w.id);
    const geometry = wallSolid(w, start, end, openings);
    const solid = new THREE.Mesh(geometry, paintMaterial(w));
    solid.userData.studioWall = w.id;
    // Walls take the sun's shadows and cast them: light falls through a window onto the floor.
    solid.receiveShadow = solid.castShadow = true;
    body.add(solid);
    hits.push(solid);
    // The cut top of a lowered wall: a darker band, as in a section drawing.
    const cap = new THREE.Mesh(new THREE.BoxGeometry(end - start, .6, w.thickness + .2), material(LOOK.cut));
    cap.position.set((start + end) / 2, w.height, 0);
    cap.userData.studioWall = w.id;
    group.add(cap);
    const face = w.thickness / 2;
    const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number, m: THREE.Material, parent: THREE.Group, opening?: string) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      mesh.position.set(x, y, z);
      if (opening) { mesh.userData.studioOpening = opening; hits.push(mesh); }
      parent.add(mesh);
    };
    // Skirting on the room side, interrupted by doors and archways. It stays on a lowered wall.
    const floorCuts = openings.filter(o => !isWallUtility(o.kind) && o.sill < 1);
    for (const [s, e] of gaps(start, end, floorCuts)) if (e - s > 1) box(e - s, SKIRTING.height, SKIRTING.depth, (s + e) / 2, SKIRTING.height / 2, face + SKIRTING.depth / 2, material(LOOK.skirting), group);
    // Contact shading: on the floor along the wall's foot, up the foot of the wall, and into joined corners.
    const inside = wallFace(studio, w), fs = inside?.start ?? start, fe = inside?.end ?? end, z = face + .25;
    group.add(shadeQuad([fs, .2, face], [fe, .2, face], [fe, .2, face + 30], [fs, .2, face + 30]));
    body.add(shadeQuad([fs, 0, z], [fe, 0, z], [fe, 28, z], [fs, 28, z]));
    // Where the wall meets the ceiling: a faint shade, seen only while the wall stands.
    details.add(shadeQuad([fs, w.height, z], [fe, w.height, z], [fe, w.height - 22, z], [fs, w.height - 22, z]));
    if (isInsideCorner(studio, w, w.a)) body.add(shadeQuad([fs, 0, z], [fs, w.height, z], [fs + 28, w.height, z], [fs + 28, 0, z]));
    if (isInsideCorner(studio, w, w.b)) body.add(shadeQuad([fe, 0, z], [fe, w.height, z], [fe - 28, w.height, z], [fe - 28, 0, z]));
    const frameM = material(LOOK.frame);
    for (const o of openings) {
      if (isWallUtility(o.kind)) {
        addWallUtilityView(details, hits, w, o, material);
        continue;
      }
      const left = o.offset - o.width / 2, right = o.offset + o.width / 2, top = o.sill + o.height, tall = top - o.sill + (o.sill > 0 ? CASING.width : 0);
      // A wardrobe standing against the wall in front of it hides its room-side trim, which would poke through its back.
      const covered = standing.some(f => covers(f, line, left - CASING.width, right + CASING.width, face + 8));
      // Casings on both faces: sides and head; windows also have a bottom rail.
      for (const side of covered ? [-1] : [1, -1]) {
        const z = side * (face + CASING.depth / 2);
        box(CASING.width, tall, CASING.depth, left - CASING.width / 2, (o.sill + top) / 2, z, frameM, details, o.id);
        box(CASING.width, tall, CASING.depth, right + CASING.width / 2, (o.sill + top) / 2, z, frameM, details, o.id);
        box(o.width + 2 * CASING.width, CASING.width, CASING.depth, o.offset, top + CASING.width / 2, z, frameM, details, o.id);
        if (o.sill > 0) box(o.width + 2 * CASING.width, CASING.width, CASING.depth, o.offset, o.sill - CASING.width / 2, z, frameM, details, o.id);
      }
      if (o.kind === 'door') {
        box(o.width - 1, o.height - 1, LEAF, o.offset, o.height / 2, 0, material(LOOK.door), details, o.id);
        // Two raised panels on each face and a lever handle on a round rose.
        const handle = material(LOOK.handle, { metalness: .7, roughness: .3 }), pw = o.width - 26, upper = (o.height - 40) * .58, lower = o.height - 40 - upper;
        for (const side of [1, -1]) {
          const z = side * (LEAF / 2 + .3);
          if (pw > 10) for (const [ph, py] of [[lower, 12 + lower / 2], [upper, 28 + lower + upper / 2]] as const) box(pw, ph, .6, o.offset, py, z, material('#e6e0d5', { roughness: .8 }), details, o.id);
          box(4.4, 4.4, 1, right - 9, 100, side * (LEAF / 2 + .5), handle, details, o.id);
          box(13, 1.6, 1.6, right - 14, 100, side * (LEAF / 2 + 2), handle, details, o.id);
        }
      } else if (o.kind === 'window') {
        // Daylight: the glass glows like a bright sky through ACES tone mapping, without dark indoor reflections banding across the pane.
        const glassM = material(LOOK.glass, { opacity: .92, transparent: true, roughness: .22, envMapIntensity: .2, depthWrite: false, emissive: linear('#eef6fb'), emissiveIntensity: 2.2 });
        box(o.width, o.height, 1, o.offset, o.sill + o.height / 2, 0, glassM, details, o.id);
        // A sash frame around the glass, with a transom and a mullion.
        const sash = 5, cy = o.sill + o.height / 2;
        box(o.width, sash, 4, o.offset, o.sill + sash / 2, 0, frameM, details, o.id);
        box(o.width, sash, 4, o.offset, o.sill + o.height - sash / 2, 0, frameM, details, o.id);
        box(sash, o.height, 4, left + sash / 2, cy, 0, frameM, details, o.id);
        box(sash, o.height, 4, right - sash / 2, cy, 0, frameM, details, o.id);
        box(o.width, 3, 3, o.offset, cy, 0, frameM, details, o.id);
        if (o.width > 90) box(3, o.height, 3, o.offset, cy, 0, frameM, details, o.id);
        if (!covered) box(o.width + 16, 2.5, 6, o.offset, o.sill - 1.25, face + 3, material(LOOK.skirting), details, o.id);
      }
    }
    group.rotation.y = line.angle * Math.PI / 180;
    group.position.set(line.a.x, 0, line.a.z);
    return { id: w.id, group, body, details, cap, height: w.height, lift: 1 };
  }

  /** The selected wall or opening keeps a full-height outline, so it reads even while its wall is low. */
  function select(next: RoomSelection) {
    if (JSON.stringify(next) === JSON.stringify(selection)) return;
    selection = next;
    drawSelection();
  }
  function drawSelection() {
    if (selected) { selected.parent?.remove(selected); (selected as THREE.LineSegments).geometry.dispose(); selected = null; }
    ceilings.select(selection?.kind === 'ceiling' ? selection.id : null);
    fixtures.select(selection?.kind === 'fixture' ? selection.id : null);
    furnishings.select(selection?.kind === 'furnishing' ? selection.id : null);
    if (!selection || !room || selection.kind === 'ceiling' || selection.kind === 'fixture' || selection.kind === 'furnishing') return;
    const o = selection.kind === 'opening' ? room.openings.find(x => x.id === selection!.id) : undefined;
    const w = room.walls.find(x => x.id === (o ? o.wall : selection!.id)), view = walls.find(v => v.id === w?.id), line = w && wallLine(room, w);
    if (!w || !view || !line) return;
    if (view.lift < 1) setLift(view, 1);
    let geometry: THREE.BufferGeometry;
    if (o) {
      const pad = isWallUtility(o.kind) ? 1 : CASING.width;
      const depth = isWallUtility(o.kind) ? (wallUtilitySpec(o.kind)?.depth ?? 2) : CASING.depth;
      const l = o.offset - o.width / 2 - pad, r = o.offset + o.width / 2 + pad, b = Math.max(0, o.sill - pad), t = o.sill + o.height + pad, z = w.thickness / 2 + depth + .3;
      geometry = new THREE.BufferGeometry().setFromPoints([[l, b, r, b], [r, b, r, t], [r, t, l, t], [l, t, l, b]].flatMap(([x0, y0, x1, y1]) => [new THREE.Vector3(x0, y0, z), new THREE.Vector3(x1, y1, z)]));
    } else {
      const { start, end } = wallExtent(room, w, line.length);
      geometry = new THREE.EdgesGeometry(wallSolid(w, start, end, room.openings.filter(x => x.wall === w.id)), 20);
    }
    selected = new THREE.LineSegments(geometry, lineMaterial);
    selected.renderOrder = 12;
    view.group.add(selected);
  }

  function floor(studio: Studio) {
    const shape = new THREE.Shape(), b = studioBounds(studio)!;
    const points = outline.length ? outline : [{ x: b.x0 - 80, z: b.z0 }, { x: b.x1 + 80, z: b.z0 }, { x: b.x1 + 80, z: b.z1 + 260 }, { x: b.x0 - 80, z: b.z1 + 260 }];
    points.forEach((p, i) => i ? shape.lineTo(p.x, -p.z) : shape.moveTo(p.x, -p.z));
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, floorMaterial);
    mesh.position.y = -.05;
    mesh.receiveShadow = true;
    return mesh;
  }
  function roof(studio: Studio) {
    const shape = new THREE.Shape();
    outline.forEach((p, i) => i ? shape.lineTo(p.x, -p.z) : shape.moveTo(p.x, -p.z));
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    // Seen from below only: its face points down.
    const paint = paintMaterial(studio.walls[0], true);
    const mesh = new THREE.Mesh(geometry, material(wallAppearance(studio.walls[0]).color,
      { roughness: paint.roughness, envMapIntensity: paint.envMapIntensity, emissive: paint.emissive, emissiveIntensity: .3, side: THREE.BackSide }));
    mesh.position.y = Math.min(...studio.walls.map(w => w.height));
    mesh.visible = false;
    // Recessed downlights on a grid about 1.3 m apart, kept clear of the walls.
    const xs = outline.map(p => p.x), zs = outline.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const across = Math.max(1, Math.round((x1 - x0 - 120) / 130) + 1), deep = Math.max(1, Math.round((z1 - z0 - 120) / 130) + 1);
    for (let i = 0; i < across; i++) for (let j = 0; j < deep; j++) {
      const x = across > 1 ? x0 + 60 + i * (x1 - x0 - 120) / (across - 1) : (x0 + x1) / 2, z = deep > 1 ? z0 + 60 + j * (z1 - z0 - 120) / (deep - 1) : (z0 + z1) / 2;
      if (!inside(x, z)) continue;
      const trim = new THREE.Mesh(downlight.trim, downlight.trimMaterial), lamp = new THREE.Mesh(downlight.lamp, downlight.lampMaterial);
      trim.position.set(x, -.15, z);
      lamp.position.set(x, -.3, z);
      mesh.add(trim, lamp);
    }
    return mesh;
  }

  /** Wall contact uses a one-pixel line, never a band that grows thicker as the camera moves closer. */
  const guideStrip = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({
    color: linear('#5f9f78'), toneMapped: false, depthTest: false, transparent: true, opacity: .4 }));
  guideStrip.renderOrder = 16;
  guideStrip.visible = false;
  scene.add(guideStrip);
  function guide(segment: { a: { x: number; z: number }; b: { x: number; z: number } } | null) {
    guideStrip.visible = !!segment;
    if (!segment) return;
    guideStrip.geometry.setFromPoints([new THREE.Vector3(segment.a.x, .8, segment.a.z), new THREE.Vector3(segment.b.x, .8, segment.b.z)]);
  }

  return {
    sync, frame, select, guide, keptWall,
    /** The room's own pieces that step aside for the view: not drawn, and they take no taps. */
    hide: (hidden: (family: 'fixture' | 'furnishing', id: string) => boolean) => { fixtures.hide(id => hidden('fixture', id)); furnishings.hide(id => hidden('furnishing', id)); },
    /** Changes whenever the room's shadows would: a rebuild, or a wall lowering or rising. */
    shadowKey: () => builds + ':' + walls.map(v => v.lift.toFixed(3)).join(',') + ':' + ceilings.shadowKey(),
    /** Walls, openings and the ceilings on show, for picking with a ray. */
    pickables: () => [...hits, ...ceilings.pickables(), ...fixtures.pickables(), ...furnishings.pickables()],
    dispose: () => {
      clear();
      ceilings.dispose();
      fixtures.dispose();
      furnishings.dispose();
      scene.remove(guideStrip, root);
      guideStrip.geometry.dispose();
      for (const g of [downlight.trim, downlight.lamp]) g.dispose();
      disposeMaps(boards);
      for (const m of [downlight.lampMaterial, guideStrip.material as THREE.Material, shade, shadeMaterial, floorMaterial, lineMaterial, ...materials.values()]) m.dispose();
    },
  };
}

/** A wall's solid, centred on its line: its face outline drawn through its thickness, and where it is shaped from
 * the side too, only what its cross-section also allows (z = the cross-section's distance from the room face, plus
 * half the thickness). */
function wallSolid(w: StudioWall, start: number, end: number, openings: readonly StudioOpening[]): THREE.BufferGeometry {
  const face = faceOutline(start, end, w.height, openings, w.outline);
  if (!w.section) return new THREE.ExtrudeGeometry(face, { depth: w.thickness, bevelEnabled: false }).translate(0, 0, -w.thickness / 2);
  const { shape, holes } = face.extractPoints(12);
  return twoViewGeometry([shape, ...holes], w.section.map(p => ({ x: p.t, y: p.y }))).translate(0, 0, w.thickness / 2);
}

/** A wall's face (wall-face.ts) as a shape to extrude. */
function faceOutline(start: number, end: number, height: number, openings: readonly StudioOpening[], outline?: readonly { t: number; y: number }[]) {
  const face = wallFaceShape(start, end, height, openings, outline), shape = new THREE.Shape();
  const trace = (path: THREE.Path, points: readonly FacePoint[]) => {
    points.forEach((p, i) => i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y));
    path.closePath();
  };
  trace(shape, face.outer);
  for (const points of face.holes) { const hole = new THREE.Path(); trace(hole, points); shape.holes.push(hole); }
  return shape;
}

/** Whether a wardrobe's footprint reaches within `reach` of the wall's centre line, on the room side, over
 * the stretch [from, to] along the wall. */
function covers(f: Footprint, line: NonNullable<ReturnType<typeof wallLine>>, from: number, to: number, reach: number) {
  const a = f.angle * Math.PI / 180, ux = Math.cos(a), uz = -Math.sin(a), fx = Math.sin(a), fz = Math.cos(a);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const x = f.x + i! * f.w / 2 * ux + j! * f.d / 2 * fx - line.a.x, z = f.z + i! * f.w / 2 * uz + j! * f.d / 2 * fz - line.a.z;
    return { along: x * line.ux + z * line.uz, out: x * line.nx + z * line.nz };
  });
  const along = corners.map(c => c.along), out = corners.map(c => c.out);
  return Math.max(...along) > from && Math.min(...along) < to && Math.min(...out) < reach && Math.max(...out) > 0;
}

/** The parts of [start, end] not covered by the openings. */
function gaps(start: number, end: number, openings: readonly StudioOpening[]): [number, number][] {
  const out: [number, number][] = [];
  let at = start;
  for (const o of [...openings].sort((p, q) => p.offset - q.offset)) {
    const l = o.offset - o.width / 2 - CASING.width, r = o.offset + o.width / 2 + CASING.width;
    if (l > at) out.push([at, l]);
    at = Math.max(at, r);
  }
  if (end > at) out.push([at, end]);
  return out;
}
