import { automaticInstallationParts } from '../../layout/domain/kitchen/automatic-installation';
import { drawKitchenFixture } from './kitchen-fixture-renderer';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { unitAxes } from '../../basics/domain/geometry/turned';
import type { PieceRef, ViewBody } from '../../room/domain/view-cutaway';
import { placedKey } from '../../editing/application/projects/scene-key';
import { sharedSettings } from '../../design/domain/design-settings';
import { kitchenSpans, type KitchenSpan } from '../../furniture/domain/kitchen/kitchen-runs';
import type { WorktopUnit } from '../../layout/domain/kitchen/on-worktop';
import { bowlUnder, builtInto, cornersIn, cutoutCorners, hasBowl, type OwnRect, worktopCutouts, type WorktopCutout } from '../../layout/domain/kitchen/worktop-cutouts';
import { spanSlab } from './furniture-parts';
import { HOB_MODELS } from './hob-models';
import { BOWL_STEEL, type SinkBasin, sinkWithTap } from './sink-model';
import { boardRoundHoles, type FlatPoint, slabGeometry } from './worktop-cut-3d';
import { hobKindOf } from '../../design/domain/kitchen/hob-kinds';
import { isWorktopFixture, kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { createDecorMaterial } from './cabinet-materials';
import { stepBack } from './wardrobe-occlusion';
import { DEFAULT_BOARD_MM } from '../../design/domain/make/board-stock';
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

type Unit = WorktopUnit;
interface RunResources {
  M: (color: string, options?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  wood: (color: string) => THREE.Material;
  shade: (color: string, factor: number) => string;
}
/** A worktop as drawn, and the holes cut in it. */
interface DrawnTop { readonly span: KitchenSpan; readonly mesh: THREE.Mesh; readonly material: THREE.Material; holes: string }
/** A plinth as drawn: its whole board, the stretch in front of each unit (from its middle, along the run), and which are left out. */
interface DrawnPlinth { readonly mesh: THREE.Mesh; readonly whole: THREE.BufferGeometry; readonly size: { readonly height: number; readonly depth: number }; readonly material: THREE.Material;
  readonly stretches: readonly { readonly unit: Unit['id']; readonly from: number; readonly to: number }[]; without: string }
/** What a piece's group holds that a sink changes: its own basin, and the top boards of a cabinet under one. */
interface GroupParts { readonly basin: SinkBasin | undefined; readonly tops: readonly THREE.Mesh[] }
/** The bowls that hang in a cabinet, in its own axes, and those same as a key. */
interface Hung { readonly holes: FlatPoint[][]; key: string }

/**
 * The parts a kitchen run shares: one worktop over its base units, one plinth under its floor units, and what
 * sits in the worktop (sinks with their taps, hobs). Built again only when a piece moves or a setting drawn in these parts
 * changes (`sharedSettings`), so dragging a unit along the wall extends and splits the worktop as it goes. A sink dragged along it only
 * moves its hole: the worktop with a hole, the bowl and the top of the cabinet under it are cut again, nothing else.
 * `groups`: the pieces as drawn, each with its id in `userData.wardrobe`.
 */
export function createKitchenRunRenderer(studioCtx: StudioContext, scene: THREE.Scene, resources: RunResources, groups: () => readonly THREE.Object3D[] = () => []) {
  requireStudioCtx(studioCtx, 'createKitchenRunRenderer');
  const group = new THREE.Group();
  group.name = 'kitchen-runs';
  scene.add(group);
  const stone = resources.M('#e9e6e0', { roughness: .38, metalness: 0 });
  const steel = resources.M('#c4c8cc', { metalness: .85, roughness: .28 });
  const basin = resources.M('#7d8389', { metalness: .8, roughness: .4 });
  const glass = resources.M('#141619', { metalness: .25, roughness: .1 });
  const ring = resources.M('#5d636a', { metalness: .4, roughness: .5 });
  const plinths = new Map<string, THREE.Material>();
  const boardMaterial = (state: Unit['state'], kind: 'worktop' | 'plinth' | 'backsplash') => {
    const materials = resolveMaterials(state), id = kind === 'worktop' ? materials.worktopDecorId
      : kind === 'backsplash' ? materials.backsplashDecorId : materials.carcassDecorId;
    if (!id) return stone;
    let material = plinths.get(id);
    if (!material) { material = createDecorMaterial(resources, getDecor(studioCtx, id)); plinths.set(id, material); }
    return material;
  };
  let key: string | null = null, cutKey: string | null = null, spans: readonly KitchenSpan[] = [];
  const worktops: DrawnTop[] = [], plinthBoards: DrawnPlinth[] = [], builtIn = new Map<string, SinkBasin>();
  /** The splashbacks, as the view's rule sees them: a new list whenever they are built. */
  let splashes: ViewBody[] = [];
  /** The unit an automatic panel stands beside, by the panel's id. */
  const ownerOf = new Map<Unit['id'], Unit['id']>();
  /** The bowl of each sink that has a cabinet to hang in, and what hangs in each cabinet, by id. */
  const bowls = new Map<string, OwnRect>(), hung = new Map<Unit['id'], Hung>();
  /** Boards drawn open for a bowl, with their whole geometry. */
  const opened = new Map<THREE.Mesh, { readonly whole: THREE.BufferGeometry; readonly key: string }>();
  const partsOf = new WeakMap<THREE.Object3D, GroupParts>();
  const nameOf = ({ id, item }: WorktopCutout['of']) => item ? [id, item.i, item.j].join(':') : String(id);

  function clear() {
    for (const board of plinthBoards) if (board.mesh.geometry !== board.whole) board.whole.dispose();
    worktops.length = 0; plinthBoards.length = 0; splashes = []; ownerOf.clear(); builtIn.clear();
    stepBack(group, false);
    group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    group.clear();
  }
  function build(units: readonly Unit[]) {
    clear();
    const panels = automaticInstallationParts(studioCtx, units as readonly (Unit & { id: number })[]);
    spans = kitchenSpans(studioCtx, [...units, ...panels]);
    for (const p of panels) {
      ownerOf.set(p.id, p.ownerId);
      const frame = new THREE.Group();
      frame.position.set(p.x, p.y, p.z); frame.rotation.y = p.angle * Math.PI / 180;
      const material = boardMaterial(p.state, 'plinth');
      drawKitchenFixture({ studioCtx, group: frame, design: p.state, hitMaterial: material, panel: material, front: material,
        M: resources.M, owned: [], hits: [], measure: null, interactive: false });
      frame.userData.ownerId = p.ownerId; group.add(frame);
    }
    for (const span of spans) {
      const first = units.find(u => u.id === span.units[0]), material = first ? boardMaterial(first.state, span.kind) : stone;
      const slab = spanSlab(span, material, group, first ? wardrobePanelThickness(studioCtx, first.state) : DEFAULT_BOARD_MM / 10);
      slab.userData.finishUnits = span.units;
      if (span.kind === 'worktop') worktops.push({ span, mesh: slab, material, holes: '' });
      if (span.kind === 'backsplash') {
        const key: PieceRef = { family: 'splashback', id: String(span.units[0]) };
        slab.userData.hangs = key;
        splashes.push({ key, x: span.x, y: span.y, z: span.z, angle: span.angle, width: span.length, depth: span.depth, height: span.height, blocks: true, mounted: true });
      }
      if (span.kind === 'plinth') plinthBoards.push(plinthOver(span, slab, material, [...units, ...panels]));
    }
    // What sits in the worktop stands on top of it, over its own section.
    for (const unit of units) {
      if (!kitchenUnit(unit.state.unit).worktop || !spans.some(s => s.kind === 'worktop' && s.units.includes(unit.id))) continue;
      const frame = new THREE.Group();
      // A sink or hob is as wide as its own fitting, wherever that stands in the bay: change the fitting's width and it follows.
      for (const at of builtInto(studioCtx, unit)) {
        const one = new THREE.Group();
        one.position.set(at.x, at.y, at.z);
        one.rotation.y = at.angle * Math.PI / 180;
        if (hasBowl(at)) builtIn.set(nameOf(at), sinkWithTap(one, 0, 0, at.w, at.d, 0, { steel, basin, drain: glass }));
        else HOB_MODELS[hobKindOf(unit.state).look](one, 0, 0, at.w, unit.state.d, 0, { glass, ring, steel });
        // What the fitting draws in the worktop is its drawing: a tap on it reaches the fitting (scene-picking.js drawnUnder).
        one.userData.fittingOf = { piece: unit.id, ...at.item };
        frame.add(one);
      }
      frame.userData.onUnit = unit.id;
      if (frame.children.length) group.add(frame);
    }
  }
  /** The plinth's board, shared out among its units: each has it up to halfway to the next. */
  function plinthOver(span: KitchenSpan, mesh: THREE.Mesh, material: THREE.Material, standing: readonly { readonly id: Unit['id']; readonly x: number; readonly z: number; readonly state: { readonly w: number } }[]): DrawnPlinth {
    const { u } = unitAxes(span.angle), at = standing.filter(c => span.units.includes(c.id))
      .map(c => ({ unit: ownerOf.get(c.id) ?? c.id, middle: (c.x - span.x) * u.x + (c.z - span.z) * u.z, half: c.state.w / 2 })).sort((a, b) => a.middle - b.middle);
    const joint = (k: number) => { const a = at[k]!, b = at[k + 1]!; return (a.middle + a.half + b.middle - b.half) / 2; };
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox!;
    return { mesh, whole: mesh.geometry, material, size: { height: max.y - min.y, depth: max.z - min.z }, without: '',
      stretches: at.map(({ unit }, k) => ({ unit, from: k ? joint(k - 1) : -span.length / 2, to: k < at.length - 1 ? joint(k) : span.length / 2 })) };
  }
  /** Leaves out of each plinth what stands in front of the units that are hidden. */
  function trimPlinths(hidden: (unit: number) => boolean) {
    for (const board of plinthBoards) {
      const left = board.stretches.filter(s => !hidden(Number(s.unit))), without = left.length === board.stretches.length ? '' : left.map(s => s.unit).join();
      if (without === board.without || !left.length) continue;
      board.without = without;
      if (board.mesh.geometry !== board.whole) board.mesh.geometry.dispose();
      board.mesh.geometry = without ? mergeGeometries(left.map(({ from, to }) => slabGeometry(to - from, board.size.height, board.size.depth, board.material).translate((from + to) / 2, 0, 0)))! : board.whole;
    }
  }
  /** The hole for each sink: in the worktop, and in the top of the cabinet its bowl hangs in. A hob covers its own. */
  function cut(units: readonly Unit[]) {
    const tops = worktops.map(top => top.span), sinks = worktopCutouts(studioCtx, tops, units).filter(one => hasBowl(one.of));
    for (const top of worktops) {
      // Two sinks saved one over the other have one hole.
      const holes = sinks.filter((one, k) => one.top === top.span && !sinks.slice(0, k).some(other => overlap(one, other))).map(cutoutCorners), next = holes.length ? JSON.stringify(holes) : '';
      if (next === top.holes) continue;
      top.holes = next;
      top.mesh.geometry.dispose();
      top.mesh.geometry = slabGeometry(top.span.length, top.span.height, top.span.depth, top.material, holes);
    }
    bowls.clear(); hung.clear();
    for (const one of sinks) {
      const under = bowlUnder(studioCtx, tops, units, one);
      if (!under) continue;
      const { bowl, cabinet } = under, steelOutside = { x0: bowl.x0 - BOWL_STEEL, x1: bowl.x1 + BOWL_STEEL, z0: bowl.z0 - BOWL_STEEL, z1: bowl.z1 + BOWL_STEEL };
      bowls.set(nameOf(one.of), bowl);
      const inside = hung.get(cabinet.id) ?? { holes: [], key: '' };
      inside.holes.push(cornersIn(one.of, steelOutside, cabinet));
      hung.set(cabinet.id, inside);
    }
    for (const inside of hung.values()) inside.key = JSON.stringify(inside.holes.map(hole => hole.map(p => [p.x.toFixed(2), p.z.toFixed(2)])));
  }
  const overlap = (a: WorktopCutout, b: WorktopCutout) => a.top === b.top && a.board.left + b.board.right < a.top.length && b.board.left + a.board.right < a.top.length
    && a.board.back + b.board.front < a.top.depth && b.board.back + a.board.front < a.top.depth;
  function read(piece: THREE.Object3D): GroupParts {
    let parts = partsOf.get(piece);
    if (!parts) {
      let own: SinkBasin | undefined;
      const tops: THREE.Mesh[] = [];
      piece.traverse(o => { if (o.userData.fitBowl) own = o as SinkBasin; if (o.userData.carcassTop) tops.push(o as THREE.Mesh); });
      partsOf.set(piece, parts = { basin: own, tops });
    }
    return parts;
  }
  /** Each bowl as deep and wide as its cabinet has room for, and that cabinet's top open round it. A piece drawn again
   * (chosen, changed) comes whole, so this asks every time; it draws nothing where all is so already. */
  function fit() {
    for (const [name, one] of builtIn) one.userData.fitBowl(bowls.get(name) ?? null);
    const still = new Set<THREE.Mesh>();
    for (const piece of groups()) {
      const id: number = piece.userData.wardrobe, { basin: own, tops } = read(piece), inside = hung.get(id);
      own?.userData.fitBowl(bowls.get(String(id)) ?? null);
      if (inside) for (const mesh of tops) {
        still.add(mesh);
        const was = opened.get(mesh), whole = was?.whole ?? mesh.geometry;
        if (was?.key === inside.key) continue;
        if (was) mesh.geometry.dispose();
        mesh.geometry = boardRoundHoles(mesh, whole, inside.holes);
        opened.set(mesh, { whole, key: inside.key });
      }
    }
    for (const mesh of opened.keys()) if (!still.has(mesh)) close(mesh);
  }
  function close(mesh: THREE.Mesh) {
    mesh.geometry.dispose();
    mesh.geometry = opened.get(mesh)!.whole;
    opened.delete(mesh);
  }
  /** A sink or hob where it is drawn: while the cabinet under it is dragged it goes along (editor/worktop-riders.ts), though
   * the design keeps its old place until the cabinet is let go. */
  function asDrawn(unit: Unit): Unit {
    const drawn = isWorktopFixture(unit.state) && groups().find(piece => piece.userData.wardrobe === unit.id);
    return drawn ? { ...unit, x: drawn.position.x, z: drawn.position.z, angle: drawn.rotation.y * 180 / Math.PI } : unit;
  }
  /** A shared part steps aside with the units it belongs to (view-cutaway.ts): a worktop or plinth when every unit under
   * it has, a plinth also in part, an end panel or what sits in the worktop with its own unit. A splashback goes when the
   * view says so of itself (`gone`), as a wall cabinet does. */
  function hide(hidden: (unit: number) => boolean, gone: (part: PieceRef) => boolean) {
    for (const part of group.children) {
      const units: readonly number[] = part.userData.finishUnits ?? [part.userData.ownerId ?? part.userData.onUnit];
      part.visible = part.userData.hangs ? !gone(part.userData.hangs) : !units.every(id => hidden(Number(ownerOf.get(id) ?? id)));
    }
    trimPlinths(hidden);
  }
  /** Brings the shared parts up to date with the units: nothing is built while no setting drawn in them changed. */
  function sync(cabinets: readonly Unit[]) {
    const units = cabinets.map(asDrawn), keyOf = (some: readonly Unit[]) => placedKey(some, sharedSettings);
    // A sink or hob of its own shares no part of the run: only its hole follows it.
    const next = keyOf(units.filter(u => !isWorktopFixture(u.state))), cuts = keyOf(units.filter(u => isWorktopFixture(u.state)));
    if (next !== key) { key = next; cutKey = null; build(units); }
    if (cuts !== cutKey) { cutKey = cuts; cut(units); }
    fit();
  }
  function dispose() {
    [...opened.keys()].forEach(close);
    clear();
    scene.remove(group);
    for (const m of [stone, steel, basin, glass, ring, ...plinths.values()]) m.dispose();
  }
  return { sync, hide, bodies: () => splashes as readonly ViewBody[], dispose, group };
}
