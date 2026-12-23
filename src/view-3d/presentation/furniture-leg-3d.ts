import * as THREE from 'three';
import { footOut, LEG_FORMS, type LegForm, type LegPoint } from '../../catalogue/domain/hardware/leg-shapes';
import type { PlacedLeg } from '../../furniture/domain/make/leg-places';

/**
 * A furniture leg in 3D, from the one shape its drawings and cards are drawn from (leg-shapes.ts): turned on a lathe with its
 * rings crisp, or square with its corners eased, leaning as it is screwed on; or the steel frame a whole piece stands on.
 * Drawn alike in the room and in Make. Centimetres, `y` up from the floor, from the middle of the leg's top.
 */

/** What a leg is drawn in: the leg itself, its steel plate, and its glide on the floor. */
export interface LegMaterials { readonly leg: THREE.Material; readonly plate: THREE.Material; readonly glide: THREE.Material }

/** A point round a leg's section: where it is and which way it faces there, both for a half width of 1 cm plus `ease`. */
interface Around { readonly x: number; readonly z: number; readonly nx: number; readonly nz: number; readonly ease: number }
const ROUND: readonly Around[] = Array.from({ length: 49 }, (_, i) => { const a = i / 48 * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); return { x, z, nx: x, nz: z, ease: 0 }; });
/** A square's four faces, each corner an arc of three steps. */
const SQUARE: readonly Around[] = (() => {
  const out: Around[] = [];
  for (let c = 0; c <= 4; c++) for (let k = 0; k <= 3; k++) {
    if (c === 4 && k > 0) break;
    const a = Math.PI / 2 * (c + k / 3), sx = c % 4 < 2 ? 1 : -1, sz = c % 4 === 0 || c % 4 === 3 ? 1 : -1;
    out.push({ x: sx, z: sz, nx: Math.sin(a), nz: Math.cos(a), ease: 1 });
  }
  return out;
})();

/** A scan of a board: 231 cm along the grain, 130 across (materials/board-scans.ts), a leg cut from the middle of it. */
const SCAN = [231.1, 130] as const;
/** Two faces meeting at less than this are one smooth curve; sharper is an edge that keeps its line of light. */
const SMOOTH = Math.cos(Math.PI / 7);

/** Where a point round the section, at this half width, is and which way it faces there, millimetres. */
const pointOf = (a: Around, half: number, easeMm: number) => {
  const r = Math.min(easeMm, half) * a.ease;
  return a.ease ? { x: a.x * (half - r) + a.nx * r, z: a.z * (half - r) + a.nz * r } : { x: a.x * half, z: a.z * half };
};
/** How far round the leg each point lies on the picture of the wood, millimetres, by the half width it is at. The grain runs
 * straight down: round, it follows the leg in where it narrows; square, each face is cut out of straight-grained wood. */
function wrapped(around: readonly Around[], widest: number, easeMm: number): (column: number, half: number) => number {
  const at = around.map(a => pointOf(a, widest, easeMm)), runs = [0];
  at.slice(1).forEach((p, i) => runs.push(runs[i]! + Math.hypot(p.x - at[i]!.x, p.z - at[i]!.z)));
  const face = runs.at(-1)! / 4;
  return (column, half) => {
    if (!around[column]!.ease) return runs[column]!;
    const middle = (Math.min(3, Math.floor(runs[column]! / face)) + .5) * face;
    return middle + (runs[column]! - middle) * half / widest;
  };
}

/** A solid of the section `around`, its half width following `line` (millimetres), its middle moved by `lean` at each height. */
function shaped(line: readonly LegPoint[], around: readonly Around[], easeMm: number, lean: (upMm: number) => readonly [number, number], slope: readonly [number, number]): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], columns = around.length;
  // Which way each stretch of the line faces: out and up.
  const faces = line.slice(1).map((p, i) => { const q = line[i]!, dh = p.half - q.half, du = p.up - q.up, l = Math.hypot(dh, du) || 1; return [du / l, -dh / l] as const; });
  const across = wrapped(around, Math.max(...line.map(p => p.half)), easeMm);
  const ring = (p: LegPoint, [out, up]: readonly [number, number]) => {
    const start = position.length / 3, [lx, lz] = lean(p.up);
    around.forEach((a, i) => {
      const { x, z } = pointOf(a, p.half, easeMm);
      position.push(x / 10 + lx, p.up / 10, z / 10 + lz);
      const n = new THREE.Vector3(a.nx * out, up - (slope[0] * a.nx + slope[1] * a.nz) * out, a.nz * out).normalize();
      normal.push(n.x, n.y, n.z);
      // The grain runs down the leg; its picture wraps round it.
      uv.push(.31 + p.up / 10 / SCAN[0], .42 + across(i, p.half) / 10 / SCAN[1]);
    });
    return start;
  };
  faces.forEach((face, i) => {
    const blend = (other: readonly [number, number] | undefined) => other && other[0] * face[0] + other[1] * face[1] > SMOOTH ? [face[0] + other[0], face[1] + other[1]] as const : face;
    const low = ring(line[i]!, blend(faces[i - 1])), high = ring(line[i + 1]!, blend(faces[i + 1]));
    for (let c = 0; c < columns - 1; c++) index.push(low + c, low + c + 1, high + c, high + c, low + c + 1, high + c + 1);
  });
  // Its foot, seen from below.
  const first = line[0]!, middle = position.length / 3, [mx, mz] = lean(first.up);
  position.push(mx, first.up / 10, mz); normal.push(0, -1, 0); uv.push(.31, .42);
  const rim = ring(first, [0, -1]);
  for (let c = 0; c < columns - 1; c++) index.push(middle, rim + c + 1, rim + c);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

