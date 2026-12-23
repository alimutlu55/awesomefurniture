import * as THREE from 'three';
import { LIGHT_UNITS } from './three-compat';


/** A box of the scene to light: centre and size on the floor, height. Centimetres. */
export interface LitBounds { readonly x: number; readonly z: number; readonly w: number; readonly d: number; readonly h: number }

/** The light of one time of day: where the sun comes from, and each light's sRGB colour and strength. */
export interface LightSetting {
  readonly direction: readonly [number, number, number];
  readonly sun: readonly [colour: number, intensity: number];
  readonly sky: readonly [sky: number, ground: number, intensity: number];
  readonly fill: readonly [colour: number, intensity: number];
  readonly ambient: readonly [colour: number, intensity: number];
  /** Where the sky fill comes from (towards it from the scene); absent: front right, the editor's studio fill. */
  readonly fillDirection?: readonly [number, number, number] | undefined;
}

/** A room's lamp: where it hangs (cm), its sRGB colour and strength, and how far its light carries. */
export interface LampSetting { readonly x: number; readonly y: number; readonly z: number; readonly colour: number; readonly intensity: number; readonly reach: number }

/** How catalog boards take the colour of the light (board-color-rendering.ts): `tint` 0 shows a decor's own colour
 * whatever the light (the colour reference), 1 lets warm or cool light colour it fully; `exposure` is the eye adapting. */
export interface BoardLight { readonly tint: { value: number }; readonly exposure: { value: number } }

/** The editor's own light, a photographed interior at midday. */
export const MIDDAY_LIGHT: LightSetting = {
  direction: [-1.4, 2.1, 2.6], sun: [0xfff3e4, 1.1], sky: [0xfff1de, 0x6b5a46, .2], fill: [0xdfe8ff, .25], ambient: [0xffffff, .06],
};

/** Drape Lab room illumination, with shadow bounds fitted to the editor's centimetre scene. */
export function createSceneLighting(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8d877d).convertSRGBToLinear(), side: THREE.BackSide })));
  function panel(w: number, h: number, position: [number, number, number], strength: number, color: [number, number, number]) {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    material.color.setRGB(color[0] * strength, color[1] * strength, color[2] * strength);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(...position);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  }
  panel(4, 3, [-3.2, 1.8, 3.6], 4.5, [1, .96, .9]);
  panel(5, 5, [0, 2.9, 0], 2.2, [1, .98, .95]);
  panel(3, 2, [3.6, .8, 2.4], 1, [.85, .9, 1]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6e5a42).convertSRGBToLinear() }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.6;
  room.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environmentTarget = pmrem.fromScene(room, .03);
  pmrem.dispose();
  room.traverse(object => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      (object.material as THREE.Material).dispose();
    }
  });
  scene.environment = environmentTarget.texture;

  // Light colours are given in linear space (three-compat.ts); the reference uses automatic colour management.
  const linear = (hex: number) => new THREE.Color(hex).convertSRGBToLinear();
  const ambient = new THREE.AmbientLight(0xffffff, .06 * LIGHT_UNITS);
  const sky = new THREE.HemisphereLight(linear(0xfff1de), linear(0x6b5a46), .2 * LIGHT_UNITS);
  const fill = new THREE.DirectionalLight(linear(0xdfe8ff), .25 * LIGHT_UNITS);
  fill.position.set(220, 140, 220);
  const STUDIO_FILL = new THREE.Vector3(220, 140, 220).normalize(), fillDirection = STUDIO_FILL.clone();
  // The room's lamp: off until a person turns it on. No shadows: a point light's shadow costs six renders.
  const lamp = new THREE.PointLight(0xffffff, 0, 0, 1.2);
  lamp.visible = false;
  scene.add(lamp);
  const boardLight: BoardLight = { tint: { value: 0 }, exposure: { value: 1 } };
  const sun = new THREE.DirectionalLight(linear(0xfff3e4), 1.1 * LIGHT_UNITS);
  scene.add(ambient, sky, fill, fill.target, sun, sun.target);
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -.0006;
  sun.shadow.normalBias = .6;
  const direction = new THREE.Vector3(...MIDDAY_LIGHT.direction).normalize();
  let lit: LitBounds = { x: 0, z: 0, w: 300, d: 300, h: 250 };

  function fit(bounds: LitBounds) {
    lit = bounds;
    const reach = Math.max(bounds.w, bounds.d, bounds.h, 200) * .75 + 40;
    // Centred on the scene's middle height, not the floor: centred on the floor, the shadow camera's reach left the
    // top of a tall wardrobe outside it, unshadowed (a lit stripe under the top).
    sun.target.position.set(bounds.x, bounds.h / 2, bounds.z);
    sun.position.copy(sun.target.position).addScaledVector(direction, reach * 3);
    fill.position.copy(sun.target.position).addScaledVector(fillDirection, reach * 3);
    fill.target.position.copy(sun.target.position);
    const c = sun.shadow.camera;
    c.left = c.bottom = -reach;
    c.right = c.top = reach;
    c.near = reach;
    c.far = reach * 5;
    c.updateProjectionMatrix();
  }
  fit(lit);

  /** Changes the time of day: the sun's direction and every light's colour and strength. */
  function set(setting: LightSetting) {
    direction.set(...setting.direction).normalize();
    sun.color.copy(linear(setting.sun[0])); sun.intensity = setting.sun[1] * LIGHT_UNITS;
    sky.color.copy(linear(setting.sky[0])); sky.groundColor.copy(linear(setting.sky[1])); sky.intensity = setting.sky[2] * LIGHT_UNITS;
    fill.color.copy(linear(setting.fill[0])); fill.intensity = setting.fill[1] * LIGHT_UNITS;
    ambient.color.copy(linear(setting.ambient[0])); ambient.intensity = setting.ambient[1] * LIGHT_UNITS;
    fillDirection.copy(setting.fillDirection ? new THREE.Vector3(...setting.fillDirection).normalize() : STUDIO_FILL);
    sun.castShadow = setting.sun[1] > .05;
    fit(lit);
    renderer.shadowMap.needsUpdate = true;
  }

  /** Turns the room's lamp on where `setting` says, or off. */
  function setLamp(setting: LampSetting | null) {
    lamp.visible = !!setting && setting.intensity > 0;
    if (!setting) { lamp.intensity = 0; return; }
    lamp.position.set(setting.x, setting.y, setting.z);
    lamp.color.copy(linear(setting.colour));
    lamp.intensity = setting.intensity * LIGHT_UNITS;
    lamp.distance = setting.reach;
  }
  /** How catalog boards take the light's colour and the eye's adaptation (BoardLight). */
  function setBoards(tint: number, exposure: number) { boardLight.tint.value = tint; boardLight.exposure.value = exposure; }

  return {
    sun, fit, set, setLamp, setBoards, boardLight,
    dispose() { scene.remove(ambient, sky, fill, fill.target, sun, sun.target, lamp); environmentTarget.dispose(); scene.environment = null; },
  };
}
