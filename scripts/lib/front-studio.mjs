// Offline catalogue photography. The same meshes as the editor in the fitting cards' lit room.
import { FRONT_STYLES } from '../../src/catalogue/domain/wardrobe/front-style-items';
import * as T from 'three';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { productStudio } from '../../src/website/presentation/viewport/product-studio';
import { oakMaps, preloadOakTextures } from '../../src/view-3d/presentation/wood-textures';
import { styledFront, styleLines } from '../../src/view-3d/presentation/front-style-geometry';
import { pullModel } from '../../src/view-3d/presentation/handle-models';
import { DEFAULT_FRONT, styleGrips } from '../../src/furniture/domain/wardrobe/front-styles';
import { HANDLES, HANDLE_FINISH_DEFS, PUSH_TO_OPEN, DEFAULT_HANDLE, resolveHandle } from '../../src/catalogue/domain/wardrobe/handles';

const studioCtx = platformStudio();
const renderer = new T.WebGLRenderer();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const room = new RoomEnvironment(), pmrem = new T.PMREMGenerator(renderer);
// The editor uses centimetre lights with no inverse-square falloff. Use only the studio's softbox panels.
room.remove(...room.children.filter(o => o.isLight));
const env = pmrem.fromScene(room, .025).texture;
room.dispose();
pmrem.dispose();
preloadOakTextures(document);
const mat = (color, options) => new T.MeshStandardMaterial({ color: new T.Color(color).convertSRGBToLinear(), roughness: .48, ...options });
const wood = mat('#ddbe99', { ...oakMaps(document, 'veneer'), normalScale: new T.Vector2(.35, .35) });
const lacquer = '#b9bbb0', paint = mat(lacquer), dark = mat('#38332e'), inside = mat('#907965');
const board = mat('#e0dace');
const finishes = HANDLE_FINISH_DEFS.filter(f => f.key !== PUSH_TO_OPEN);
const metals = new Map(finishes.map(f => [f.key, mat(f.colour, f.sheen === 'matte'
  ? { metalness: .34, roughness: .52 } : { metalness: .83, roughness: .26 })]));
const panelKinds = ['none', 'glass', 'mirror', 'hinged', 'sliding', 'lift-up', 'fixed'];
export const keys = [...FRONT_STYLES.map(s => 'door-' + s.key), ...panelKinds.map(k => 'panel-' + k),
  ...finishes.map(f => 'handles-' + f.key), ...HANDLES.map(h => 'handle-' + h.key)];