interface LegGeometry { readonly leg: THREE.BufferGeometry; readonly glide: THREE.BufferGeometry; readonly plate: THREE.BufferGeometry }
/** The legs of every piece on screen share their shapes: few are drawn, and they are small. */
const shapes = new Map<string, LegGeometry>();
function legGeometry(form: LegForm, heightMm: number, lean: readonly [number, number]): LegGeometry {
  const key = [form.key, heightMm, ...lean].join(), found = shapes.get(key);
  if (found) return found;
  const tall = heightMm - form.plateThickMm, out = footOut(form, tall) / 10, around = form.section === 'round' ? ROUND : SQUARE;
  const at = (up: number) => [lean[0] * out * (1 - up / tall), lean[1] * out * (1 - up / tall)] as const, slope = [-lean[0] * out / (tall / 10), -lean[1] * out / (tall / 10)] as const;
  const { tallMm, half } = form.glide, plate = form.plateMm / 10, thick = form.plateThickMm / 10;
  const made: LegGeometry = {
    leg: shaped(form.outline(tall), around, form.easeMm, at, slope),
    glide: shaped([{ up: 0, half: half - .6 }, { up: .6, half }, { up: tallMm, half }], around, form.easeMm, at, slope),
    plate: (form.section === 'round' && form.material === 'metal' ? new THREE.CylinderGeometry(plate / 2, plate / 2, thick, 40) : new THREE.BoxGeometry(plate, thick, plate)).translate(0, (tall + form.plateThickMm / 2) / 10, 0),
  };
  shapes.set(key, made);
  return made;
}

/** Round the edges of a frame's tube, cm. */
const TUBE_EASE = .12;
/** A frame's front or rear: its two legs and the rail over them in one piece, as they are welded and ground flush. */
function portal(w: number, h: number, t: number, low: number): THREE.BufferGeometry {
  const e = TUBE_EASE, x = w / 2 - e, shape = new THREE.Shape();
  [[-x, low], [t - x - 2 * e, low], [t - x - 2 * e, h - t + e], [x - t + 2 * e, h - t + e], [x - t + 2 * e, low], [x, low], [x, h - e], [-x, h - e]].forEach(([px, py], i) => i ? shape.lineTo(px!, py!) : shape.moveTo(px!, py!));
  return new THREE.ExtrudeGeometry(shape, { depth: t - 2 * e, bevelThickness: e, bevelSize: e, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, e - t / 2);
}
/** A rail from front to back between the two, its edges eased alike. */
function sideRail(length: number, t: number): THREE.BufferGeometry {
  const e = TUBE_EASE, s = t / 2 - e, shape = new THREE.Shape();
  [[-s, -s], [s, -s], [s, s], [-s, s]].forEach(([px, py], i) => i ? shape.lineTo(px!, py!) : shape.moveTo(px!, py!));
  return new THREE.ExtrudeGeometry(shape, { depth: length, bevelThickness: 0, bevelSize: e, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, -length / 2);
}
const TAB = { w: 3, d: 2.6, thick: .3 } as const;
function frameModel(form: LegForm, leg: PlacedLeg, materials: LegMaterials): THREE.Group {
  const group = new THREE.Group(), { w, d } = leg.frame!, h = leg.heightMm / 10, t = (form.tubeMm ?? 0) / 10, low = form.glide.tallMm / 10;
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); group.add(mesh); };
  const long = portal(w, h, t, low), rail = sideRail(d - 2 * t, t), glide = new THREE.CylinderGeometry(form.glide.half / 10, form.glide.half / 10, low, 20), tab = new THREE.BoxGeometry(TAB.w, TAB.thick, TAB.d);
  for (const side of [-1, 1]) {
    add(long, materials.leg, 0, 0, side * (d - t) / 2);
    add(rail, materials.leg, side * (w - t) / 2, h - t / 2, 0);
    for (const end of [-1, 1]) add(glide, materials.glide, end * (w - t) / 2, low / 2, side * (d - t) / 2);
  }
  // Its legs between the corners stand under a rail across, a tube like the two at the ends.
  const { between } = leg.frame!, post = new THREE.BoxGeometry(t, h - t - low, t);
  for (const x of new Set(between.map(p => p[0]))) add(rail, materials.leg, x, h - t / 2, 0);
  for (const [x, z] of between) { add(post, materials.leg, x, (h - t + low) / 2, z); add(glide, materials.glide, x, low / 2, z); }
  for (const [x, z] of leg.screws) add(tab, materials.leg, x, h - TAB.thick / 2, z + Math.sign(z) * (TAB.d / 2 - 1.1));
  return group;
}

/** A leg (or the frame) as a group whose origin is on the floor under the middle of its top. */
export function furnitureLegModel(leg: PlacedLeg, materials: LegMaterials): THREE.Group {
  const form = LEG_FORMS[leg.form];
  if (leg.frame) return frameModel(form, leg, materials);
  const group = new THREE.Group(), geometry = legGeometry(form, leg.heightMm, leg.lean);
  group.add(new THREE.Mesh(geometry.leg, materials.leg), new THREE.Mesh(geometry.glide, materials.glide), new THREE.Mesh(geometry.plate, form.material === 'metal' ? materials.leg : materials.plate));
  return group;
}
