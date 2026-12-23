import type { FrontStyleDef } from '../../catalogue/domain/wardrobe/front-style-items';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frontChoice, frontNumber, type FrontGeometryKey } from '../../furniture/domain/wardrobe/front-geometries';
import type { Point2 } from './frame-geometry';
import { inset, NO_LINES, shape, slab, type FrontAt, type FrontBuilder, type FrontParts, type Lines } from './front-parts-3d';
import { frontRelief, recessedField, shadeFrontPart } from './front-relief-3d';
import { boardSeed, boardUVs, type ScanPlace } from './board-geometry';
import { addMirror, isMirror } from './mirror-surface';
import { GROOVE_BUILDERS } from './front-grooves-3d';
import { SLAT_BUILDERS } from './front-slats-3d';
import { FRAME_BUILDERS } from './front-frames-3d';
import { PANEL_BUILDERS } from './front-panels-3d';
import { ROUNDED_BUILDERS } from './front-rounded-3d';

/** A face edge rounded (R2) or chamfered: the bevel grows the inset outline back out to the leaf's own. */
const EDGE_BEVEL: Readonly<Record<string, { size: number; segments: number }>> = { r2: { size: .2, segments: 4 }, chamfer: { size: .2, segments: 1 } };

/** One builder per geometry (FRONT_GEOMETRIES): a new geometry must add its own. Exported for the tests that follow a number into it. */
export const FRONT_BUILDERS: Record<FrontGeometryKey, FrontBuilder> = {
  // A plain slab is the slab builder's; a moulded edge runs its width round the face, rounding the face edge in.
  slab: {
    parts: (outline, t, n) => {
      const edge = frontChoice(n, 'edge');
      if (edge === 'moulded') {
        const width = frontNumber(n, 'profileMm') / 10, deep = Math.min(.45, t / 4);
        return { face: [slab(shape(inset(outline, width, width)), t - 2 * deep, -t / 2 + deep, { size: width, thickness: deep })] };
      }
      const bevel = EDGE_BEVEL[edge];
      return bevel ? { face: [slab(shape(inset(outline, bevel.size, bevel.size)), t - 2 * bevel.size, -t / 2 + bevel.size,
        { size: bevel.size, thickness: bevel.size, segments: bevel.segments })] } : null;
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
      const opening = inset(outline, stile, rail);
      ring.holes.push(new THREE.Path(opening.slice().reverse()));
      const field = recessedField(slab(shape(outer), t - recess, -t / 2), opening, recess, t);
      return { face: [...field, slab(ring, recess, t / 2 - recess)] };
    },
    lines: (outline, n) => {
      const stile = frontNumber(n, 'stileMm') / 10, rail = frontNumber(n, 'railMm') / 10, inner = inset(outline, stile, rail);
      // A profiled inner edge reads as a second line just inside the frame; a five-piece frame shows where its rails meet its stiles.
      const profiled = frontChoice(n, 'innerProfile') === 'square' ? [] : [inset(outline, stile + .4, rail + .4)];
      // A five-piece frame's rails meet its stiles only at the frame's four inner corners: the two lowest inner points, and
      // the top points on the stiles' inner edges (the leftmost and rightmost of the top), never at a sloped top's apex.
      const xs = inner.map(p => p.x), left = Math.min(...xs), right = Math.max(...xs), low = Math.min(...inner.map(p => p.y));
      const corners = [left, right].flatMap(x => {
        const side = inner.filter(p => Math.abs(p.x - x) < 1e-6);
        return [side.reduce((a, b) => a.y < b.y ? a : b), side.reduce((a, b) => a.y > b.y ? a : b)];
      });
      const joints = frontChoice(n, 'build') === 'five-piece'
        ? corners.map(p => [p, new THREE.Vector2(p.x, Math.abs(p.y - low) < 1e-6 ? p.y - rail : p.y + rail)]) : [];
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
      cut.userData.channel = true;
      return { face: [face, cut] };
    },
    lines: (outline, n) => {
      const xs = outline.map(p => p.x), ys = outline.map(p => p.y), grip = frontNumber(n, 'heightMm') / 10;
      const y = frontChoice(n, 'side') === 'bottom' ? Math.min(...ys) + grip : Math.max(...ys) - grip;
      return { loops: [], runs: [[new THREE.Vector2(Math.min(...xs), y), new THREE.Vector2(Math.max(...xs), y)]] };
    },
  },
  ...GROOVE_BUILDERS,
  ...SLAT_BUILDERS,
  ...FRAME_BUILDERS,
  ...PANEL_BUILDERS,
  ...ROUNDED_BUILDERS,
};

