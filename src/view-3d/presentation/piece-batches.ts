import * as THREE from 'three';
import { FRONT_SWING } from './front-swing';

/** TRIAL, not for merging: what is drawn of a piece in as few commands as its materials and moving parts allow. */

/** The layer a part stands in that is drawn as a share of a batch: no camera sees it, the picking ray does. */
export const PARTS_LAYER = 7;

interface Batches { readonly drawn: THREE.Object3D[]; readonly parts: THREE.Mesh[]; readonly moving: { readonly mesh: THREE.InstancedMesh; readonly parts: THREE.Mesh[] }[]; pose: string }
const kept = new WeakMap<THREE.Object3D, Batches>();

const plain = (o: THREE.Object3D): o is THREE.Mesh<THREE.BufferGeometry, THREE.Material> => {
  const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  return m.isMesh === true && !Array.isArray(m.material) && m.visible && m.material.visible && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !m.children.length
    && !m.userData.planarMirror && !m.userData.highlight && !m.userData.floorShadow && !Object.hasOwn(m, 'onBeforeRender') && m.layers.mask === 1 && !m.morphTargetInfluences;
};
const relative = new THREE.Matrix4(), inverse = new THREE.Matrix4(), turned = new THREE.Matrix3(), v = new THREE.Vector3();

/** The parts of one material under one holder as a single geometry in the holder's own coordinates. */
function merged(holder: THREE.Object3D, parts: readonly THREE.Mesh[]) {
  const names = Object.keys(parts[0]!.geometry.attributes), count = parts.reduce((n, p) => n + p.geometry.attributes.position!.count, 0);
  const corners = parts.reduce((n, p) => n + (p.geometry.index?.count ?? p.geometry.attributes.position!.count), 0);
  const index = new Uint32Array(corners), out = new THREE.BufferGeometry();
  const into = Object.fromEntries(names.map(name => [name, new Float32Array(count * parts[0]!.geometry.attributes[name]!.itemSize)]));
  inverse.copy(holder.matrixWorld).invert();
  let vertex = 0, corner = 0;
  for (const part of parts) {
    const g = part.geometry, n = g.attributes.position!.count;
    relative.multiplyMatrices(inverse, part.matrixWorld); turned.getNormalMatrix(relative);
    for (const name of names) {
      const from = g.attributes[name] as THREE.BufferAttribute, to = into[name]!, size = from.itemSize;
      if (name === 'position' || name === 'normal') for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(from, i); if (name === 'position') v.applyMatrix4(relative); else v.applyMatrix3(turned).normalize();
        v.toArray(to, (vertex + i) * 3);
      } else to.set((from.array as Float32Array).subarray(0, n * size), vertex * size);
    }
    const flip = relative.determinant() < 0, c = g.index?.count ?? n;
    for (let i = 0; i < c; i++) { const at = flip ? i - i % 3 + 2 - i % 3 : i; index[corner + i] = vertex + (g.index ? g.index.getX(at) : at); }
    vertex += n; corner += c;
  }
  for (const name of names) out.setAttribute(name, new THREE.BufferAttribute(into[name]!, parts[0]!.geometry.attributes[name]!.itemSize));
  return out.setIndex(new THREE.BufferAttribute(count < 65536 ? Uint16Array.from(index) : index, 1));
}

function pose({ moving }: Batches) {
  for (const { mesh, parts } of moving) {
    inverse.copy(mesh.parent!.matrixWorld).invert();
    parts.forEach((part, i) => { part.updateWorldMatrix(true, false); mesh.setMatrixAt(i, relative.multiplyMatrices(inverse, part.matrixWorld)); });
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/** `swaying`: what moves by itself in the piece (clothes on a rail): left as it is. */
export function batchPiece(piece: THREE.Object3D, moving: ReadonlySet<THREE.Object3D>, swaying: ReadonlySet<THREE.Object3D>) {
  if (kept.has(piece)) return;
  piece.updateWorldMatrix(true, true);
  const fixed = new Map<string, { holder: THREE.Object3D; parts: THREE.Mesh[] }>(), hinges = new Map<string, THREE.Mesh[]>();
  const put = <K, T>(into: Map<K, T>, key: K, fresh: () => T) => into.get(key) ?? into.set(key, fresh()).get(key)!;
  (function look(o: THREE.Object3D, holder: THREE.Object3D, hinge: boolean) {
    if (!o.visible || swaying.has(o)) return;
    if (moving.has(o) || o.name === FRONT_SWING || o.userData.frontMotion || o.userData.fittingOf && o !== piece) holder = o;
    hinge ||= o.userData.hingeAssembly === true;
    if (plain(o)) {
      const like = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder].join();
      if (hinge) put(hinges, o.geometry.uuid + like, () => []).push(o);
      else put(fixed, holder.uuid + like + Object.keys(o.geometry.attributes).join(), () => ({ holder, parts: [] })).parts.push(o);
    }
    for (const c of o.children) look(c, holder, hinge);
  })(piece, piece, false);
  const out: Batches = { drawn: [], parts: [], moving: [], pose: '' };
  const add = (holder: THREE.Object3D, mesh: THREE.Mesh, parts: THREE.Mesh[]) => {
    const { castShadow, receiveShadow, renderOrder } = parts[0]!;
    Object.assign(mesh, { castShadow, receiveShadow, renderOrder }); mesh.raycast = () => {}; mesh.userData.batch = true;
    holder.add(mesh); out.drawn.push(mesh); out.parts.push(...parts);
    for (const part of parts) part.layers.set(PARTS_LAYER);
  };
  const only = (globalThis as unknown as { __trial?: { only?: string } }).__trial?.only === 'hinges';
  if (!only) for (const { holder, parts } of fixed.values()) if (parts.length > 1) add(holder, new THREE.Mesh(merged(holder, parts), parts[0]!.material), parts);
  for (const parts of hinges.values()) {
    const mesh = new THREE.InstancedMesh(parts[0]!.geometry, parts[0]!.material, parts.length); mesh.frustumCulled = false;
    add(piece, mesh, parts); out.moving.push({ mesh, parts });
  }
  pose(out);
  piece.updateWorldMatrix(false, true);
  kept.set(piece, out);
}
/** The hinges of a piece's doors follow them. */
export function followMoving(piece: THREE.Object3D, key: string) { const b = kept.get(piece); if (b && b.pose !== key) { if (b.pose) pose(b); b.pose = key; } }

export function unbatchPiece(piece: THREE.Object3D) {
  const b = kept.get(piece);
  if (!b) return;
  for (const o of b.drawn) { o.removeFromParent(); const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }
  for (const part of b.parts) part.layers.set(0);
  kept.delete(piece);
}
export const batched = (piece: THREE.Object3D) => kept.has(piece);
