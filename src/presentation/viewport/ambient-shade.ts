import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** How the shade is set, in the scene's centimetres. */
export const AMBIENT_SHADE = {
  /** How far a surface looks for what closes it in: the width of a corner's shade. */
  reach: 110,
  /** How thick something must be to count as closing a surface in; thinner than this, light passes behind it. */
  thickness: 45,
  /** How dark a fully closed-in corner gets (0 none, 1 the shade colour itself). */
  strength: .82,
  /** The colour a closed-in corner goes to: a warm dark, never black, as light bounced off wood and walls is. */
  colour: [.34, .29, .25] as const,
};

/** Frames the view must stand still before the shade is found finely, how often (ms) it is found again at rest, and
 * the most pixels the fine shade is found over. */
const REST = 5, REFRESH = 1500, FINEST = 6e6;

type Swap = [mesh: THREE.Mesh, material: THREE.Material | THREE.Material[], before: THREE.Mesh['onBeforeRender'] | null];

/** What takes no part in the shade: what is see-through, an overlay painted over the scene, or drawn only to cast a shadow. */
const apart = (material: THREE.Material) => !material.visible || material.transparent || !material.depthWrite || !material.colorWrite;

/** What closes other surfaces in but takes no shade itself: what shines by itself or is drawn unlit (a lamp, a window's
 * daylight), and what says so (`takesNoShade`: cloth, whose folds are finer than the shade can read). */
const unshaded = (material: THREE.Material) => material.userData.takesNoShade === true || (material as THREE.MeshBasicMaterial).isMeshBasicMaterial === true;

/**
 * The soft shade where surfaces close each other in: the corner of a room, under a shelf, behind hanging clothes, where a
 * cabinet meets the floor. The room's lights do not give it (they light every surface as if it stood alone), and it is
 * most of what makes a drawn room read as a real one.
 *
 * It is worked out from the picture itself after the scene is drawn (ground-truth ambient occlusion, three.js's
 * `GTAOPass`): the scene's solid surfaces are drawn once more as depth and direction, the shade is found from those, and
 * it is laid over the finished picture as a tint. Nothing else about how the
 * scene is drawn changes, so a board's colour in open light stays the colour reference it is.
 */
