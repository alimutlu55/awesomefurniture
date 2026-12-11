import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frontChoice, frontNumber, type FrontGeometryKey, type FrontNumbers } from '../../domain/wardrobe/front-geometries';
import type { FrontStyleDef } from '../../domain/wardrobe/front-styles';
import type { Point2 } from './frame-geometry';
import { boardSeed, boardUVs } from './board-geometry';

/** The outline brought in by `x` at its sides and `y` at its bottom and top: a frame's inner edge, or a moulding's. */
function inset(points: readonly Point2[], x: number, y: number): THREE.Vector2[] {
  const xs = points.map(p => p.x), ys = points.map(p => p.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return points.map(p => new THREE.Vector2(p.x < cx ? p.x + x : p.x - x, p.y < cy ? p.y + y : p.y - y));
}
const shape = (points: readonly THREE.Vector2[]) => new THREE.Shape([...points]);
/** An extrusion `depth` deep from `z` to `z + depth`, without the groups that would make it more than one draw. */
function slab(s: THREE.Shape, depth: number, z: number, bevel?: { size: number; thickness: number; segments?: number }) {
  const g = new THREE.ExtrudeGeometry(s, bevel ? { depth, bevelEnabled: true, bevelSize: bevel.size, bevelThickness: bevel.thickness, bevelSegments: bevel.segments ?? 4, curveSegments: 4 }
    : { depth, bevelEnabled: false });
  g.translate(0, 0, z); g.clearGroups();
  return g;
}

type Lines = { loops: THREE.Vector2[][]; runs: THREE.Vector2[][] };
const NO_LINES: Lines = { loops: [], runs: [] };
/** One geometry's 3D: its parts on a leaf of this outline, `t` thick and centred on z = 0 (null: drawn as a plain slab),
 * and its shadow lines. The leaf is one the style fits (front-geometries.ts `fittedStyle` decided). */
interface FrontBuilder {
  parts(outline: readonly Point2[], t: number, n: FrontNumbers): THREE.BufferGeometry[] | null;
  lines(outline: readonly Point2[], n: FrontNumbers): Lines;
}

/** A face edge rounded (R2) or chamfered: the bevel grows the inset outline back out to the leaf's own. */
const EDGE_BEVEL: Readonly<Record<string, { size: number; segments: number }>> = { r2: { size: .2, segments: 4 }, chamfer: { size: .2, segments: 1 } };

/** One builder per geometry (FRONT_GEOMETRIES): a new geometry must add its own. */
const FRONT_BUILDERS: Record<FrontGeometryKey, FrontBuilder> = {
  // A plain slab is the slab builder's; a moulded edge runs its width round the face, rounding the face edge in.
  slab: {
    parts: (outline, t, n) => {
      const edge = frontChoice(n, 'edge');
      if (edge === 'moulded') {
        const width = frontNumber(n, 'profileMm') / 10, deep = Math.min(.45, t / 4);
        return [slab(shape(inset(outline, width, width)), t - 2 * deep, -t / 2 + deep, { size: width, thickness: deep })];
      }
      const bevel = EDGE_BEVEL[edge];
      return bevel ? [slab(shape(inset(outline, bevel.size, bevel.size)), t - 2 * bevel.size, -t / 2 + bevel.size,
        { size: bevel.size, thickness: bevel.size, segments: bevel.segments })] : null;
    },
    lines: (outline, n) => {
      if (frontChoice(n, 'edge') !== 'moulded') return NO_LINES;
      const e = frontNumber(n, 'profileMm') / 10;
      return { loops: [inset(outline, e * .45, e * .45), inset(outline, e, e)], runs: [] };
    },
  },
  // The centre panel set back by the recess inside a frame of the stile and rail widths.
  shaker: {
    parts: (outline, t, n) => {
      const stile = frontNumber(n, 'stileMm') / 10, rail = frontNumber(n, 'railMm') / 10, recess = Math.min(frontNumber(n, 'recessMm') / 10, t / 2);
      const outer = outline.map(p => new THREE.Vector2(p.x, p.y)), ring = shape(outer);
      ring.holes.push(new THREE.Path(inset(outline, stile, rail).reverse()));
      return [slab(shape(outer), t - recess, -t / 2), slab(ring, recess, t / 2 - recess)];
    },
    lines: (outline, n) => {
      const stile = frontNumber(n, 'stileMm') / 10, rail = frontNumber(n, 'railMm') / 10, inner = inset(outline, stile, rail);
      // A profiled inner edge reads as a second line just inside the frame; a five-piece frame shows where its rails meet its stiles.
      const profiled = frontChoice(n, 'innerProfile') === 'square' ? [] : [inset(outline, stile + .4, rail + .4)];
      const cy = (Math.min(...inner.map(p => p.y)) + Math.max(...inner.map(p => p.y))) / 2;
      const joints = frontChoice(n, 'build') === 'five-piece'
        ? inner.map(p => [p, new THREE.Vector2(p.x, p.y < cy ? p.y - rail : p.y + rail)]) : [];
      return { loops: [inner, ...profiled], runs: joints };
    },
  },
  // The grip routed (or a J-profile fitted) across the leaf's top or bottom edge, its depth into the face.
  grip: {
    parts: (outline, t, n) => {
      const xs = outline.map(p => p.x), ys = outline.map(p => p.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      const grip = frontNumber(n, 'heightMm') / 10, back = Math.min(frontNumber(n, 'depthMm') / 10, t * .55), x0 = Math.min(...xs);
      const bottom = frontChoice(n, 'side') === 'bottom', y0 = Math.min(...ys), top = Math.max(...ys);
      const face = new THREE.BoxGeometry(w, h - grip, t).translate(x0 + w / 2, bottom ? top - (h - grip) / 2 : y0 + (h - grip) / 2, 0);
      const cut = new THREE.BoxGeometry(w, grip, t - back).translate(x0 + w / 2, bottom ? y0 + grip / 2 : top - grip / 2, -back / 2);
      return [face.toNonIndexed(), cut.toNonIndexed()];
    },
    lines: (outline, n) => {
      const xs = outline.map(p => p.x), ys = outline.map(p => p.y), grip = frontNumber(n, 'heightMm') / 10;
      const y = frontChoice(n, 'side') === 'bottom' ? Math.min(...ys) + grip : Math.max(...ys) - grip;
      return { loops: [], runs: [[new THREE.Vector2(Math.min(...xs), y), new THREE.Vector2(Math.max(...xs), y)]] };
    },
  },
};

const builderOf = (style: Pick<FrontStyleDef, 'geometry'>): FrontBuilder | undefined => FRONT_BUILDERS[style.geometry as FrontGeometryKey];

/**
 * A styled door leaf as one geometry (one draw call, as a slab leaf is), `t` thick and centred on z = 0 with its face at
 * +t/2, in the leaf's own outline (a sloped top included), drawn from its style's geometry and numbers. The style is
 * the made one (`madeStyle` with the leaf), so it fits the leaf. Null for a plain slab, which the slab builder draws.
 */
export function styledFrontGeometry(outline: readonly Point2[], t: number, style: FrontStyleDef): THREE.BufferGeometry | null {
  const parts = builderOf(style)?.parts(outline, t, style.numbers);
  if (!parts) return null;
  const merged = BufferGeometryUtils.mergeBufferGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)));
  parts.forEach(g => g.dispose());
  return merged;
}

