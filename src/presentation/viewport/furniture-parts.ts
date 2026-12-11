import * as THREE from 'three';
import { DEFAULT_BOARD_MM } from '../../domain/make/board-stock';
import { drawerMechanism } from '../../domain/wardrobe/drawer-mechanism';
import { RUNNER_ENTRY } from '../../domain/hardware/hardware-registry';
import { drawerSlide } from './drawer-slide';
import { handleMesh } from './hardware';
import { resolveHandle } from '../../domain/wardrobe/handles';
import { hingedLeaves, shelfHeights } from '../../domain/kitchen/kitchen-fronts';
import type { BoxBuilder } from './frame-geometry';
import { boardBox, boardUVs } from './board-geometry';
import { decorateFront } from './front-surface';
import { styledPanel, type FrontMaterials } from './front-style-geometry';
import { styleGrips, type FrontStyleDef } from '../../domain/wardrobe/front-styles';
import type { MadeFront } from '../../domain/wardrobe/made-fronts';

/**
 * Parts any furniture is assembled from: front panels, hinged doors, drawer boxes, shelves inside a cupboard,
 * pulls, continuous spans along a run (worktops, plinths), and fixtures that sit in a worktop (a sink with its
 * tap, a hob). Each takes its place and materials and adds itself to a group; nothing here knows which kind of
 * furniture it is building. Centimetres; x along the width, y up, z towards the front.
 */

/** An applied front's box stands this far behind the carcass's front edge (the runner's standoff). */
const STANDOFF = (RUNNER_ENTRY.rules.clearanceMm.standoff ?? 2) / 10;