export function createAmbientShade(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const depth = new THREE.DepthTexture(1, 1);
  const surfaces = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType, depthTexture: depth });
  const occlusion = new GTAOPass(scene, camera, 1, 1, { depthTexture: depth, normalTexture: surfaces.texture });
  occlusion.updateGtaoMaterial({ radius: AMBIENT_SHADE.reach, thickness: AMBIENT_SHADE.thickness, distanceExponent: 1.8, distanceFallOff: 1, scale: 1.3, samples: 16, screenSpaceRadius: false });
  /** What smooths the shade's grain, over `radius` pixels: it blends only across one surface (within 12 cm of its plane). */
  const smooth = (radius: number) => occlusion.updatePdMaterial({ lumaPhi: 20, depthPhi: 12, normalPhi: 2, radius, radiusExponent: 1.2, rings: 3, samples: 16 });
  occlusion.output = GTAOPass.OUTPUT.Off;
  // A solid surface drawn as the way it faces: on the sides its material draws (so a room seen through its near wall
  // stays open) and set back as its material sets it (so a floor laid on a slab does not flicker through it). One that
  // takes no shade itself is marked in the alpha.
  const facings = new Map<string, THREE.MeshNormalMaterial>(), facingOf = new WeakMap<THREE.Material, THREE.MeshNormalMaterial>();
  function facing(material: THREE.Material) {
    let found = facingOf.get(material);
    if (!found) {
      const offset = material.polygonOffset ? [material.polygonOffsetFactor, material.polygonOffsetUnits] : [], plain = unshaded(material);
      const key = [material.side, plain, ...offset].join();
      found = facings.get(key);
      if (!found) {
        found = new THREE.MeshNormalMaterial({ side: material.side, blending: THREE.NoBlending, opacity: plain ? 0 : 1,
          polygonOffset: material.polygonOffset, polygonOffsetFactor: material.polygonOffsetFactor, polygonOffsetUnits: material.polygonOffsetUnits });
        facings.set(key, found);
      }
      facingOf.set(material, found);
    }
    return found;
  }
  const tint = new THREE.ShaderMaterial({
    uniforms: { shade: { value: null as THREE.Texture | null }, surfaces: { value: surfaces.texture }, strength: { value: AMBIENT_SHADE.strength }, colour: { value: new THREE.Vector3(...AMBIENT_SHADE.colour) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D shade; uniform sampler2D surfaces; uniform float strength; uniform vec3 colour; varying vec2 vUv;
      void main() { gl_FragColor = vec4(mix(vec3(1.), colour, (1. - texture2D(shade, vUv).r) * strength * texture2D(surfaces, vUv).a), 1.); }`,
    depthTest: false, depthWrite: false, toneMapped: false,
    // Multiplies the picture already drawn and leaves its alpha alone.
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const overlay = new FullScreenQuad(tint), size = new THREE.Vector2(), clear = new THREE.Color();
  const hidden: THREE.Object3D[] = [], swapped: Swap[] = [];
  const view = new THREE.Matrix4(), seen = new THREE.Matrix4(), sizeSeen = new THREE.Vector2();
  let width = 1, height = 1, on = true, smoothed = 0, rest = 0, found = -Infinity;

  /** Leaves only the solid surfaces in the scene, each as the way it faces. */
  function solidOnly() {
    scene.traverseVisible(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) {
        if ((object as THREE.Line).isLine || (object as THREE.Points).isPoints || (object as THREE.Sprite).isSprite) hidden.push(object);
        return;
      }
      const material = Array.isArray(mesh.material) ? mesh.material.find(m => !apart(m)) : apart(mesh.material) ? undefined : mesh.material;
      if (!material) { hidden.push(mesh); return; }
      // A mirror draws its reflection as it is drawn: not for this.
      swapped.push([mesh, mesh.material, Object.hasOwn(mesh, 'onBeforeRender') ? mesh.onBeforeRender : null]);
      if (Object.hasOwn(mesh, 'onBeforeRender')) mesh.onBeforeRender = THREE.Object3D.prototype.onBeforeRender;
      mesh.material = facing(material);
    });
    for (const object of hidden) object.visible = false;
  }
  function asDrawn() {
    for (const object of hidden) object.visible = true;
    for (const [mesh, material, before] of swapped) { mesh.material = material; if (before) mesh.onBeforeRender = before; }
    hidden.length = swapped.length = 0;
  }

  /** Works the shade out for the scene as it stands, `detail` shade pixels to a CSS pixel. */
  function find(detail: number) {
    const w = Math.max(1, Math.round(size.x * detail)), h = Math.max(1, Math.round(size.y * detail));
    if (w !== width || h !== height) { surfaces.setSize(w, h); occlusion.setSize(w, h); width = w; height = h; }
    if (smoothed !== detail) smooth(Math.max(4, 8 * (smoothed = detail)));
    const autoClear = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    solidOnly();
    try {
      renderer.setRenderTarget(surfaces);
      // Where nothing solid stands (the page behind the room, the sky through a window) there is nothing to shade.
      renderer.setClearColor(0x7777ff, 0);
      renderer.autoClear = true;
      renderer.render(scene, camera);
    } finally { asDrawn(); renderer.setClearColor(clear, alpha); renderer.autoClear = autoClear; }
    // It writes nowhere itself (`OUTPUT.Off`): the shade is read from `gtaoMap`.
    occlusion.render(renderer, surfaces, surfaces, 0, false);
    tint.uniforms.shade!.value = occlusion.gtaoMap;
  }

  /**
   * Lays the shade over the picture of the scene just drawn on the canvas. Finding the shade finely costs more than
   * drawing the scene, so it is found that way once, when the view and the scene (`changed`: something in it moved) have
   * come to rest, and again every so often for what changes without saying so. While either moves it is found coarsely
   * each frame, where its grain does not show.
   */
  function draw(changed = false, now = performance.now()) {
    if (!on) return;
    renderer.getSize(size);
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const moved = changed || !view.equals(seen) || size.x !== sizeSeen.x || size.y !== sizeSeen.y;
    seen.copy(view); sizeSeen.copy(size);
    rest = moved ? 0 : rest + 1;
    if (moved || rest === REST || now - found > REFRESH) {
      // Fine is two shade pixels to a CSS pixel or the canvas's own, whichever is more, within what a laptop can afford.
      const ratio = renderer.getPixelRatio(), coarse = ratio / 2, fine = Math.max(coarse, Math.min(Math.max(ratio, 2), Math.sqrt(FINEST / (size.x * size.y))));
      const target = renderer.getRenderTarget();
      find(rest >= REST ? fine : coarse);
      renderer.setRenderTarget(target);
      found = now;
    }
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    overlay.render(renderer);
    renderer.autoClear = autoClear;
  }

  return {
    draw,
    /** Turns the shade off (a device that cannot afford it, a picture that must stay as lit) or back on. */
    set(enabled: boolean) { on = enabled; },
    get on() { return on; },
    tint,
    occlusion,
    dispose() { surfaces.dispose(); depth.dispose(); occlusion.dispose(); facings.forEach(m => m.dispose()); tint.dispose(); overlay.dispose(); },
  };
}