const builderOf = (style: Pick<FrontStyleDef, 'geometry'>): FrontBuilder | undefined => FRONT_BUILDERS[style.geometry as FrontGeometryKey];
const AT_LEAF: FrontAt = { offsetCm: 0 };

/** Parts of one material as one geometry (one draw call). */
function merged(parts: readonly THREE.BufferGeometry[] | undefined): THREE.BufferGeometry | null {
  if (!parts?.length) return null;
  const one = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)));
  parts.forEach(g => g.dispose());
  return one;
}

/**
 * A styled leaf as one geometry per material (its face, a metal frame, its infill), `t` thick and centred on z = 0 with
 * its face at +t/2, in the leaf's own outline (a sloped top included), drawn from its style's geometry and numbers. The
 * style is the made one (`madeStyle` with the leaf), so it fits the leaf. Null for a plain slab, which the slab builder draws.
 */
export function styledFront(outline: readonly Point2[], t: number, style: FrontStyleDef, at: FrontAt = AT_LEAF):
  { face: THREE.BufferGeometry | null; metal: THREE.BufferGeometry | null; infill: THREE.BufferGeometry | null; pane: FrontParts['pane'] } | null {
  const parts: FrontParts | null | undefined = builderOf(style)?.parts(outline, t, style.numbers, at);
  parts?.face?.forEach(part => shadeFrontPart(part, t));
  return parts ? { face: merged(parts.face), metal: merged(parts.metal), infill: merged(parts.infill), pane: parts.pane } : null;
}

/**
 * Where a styled leaf's detail lies seen from the front: a Shaker frame's inner edge, a moulded edge's two steps, a handle
 * rail's grip under its top. Closed loops, and open runs, of outline points (pivot space); empty for a slab. Measured by the
 * tests, never drawn: a front shows its detail and the gap round it by its own shape and shadow, with no line over it.
 */
export function styleLines(outline: readonly Point2[], style: FrontStyleDef, at: FrontAt = AT_LEAF): Lines {
  return builderOf(style)?.lines(outline, style.numbers, at) ?? NO_LINES;
}

/** The materials a styled front is drawn in: its face's, and on demand a metal frame's and an infill's (by decor id). */
export interface FrontMaterials {
  readonly face: THREE.Material;
  metal?(): THREE.Material;
  infill?(decorId: string): THREE.Material;
}

/**
 * A front (a door leaf, a kitchen door or drawer, a drawer's own front, a sliding board leaf) in its made style: one mesh
 * per material over `outline` (its own coordinates, cm), `t` thick and centred on `z`, added to `parent`. Returns its
 * first mesh, or null when the style is a plain slab: the caller's own box stands. `seed` places the board's grain, `place`
 * that of a front whose figure runs on from its neighbour's (running-figure.ts): the board its face is milled from.
 */
export function styledPanel(outline: readonly Point2[], t: number, z: number, style: FrontStyleDef, materials: FrontMaterials | THREE.Material,
  parent: THREE.Object3D, at: FrontAt & { readonly seed?: number; readonly place?: ScanPlace | undefined } = AT_LEAF): THREE.Mesh | null {
  const shaped = styledFront(outline, t, style, at);
  if (!shaped) return null;
  const m: FrontMaterials = materials instanceof THREE.Material ? { face: materials } : materials;
  const corner = [Math.min(...outline.map(p => p.x)), Math.min(...outline.map(p => p.y))] as const, seed = at.seed ?? boardSeed(...corner, z);
  const place = at.place && { ...at.place, corner };
  const meshes = ([[shaped.face, m.face], [shaped.metal, m.metal?.() ?? m.face], [shaped.infill, style.infill ? m.infill?.(style.infill) ?? m.face : m.face]] as const)
    .filter((pair): pair is readonly [THREE.BufferGeometry, THREE.Material] => pair[0] !== null).map(([geometry, material]) => {
      if (geometry === shaped.face) frontRelief(material);
      if (material.userData.board) boardUVs(geometry, seed, material.userData.grainDirection, material.userData.boardMapping, geometry === shaped.face ? place : undefined);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.z = z;
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      // A mirror infill is the mirror a mirror leaf has (mirror-surface.ts), over its pane.
      if (geometry === shaped.infill && shaped.pane && isMirror(material)) addMirror(shaped.pane.outline, shaped.pane.depth, z, material, parent);
      return mesh;
    });
  return meshes[0] ?? null;
}