/** A mesh placed at a point, casting and receiving shadows. */
export function partMesh(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

const DEFAULT_THICKNESS = DEFAULT_BOARD_MM / 10;

/** Overlay fronts on a carcass whose front face is at `face`: panels, hinged doors, drawer boxes, shelves, pulls. */
export function createFrontParts({ box, group, face, depth, rearFace, front, inside, metal, door = front, drawer = inside, handleless = false, shelfThickness = 1.6,
  frontThickness = DEFAULT_THICKNESS, drawerThickness = DEFAULT_THICKNESS, fixedFront = () => false,
  handle = resolveHandle(undefined), reveal, shelfSpan, frontStyle, styleMaterials, pieceLeft = 0 }: {
  handleless?: boolean; shelfThickness?: number; frontThickness?: number; drawerThickness?: number;
  /** The cabinet's handle (handles.ts) and its fronts' reveal, the piece's own (front-values.ts frontRevealOf). Cm. */
  handle?: ReturnType<typeof resolveHandle>; reveal: number;
  /** The style a front panel of this rectangle is made in (made-fronts.ts frontMadeStyle); absent: plain slabs. */
  frontStyle?(front: MadeFront): FrontStyleDef;
  /** The metal of a style's aluminium frame and the material of its infill (by decor id); absent: drawn in the front's. */
  styleMaterials?: Omit<FrontMaterials, 'face'>;
  /** Where the piece's left face is in these coordinates, so a style's row rhythm is measured from it. Cm. */
  pieceLeft?: number;
  /** A shelf's extent across x0..x1 and its depth from the carcass's rear (z = 0), as the drawings cut it
   * (kitchen-shelves.ts kitchenShelfSpan). Cm. */
  shelfSpan(x0: number, x1: number): { x0: number; x1: number; z0: number; z1: number };
  box: BoxBuilder; group: THREE.Object3D; face: number; depth: number; front: THREE.Material; inside: THREE.Material; metal: THREE.Material;
  /** The back's face, from the rear of the carcass (backFaceOf): where a drawer box's runners end. */
  rearFace: number;
  door?: THREE.Material; drawer?: THREE.Material;
  fixedFront?(x0: number, x1: number): boolean;
}) {
  const gap = reveal;
  /** The cabinet's handle on a front `run` long along it, across (drawers, flaps) or upright (doors); none on a front (the
   * panel it is on, `onPanel`, as `panel` returned it) made in a style that is its own grip (a handle rail). */
  const pull = (run: number, x: number, y: number, vertical = false, on: THREE.Object3D = group, onPanel?: THREE.Object3D) => {
    if (onPanel?.userData.grips) return;
    const mesh = handleless ? null : handleMesh(handle, run, metal, vertical);
    if (!mesh) return;
    mesh.position.set(x, y, face + (front.userData.panelThickness ?? frontThickness) / 2);
    on.add(mesh);
  };
  /** One front panel from y0 to y1 across x0..x1, a hairline gap all round, in the style it is made in when it is made of
   * the fronts' board (an appliance's own steel or enamel front is not). */
  const panel = (x0: number, x1: number, y0: number, y1: number, material = front, on: THREE.Object3D = group) => {
    const thickness = material.userData.panelThickness ?? frontThickness;
    const rect = { x0: x0 + gap / 2, x1: x1 - gap / 2, y0: y0 + gap / 2, y1: y1 - gap / 2 };
    const outline = [{ x: rect.x0, y: rect.y0 }, { x: rect.x1, y: rect.y0 }, { x: rect.x1, y: rect.y1 }, { x: rect.x0, y: rect.y1 }];
    const style = frontStyle && (material === front || material === door) ? frontStyle(rect) : undefined;
    const mesh = (style && styledPanel(outline, thickness, face, style, { ...styleMaterials, face: material }, on, { offsetCm: rect.x0 - pieceLeft }))
      ?? box(Math.max(1, x1 - x0 - gap), Math.max(1, y1 - y0 - gap), thickness, (x0 + x1) / 2, (y0 + y1) / 2, face, material, on);
    // Its made style decides its own pull (`pull`'s `onPanel`): none when the front is its own grip.
    mesh.userData.grips = !!style && styleGrips(style);
    decorateFront(outline, thickness, face, material, on);
    return mesh;
  };
  /** Hinged leaves across a span (hingedLeaves: one within the leaf limit, else a pair), each with its pull by its free edge.
   * `hang`, when given, is what each leaf that opens and its pull are drawn on (a pivot at its hinge edge, front-swing.ts). */
  const doors = (x0: number, x1: number, y0: number, y1: number, pullAtTop: boolean, hinge: 'left' | 'right' = 'left', explicit = false,
    hang?: (leaf: { x0: number; x1: number; hinge: 'left' | 'right' }, part: number) => THREE.Object3D) => {
    const py = pullAtTop ? y1 - Math.min(12, (y1 - y0) / 4) : y0 + Math.min(12, (y1 - y0) / 4);
    hingedLeaves(x0, x1, hinge, explicit).forEach((leaf, part) => {
      if (fixedFront(leaf.x0, leaf.x1)) { panel(leaf.x0, leaf.x1, y0, y1, door).userData.fixedCornerReturn = true; return; }
      const on = hang?.(leaf, part) ?? group, mesh = panel(leaf.x0, leaf.x1, y0, y1, door, on);
      pull(y1 - y0, leaf.hinge === 'left' ? leaf.x1 - 4 : leaf.x0 + 4, py, true, on, mesh);
    });
  };
  /** Adjustable shelves inside a cupboard, about one every 34 cm, each across the span the drawings cut it to. */
  const shelves = (x0: number, x1: number, y0: number, y1: number) => {
    const s = shelfSpan(x0, x1);
    for (const y of shelfHeights(y0, y1)) box(s.x1 - s.x0, shelfThickness, s.z1 - s.z0, (s.x0 + s.x1) / 2, y, (s.z0 + s.z1) / 2 - depth / 2, inside);
  };
  /** A drawer behind its applied front as it is built and hung (drawer-mechanism.ts): its own box front, open box and
   * runners. Returns the part that travels, for the front and its pull to go on. */
  const drawerBox = (cx: number, y: number, w: number, h: number) => drawerSlide(group, box, drawerMechanism({
    x0: cx - w / 2, x1: cx + w / 2, floor: y, ceiling: y + h, frontY1: y + h, frontBack: depth / 2 - STANDOFF, rear: rearFace - depth / 2, applied: true, thickness: drawerThickness,
  }), { box: drawer, metal });
  return { panel, doors, shelves, drawerBox, pull };
}

/** A slab along a run: `length` along its direction, `depth` from its footprint's back. A plinth is a board set
 * back under the fronts, so it stands at the front of its footprint. */
export function spanSlab(span: { kind: string; x: number; z: number; y: number; angle: number; length: number; depth: number; height: number }, material: THREE.Material, parent: THREE.Object3D, plinthThickness = DEFAULT_THICKNESS) {
  const board = span.kind === 'plinth', depth = board ? plinthThickness : span.depth;
  const geometry = material.userData.board
    ? boardUVs(boardBox(span.length, span.height, depth), 0, 'horizontal', material.userData.boardMapping) : new THREE.BoxGeometry(span.length, span.height, depth);
  const m = partMesh(geometry, material, parent, span.x, span.y + span.height / 2, span.z);
  m.rotation.y = span.angle * Math.PI / 180;
  if (board) {
    const a = span.angle * Math.PI / 180, shift = span.depth / 2 - plinthThickness / 2;
    m.position.x += Math.sin(a) * shift;
    m.position.z += Math.cos(a) * shift;
  }
  m.userData.kitchenSpan = span.kind;
  return m;
}

/** A sink set in a worktop whose top is at `top`, centred on x over a space `w` wide, with its tap behind it. */
export function sinkWithTap(parent: THREE.Object3D, x: number, top: number, w: number, depth: number, z: number, m: { steel: THREE.Material; basin: THREE.Material; drain: THREE.Material }) {
  // The bowl fills the fitting, leaving a rim; the tap stands behind it in the worktop's back strip.
  const bw = Math.max(20, w - 8), bd = Math.max(24, Math.min(depth - 18, 46));
  partMesh(new THREE.BoxGeometry(bw, .3, bd), m.steel, parent, x, top + .15, z);
  partMesh(new THREE.BoxGeometry(bw - 4, .32, bd - 5), m.basin, parent, x, top + .16, z + .5);
  partMesh(new THREE.CylinderGeometry(1.8, 1.8, .34, 20), m.drain, parent, x, top + .17, z + .5);
  // The tap: a column behind the basin and a spout reaching over it.
  const tapZ = z - bd / 2 - 3;
  partMesh(new THREE.CylinderGeometry(1.3, 1.6, 26, 18), m.steel, parent, x, top + 13, tapZ);
  const spout = partMesh(new THREE.CylinderGeometry(1, 1, 16, 14), m.steel, parent, x, top + 25.5, tapZ + 8);
  spout.rotation.x = Math.PI / 2;
  partMesh(new THREE.CylinderGeometry(1, 1, 4, 14), m.steel, parent, x, top + 23.5, tapZ + 15.5);
  const lever = partMesh(new THREE.BoxGeometry(1.2, 1.2, 8), m.steel, parent, x + 3, top + 21, tapZ - 1);
  lever.rotation.x = -.5;
}

/** A glass hob set in a worktop whose top is at `top`, centred on x over a space `w` wide, with four rings. */
export function hob(parent: THREE.Object3D, x: number, top: number, w: number, depth: number, z: number, m: { glass: THREE.Material; ring: THREE.Material }) {
  const hw = Math.max(20, w - 4), hd = Math.max(30, Math.min(depth - 8, 52));
  partMesh(new THREE.BoxGeometry(hw, .6, hd), m.glass, parent, x, top + .3, z);
  for (const [dx, dz, r] of [[-.25, -.22, 9], [.25, -.22, 7], [-.25, .22, 7], [.25, .22, 9]] as const) {
    const burner = partMesh(new THREE.RingGeometry(r - .6, r, 40), m.ring, parent, x + dx * hw, top + .62, z + dz * hd);
    burner.rotation.x = -Math.PI / 2;
  }
}