function box(parent, material, w, h, d, x, y, z, radius = .14) {
  const mesh = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, radius), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function pull(parent, kind, finish, length, vertical, x, y, z, size = 128) {
  const handle = resolveHandle(studioCtx, { handleKind: kind, handleSize: size, handleFinish: finish });
  const mesh = pullModel(handle, length, metals.get(finish), vertical);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
const sample = document.createElement('canvas');
function photograph(group, elevation, width, height) {
  sample.width = width;
  sample.height = height;
  const studio = productStudio(renderer, env, group, sample, elevation);
  studio.setView('angle');
  for (let i = 0; i < 20; i++) studio.sample();
  studio.dispose();
  group.traverse(o => o.geometry?.dispose());
  return sample;
}

// The same neutral lacquer and lighting keep the profiles comparable across the range.
function front(parent, style, w, h) {
  const outline = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  const geo = styledFront(outline, 2, style)?.face;
  if (!geo) return box(parent, paint, w, h, 2, w / 2, h / 2, -1, .24);
  // productStudio clones its materials. Bake the viewport's cavity term into the sample's vertex colours.
  const shade = geo.getAttribute('frontCavity'), colours = [];
  for (let i = 0; i < shade.count; i++) {
    const value = 1 - shade.getX(i);
    colours.push(value, value, value);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  const mesh = new T.Mesh(geo, mat(lacquer, { vertexColors: true }));
  mesh.position.z = -1;
  parent.add(mesh);
  return mesh;
}
// A small sample brings a 10 mm edge into focus without widening the actual moulding.
function edgeDetail(style) {
  const group = new T.Group(), sample = new T.Group();
  group.add(sample);
  sample.rotation.x = -Math.PI / 2;
  sample.position.set(-49, 9.8, 36);
  sample.scale.setScalar(4.9);
  front(sample, style, 20, 15);
  // productStudio photographs meshes only. Reproduce the editor's two fine moulding lines on the sample.
  const detail = styleLines([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 15 }, { x: 0, y: 15 }], style);
  for (const loop of detail.loops) {
    loop.forEach((v, i) => {
      const other = loop[(i + 1) % loop.length], centre = v.clone().lerp(other, .5);
      const line = box(sample, mat('#77796d'), v.distanceTo(other), .082, .01, centre.x, centre.y, .01, .003);
      line.rotation.z = Math.atan2(other.y - v.y, other.x - v.x);
    });
  }
  return photograph(group, .65, 360, 300);
}

// The tall window reflected in a pair of mirrors, continuous across their meeting edges.
function reflection(side) {
  const pane = document.createElement('canvas'), ctx = pane.getContext('2d');
  pane.width = pane.height = 256;
  const start = side < 0 ? 0 : -256, band = ctx.createLinearGradient(start, 0, start + 512, 220);
  for (const [stop, hex] of [[0,'#939ea7'], [.22,'#acb8bf'], [.23,'#eff5f5'], [.37,'#dfe8ee'], [.38,'#a5afb3'],
    [.44,'#adb8bf'], [.45,'#e1ecef'], [.47,'#d6e5e9'], [.48,'#a4afb6'], [1,'#e3dbcf']]) band.addColorStop(stop, hex);
  ctx.fillStyle = band;
  ctx.fillRect(0,0,256,256);
  const map = new T.CanvasTexture(pane);
  map.colorSpace = T.SRGBColorSpace;
  return mat('#ffffff', { map, roughness: .12, metalness: .18 });
}

function cabinet(style, type, hardware) {
  const group = new T.Group(), w = 90, h = 69, d = 25;
  box(group, inside, w - 5, 5, d - 4, 0, 2.5, -d / 2 - 3);
  box(group, inside, w, h, 1, 0, h / 2 + 5, -d - 2);
  for (const x of [-1, 1]) box(group, wood, 1.8, h, d, x * (w / 2 - .9), h / 2 + 5, -d / 2 - 2.25);
  for (const y of [5.9, 29, 51, 74.1]) box(group, wood, w - 3.6, 1.8, d - .4, 0, y, -d / 2 - 2.5);
  for (const side of [-1, 1]) {
    const leaf = new T.Group(), width = w / 2 - .55;
    group.add(leaf);
    leaf.position.set(side < 0 ? -width - .35 : .35, 5, 0);
    if (type === 'none') continue;
    if (type === 'glass' || type === 'mirror') {
      if (type === 'mirror') box(leaf, dark, width, h, 1, width / 2, h / 2, -1.5);
      const glass = type === 'mirror' ? reflection(side) : mat('#95aeb4', { metalness: .85, roughness: .09, transparent: true, opacity: .4 });
      box(leaf, glass, width, h, .6, width / 2, h / 2, -.8);
      for (const x of [1, width - 1]) box(leaf, dark, 2, h, 2, x, h / 2, -1);
      for (const y of [1, h - 1]) box(leaf, dark, width - 4, 2, 2, width / 2, y, -1);
    } else front(leaf, style, width, h);
    const x = side < 0 ? width - 3.5 : 3.5;
    if (hardware) {
      const rail = pull(leaf, hardware.kind.key, hardware.finish, h, true, x, h / 2, 0);
      rail.scale.x = 2;
    } else if (type === 'sliding') {
      if (side > 0) { leaf.position.z += 2.4; leaf.position.x -= 19; }
      box(leaf, dark, 1.6, h, 2.3, 1, h / 2, -1);
    } else if (type === 'lift-up') {
      leaf.rotation.x = -1;
      leaf.position.add(new T.Vector3(0, h, 0).sub(new T.Vector3(0, h, 0).applyQuaternion(leaf.quaternion)));
      pull(leaf, DEFAULT_HANDLE.kind, 'matte_black', width, false, width / 2, 4, 0);
    } else if (!styleGrips(style) && type !== 'fixed') {
      const handle = pull(leaf, DEFAULT_HANDLE.kind, 'matte_black', h, true, x, 34, 0);
      handle.scale.set(1.55, 1.12, 1.15);
      if (type === 'hinged' && side < 0) leaf.rotation.y = -.6;
    }
  }
  return photograph(group, .27, 360, hardware ? 252 : 300);
}

// A small section of a door laid out on the studio floor. Looking across it shows the posts and finger clearance.
function hardware(kind, finish) {
  const group = new T.Group(), swatch = new T.Group();
  group.add(swatch);
  const single = kind.fixing === 'single', full = kind.sizes.includes('full'), edge = kind.fixing === 'back' || full && !kind.projectionMm;
  if (full && !edge) return cabinet(FRONT_STYLES.find(s => s.key === DEFAULT_FRONT.style), '', { kind, finish });
  const width = single ? 8.4 : 18, height = width * .56;
  const scale = 94 / width;
  swatch.scale.setScalar(scale);
  swatch.rotation.order = 'YXZ';
  swatch.rotation.y = .1;
  swatch.rotation.x = -Math.PI / 2;
  swatch.position.y = 1.2 * scale;
  box(swatch, wood, width, height, 1, 0, 0, -.7, .07);
  box(swatch, board, width, height, .22, 0, 0, -.11, .05);
  const handle = pull(swatch, kind.key, finish, width, false, 0, edge ? -height / 2 + .1 : 0, 0);
  if (edge) handle.rotation.z += Math.PI;
  return photograph(group, kind.fixing === 'none' ? .92 : .59, 360, 252);
}
export function render(key) {
  // The catalog links to one pull at a time. The editor loads a single sheet per metal.
  if (key.startsWith('handle-')) {
    const kind = HANDLES.find(h => h.key === key.slice(7));
    return hardware(kind, 'matte_black').toDataURL('image/webp', .9);
  }
  if (key.startsWith('handles-')) {
    const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d');
    sheet.width = 3 * 360;
    sheet.height = Math.ceil(HANDLES.length / 3) * 252;
    HANDLES.forEach((kind, i) => ctx.drawImage(hardware(kind, key.slice(8)), i % 3 * 360, Math.floor(i / 3) * 252));
    return sheet.toDataURL('image/webp', .87);
  }
  const style = FRONT_STYLES.find(s => key === 'door-' + s.key || key.startsWith('panel-') && s.key === DEFAULT_FRONT.style);
  const image = style.numbers.edge === 'moulded' ? edgeDetail(style) : cabinet(style, key.startsWith('panel-') ? key.slice(6) : '');
  return image.toDataURL('image/webp', .9);
}
