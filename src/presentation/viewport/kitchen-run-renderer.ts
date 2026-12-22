import { automaticInstallationParts } from '../../domain/kitchen/automatic-installation';
import { drawKitchenFixture } from './kitchen-fixture-renderer';
import * as THREE from 'three';
import { kitchenSpans, type KitchenSpan } from '../../domain/kitchen/kitchen-runs';
import type { WorktopUnit } from '../../domain/kitchen/worktop-places';
import { bowlUnder, builtInto, cornersIn, cutoutCorners, hasBowl, type OwnRect, worktopCutouts, type WorktopCutout } from '../../domain/kitchen/worktop-cutouts';
import { spanSlab } from './furniture-parts';
import { HOB_MODELS } from './hob-models';
import { BOWL_STEEL, type SinkBasin, sinkWithTap } from './sink-model';
import { boardRoundHoles, type FlatPoint, slabGeometry } from './worktop-cut-3d';
import { hobKindOf } from '../../domain/kitchen/hob-kinds';
import { isWorktopFixture, kitchenUnit } from '../../domain/kitchen/kitchen-units';
import { worktopOverhangOf } from '../../domain/kitchen/worktop-values';
import { getDecor } from '../../domain/materials/decor-catalog';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { createDecorMaterial } from './cabinet-materials';
import { DEFAULT_BOARD_MM } from '../../domain/make/board-stock';
import { wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { plinthSetbackOf } from '../../domain/wardrobe/plinth-setback';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

type Unit = WorktopUnit;
interface RunResources {
  M: (color: string, options?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  wood: (color: string) => THREE.Material;
  shade: (color: string, factor: number) => string;
}
/** A worktop as drawn, and the holes cut in it. */
interface DrawnTop { readonly span: KitchenSpan; readonly mesh: THREE.Mesh; readonly material: THREE.Material; holes: string }
/** What a piece's group holds that a sink changes: its own basin, and the top boards of a cabinet under one. */
interface GroupParts { readonly basin: SinkBasin | undefined; readonly tops: readonly THREE.Mesh[] }
/** The bowls that hang in a cabinet, in its own axes, and those same as a key. */
interface Hung { readonly holes: FlatPoint[][]; key: string }

/**
 * The parts a kitchen run shares: one worktop over its base units, one plinth under its floor units, and what
 * sits in the worktop (sinks with their taps, hobs). Rebuilt only when a kitchen unit moves, resizes or changes
 * what it holds, so dragging a unit along the wall extends and splits the worktop as it goes. A sink dragged along it only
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
  let key = '', cutKey: string | null = null, spans: readonly KitchenSpan[] = [];
  const worktops: DrawnTop[] = [], builtIn = new Map<string, SinkBasin>();
  /** The bowl of each sink that has a cabinet to hang in, and what hangs in each cabinet, by id. */
  const bowls = new Map<string, OwnRect>(), hung = new Map<Unit['id'], Hung>();
  /** Boards drawn open for a bowl, with their whole geometry. */
  const opened = new Map<THREE.Mesh, { readonly whole: THREE.BufferGeometry; readonly key: string }>();
  const partsOf = new WeakMap<THREE.Object3D, GroupParts>();
  const nameOf = ({ id, item }: WorktopCutout['of']) => item ? [id, item.i, item.j].join(':') : String(id);

  function clear() {
    worktops.length = 0; builtIn.clear();
    group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    group.clear();
  }
  function build(units: readonly Unit[]) {
    clear();
    const panels = automaticInstallationParts(studioCtx, units as readonly (Unit & { id: number })[]);
    spans = kitchenSpans(studioCtx, [...units, ...panels]);
    for (const p of panels) {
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
   * it has, an end panel or what sits in the worktop with its own unit. */
  function hide(hidden: (unit: number) => boolean) {
    for (const part of group.children) {
      const units: readonly number[] = part.userData.finishUnits ?? [part.userData.ownerId ?? part.userData.onUnit];
      part.visible = !units.every(hidden);
    }
  }
  /** Brings the shared parts up to date with the units; cheap when nothing a run depends on changed. */
  function sync(cabinets: readonly Unit[]) {
    const units = cabinets.map(asDrawn);
    let next = '', cuts = '';
    for (const u of units) {
      const pose = [u.x, u.y || 0, u.z, u.angle];
      // A sink or hob of its own shares no part of the run: only its hole follows it.
      if (isWorktopFixture(u.state)) { cuts += [u.id, ...pose, u.state.w, u.state.d].join(',') + ';'; continue; }
      const size = [u.state.w, u.state.h, u.state.d, u.state.plinthHeight, plinthSetbackOf(u.state), wardrobePanelThickness(studioCtx, u.state),
          u.state.leftPanelThickness, u.state.rightPanelThickness, u.state.endPanelThickness, u.state.endPanelSides?.join(':'), u.state.cornerStrip,
          JSON.stringify(u.state.shape), u.state.worktopThickness, u.state.hobKind, worktopOverhangOf(u.state), u.state.n, u.state.wt.join(':')];
      next += [u.id, ...pose, ...size, u.state.fin, JSON.stringify(u.state.materials), u.state.unit, u.state.secs.map(s => s.map(it => [it.k, it.w, it.x, it.ax, it.h].join(':')).join('.')).join('/')].join(',') + ';';
    }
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
  return { sync, hide, dispose, group };
}
