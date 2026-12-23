import { productContact } from '../../../view-3d/presentation/product-contact';
import * as T from 'three';
import { LIGHT_UNITS, asOnScreen } from '../../../view-3d/presentation/three-compat';
import { oakMaps, PLANK_TILE_CM } from '../../../view-3d/presentation/wood-textures';

export type ProductView = 'front' | 'angle' | 'detail';
export const SAMPLES = 40;

// A stratified luminous window. Recompute the shadow from each sample so
// contact stays sharp and the penumbra grows with distance from the caster.
function radicalInverse(n: number, base: number) {
  let x = 0, f = 1;
  while (n > 0) { f /= base; x += (n % base) * f; n = Math.floor(n / base); }
  return x;
}

export function productCamera(bounds: T.Box3, view: ProductView, aspect: number, elevation = 0) {
  const centre = bounds.getCenter(new T.Vector3()), size = bounds.getSize(new T.Vector3());
  const angle = view === 'front' ? 0 : view === 'angle' ? .43 : -.32;
  const direction = new T.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const across = new T.Vector3(direction.z, 0, -direction.x);
  direction.multiplyScalar(Math.cos(elevation)).setY(Math.sin(elevation));
  const up = new T.Vector3().crossVectors(direction, across);
  const target = centre.clone();
  target.y -= size.y * .035;
  // Fit all eight corners, including projecting pulls and open doors.
  let distance = 0;
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
    const v = new T.Vector3(x, y, z).sub(target);
    distance = Math.max(distance, v.dot(direction) + Math.max(Math.abs(v.dot(across)), Math.abs(v.dot(up)) * aspect) / (.36 * .82));
  }
  if (view === 'detail') {
    target.z = bounds.max.z;
    target.y = centre.y;
    distance = Math.min(distance, Math.max(70, Math.min(140, size.x)));
  }
  const camera = new T.PerspectiveCamera(T.MathUtils.radToDeg(2 * Math.atan(.36 / aspect)), aspect, 1, distance + 5000);
  camera.position.copy(target).addScaledVector(direction, distance);
  camera.lookAt(target);
  return camera;
}

/** Freeze the selected piece in its local frame, with the parts shown beside it (`company`: a kitchen's other units and
 * the worktop, plinth, sinks and hobs they share) where they stand round it. With company the frame stands on the floor,
 * so wall units hang over the base units whichever unit was chosen. Borrow buffers and texture maps only. Avoid copying
 * cyclic editor metadata or editor-only planes. */
export function productSubject(group: T.Object3D, company: readonly T.Object3D[] = []) {
  const subject = new T.Group(), materials = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>();
  const frame = group.matrixWorld.clone();
  if (company.length) frame.elements[13] = 0;
  const root = frame.invert();
  for (const part of [group, ...company]) for (const child of part.children) child.traverseVisible(o => {
    if (!(o instanceof T.Mesh)) return;
    const source = o.userData.origMaterial ?? o.material;
    if (!(source instanceof T.MeshStandardMaterial) || !source.visible || source.opacity === 0 || !source.depthTest) return;
    let m = materials.get(source);
    if (!m) {
      m = source.clone();
      m.toneMapped = false;
      m.envMapIntensity = m.metalness > .3 ? 1.15 : .24;
      materials.set(source, m);
    }
    const mesh = new T.Mesh(o.geometry, m);
    mesh.castShadow = !m.transparent;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.multiplyMatrices(root, o.matrixWorld);
    // Set by hand, so it is said: three.js works a world matrix out again only when told it is stale.
    mesh.matrixWorldNeedsUpdate = true;
    subject.add(mesh);
  });
  return { subject, materials };
}