/**
 * Where a styled leaf's detail reads as a shadow line seen from the front: a Shaker frame's inner edge, a moulded edge's
 * two steps, a handle rail's grip under its top. Closed loops, and open runs, of outline points (pivot space). Drawn with
 * the leaf's reveal line, so a style costs no draw call; empty for a slab.
 */
export function styleLines(outline: readonly Point2[], style: FrontStyleDef): Lines {
  return builderOf(style)?.lines(outline, style.numbers) ?? NO_LINES;
}

/**
 * A front panel (a kitchen door or drawer, a drawer's own front, a sliding board leaf) in its made style: one mesh over
 * `outline` (the panel's own coordinates, cm), `t` thick with its back at `z - t / 2`, added to `parent`. Null when the
 * style is a plain slab: the caller's own box stands.
 */
export function styledPanel(outline: readonly Point2[], t: number, z: number, style: FrontStyleDef, material: THREE.Material, parent: THREE.Object3D): THREE.Mesh | null {
  const shaped = styledFrontGeometry(outline, t, style);
  if (!shaped) return null;
  const xs = outline.map(p => p.x), ys = outline.map(p => p.y);
  if (material.userData.board) boardUVs(shaped, boardSeed(Math.min(...xs), Math.min(...ys), z), material.userData.grainDirection, material.userData.boardMapping);
  const mesh = new THREE.Mesh(shaped, material);
  mesh.position.z = z;
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