export function productStudio(renderer: T.WebGLRenderer, environment: T.Texture | null, group: T.Object3D, canvas: HTMLCanvasElement, elevation = 0,
  company: readonly T.Object3D[] = []) {
  const context = canvas.getContext('2d');
  if (!context) throw Error('Canvas unavailable');
  for (const part of [group, ...company]) part.updateWorldMatrix(true, true);
  const { subject, materials } = productSubject(group, company);
  const bounds = new T.Box3().setFromObject(subject);
  if (bounds.isEmpty()) throw Error('No furniture');
  const centre = bounds.getCenter(new T.Vector3()), size = bounds.getSize(new T.Vector3());
  const span = Math.max(100, size.x, size.y, size.z);
  const width = canvas.width, height = canvas.height;
  const scene = new T.Scene();
  scene.environment = environment;
  scene.add(subject);
  const maps = oakMaps(canvas.ownerDocument, 'planks', 4);
  const stage = new T.Group();
  scene.add(stage);
  function slab(w: number, h: number, d: number, y: number, z: number, material: T.MeshStandardMaterial) {
    const part = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    part.position.set(centre.x, y, z);
    part.receiveShadow = true;
    stage.add(part);
    return part;
  }
  const wallZ = bounds.min.z - 2, extent = span * 16;
  const floor = slab(extent, 2, extent, -1.02, 0, new T.MeshStandardMaterial({ ...maps, normalScale: new T.Vector2(.35,.35), roughness: .88 }));
  for (const t of [maps.map, maps.normalMap, maps.roughnessMap]) t.repeat.set(extent / PLANK_TILE_CM, extent / PLANK_TILE_CM);
  floor.material.color.setRGB(.86,.81,.76);
  slab(extent, extent, 2, 0, wallZ - 1, new T.MeshStandardMaterial({ color: new T.Color(.55,.52,.49), roughness: .94 }));
  slab(extent, 8, 1.4, 4, wallZ + .7, new T.MeshStandardMaterial({ color: new T.Color(.86,.81,.74) })).castShadow = true;
  stage.traverse(o => { if (o instanceof T.Mesh) { o.material.envMapIntensity = .23; o.material.toneMapped = false; } });
  productContact(subject, stage, centre, span);
  const key = new T.DirectionalLight(new T.Color(1,.96,.91), .94 * LIGHT_UNITS);
  key.castShadow = true;
  key.shadow.mapSize.set(1536,1536);
  key.shadow.bias = -.00012;
  key.shadow.normalBias = .12;
  const reach = span * .95;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: span, far: span * 6 });
  key.shadow.camera.updateProjectionMatrix();
  key.target.position.copy(centre);
  const bounce = new T.HemisphereLight(new T.Color(1,.95,.89), new T.Color(.82,.59,.38), .28 * LIGHT_UNITS);
  scene.add(key, key.target, bounce);
  const target = asOnScreen(new T.WebGLRenderTarget(width, height, { stencilBuffer: true }));
  const pixels = new Uint8Array(width * height * 4), sum = new Uint16Array(pixels.length);
  const frame = context.createImageData(width,height);
  const encode = Uint8ClampedArray.from({ length: 4097 }, (_,i) => 255 * (i < 13 ? 12.92 * i/4096 : 1.055 * (i/4096)**(1/2.4) - .055));
  let camera = productCamera(bounds,'front',width/height,elevation), count = 0;
  const setView = (view: ProductView) => { camera = productCamera(bounds,view,width/height,elevation); count = 0; };
  function sample() {
    if (renderer.getContext().isContextLost()) throw Error('Rendering unavailable');
    for (const [source, copy] of materials) {
      if (!copy.map && source.userData.decorId && source.map) {
        copy.map = source.map; copy.color.copy(source.color); copy.needsUpdate = true; count = 0;
      }
    }
    const n = count + 1;
    key.position.copy(centre).add(new T.Vector3(-.25 + 1.55 * (radicalInverse(n,2) - .5), -.06 + 1.05 * radicalInverse(n,3), 1).normalize().multiplyScalar(3 * span));
    camera.setViewOffset(width,height,radicalInverse(n,5)-.5,radicalInverse(n,7)-.5,width,height);
    const previous = renderer.getRenderTarget(), update = renderer.shadowMap.needsUpdate;
    try {
      renderer.setRenderTarget(target);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene,camera);
      renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.shadowMap.needsUpdate = update;
    }
    // Average in linear space, before display encoding. No float extensions needed.
    if (!count) sum.fill(0);
    for (let i=0; i<pixels.length; i++) sum[i] = sum[i]! + pixels[i]!;
    if (n <= 4 || n % 4 === 0) {
      const scale = 4096 / (255*n);
      for (let y=0; y<height; y++) {
        let j = (height-1-y)*width*4;
        for (let i=y*width*4; i<(y+1)*width*4; i+=4) {
          for (let k=0;k<3;k++) frame.data[j+k] = encode[Math.round(sum[i+k]! * scale)]!;
          frame.data[j+3] = 255;
          j+=4;
        }
      }
      context!.putImageData(frame,0,0);
    }
    return ++count;
  }
  return { sample, setView, subject, dispose() {
    target.dispose(); if (key.shadow.map instanceof T.WebGLRenderTarget) key.shadow.map.dispose();
    materials.forEach(m => m.dispose());
    stage.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
    Object.values(maps).forEach(t => t.dispose());
    scene.clear();
  }};
}
