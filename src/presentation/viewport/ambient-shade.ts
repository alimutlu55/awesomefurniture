import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** How the shade is set, in the scene's centimetres. */
export const AMBIENT_SHADE = {
  /** How far a surface looks for what closes it in: crisp architectural corner & contact grounding without polluting open faces. */
  reach: 42,
  /** How thick something must be to count as closing a surface in; thin casings and trims no longer cast oversized halos. */
  thickness: 16,
  /** Linear-space darkening in a fully closed-in corner (0 none, 1 the shade colour itself). */
  strength: .48,
  /** The colour a closed-in corner goes to: clean warm-neutral architectural stone, never muddy brown. */
  colour: [.45, .43, .41] as const,
};

/** What both shaders below read the solid surfaces with: where a point of the picture stands, the way it faces, and how
 * much another point belongs to the same surface (it faces the same way and lies in its plane). */
const SURFACE = `
  uniform highp sampler2D tNormal; uniform highp sampler2D tDepth; uniform mat4 cameraProjectionMatrixInverse;
  // A coarse shade point lies just where four surface pixels meet: a nudge settles, for every reader, which one is meant.
  vec2 nudge(vec2 at) { return at + .25 / vec2(textureSize(tDepth, 0)); }
  vec3 standsExact(vec2 at) {
    vec4 p = cameraProjectionMatrixInverse * vec4(vec3(at, textureLod(tDepth, at, 0.).r) * 2. - 1., 1.);
    return p.xyz / p.w;
  }
  vec3 standsAt(vec2 point) { return standsExact(nudge(point)); }
  vec3 facesExact(vec2 at) { return normalize(textureLod(tNormal, at, 0.).rgb * 2. - 1.); }
  vec3 facesAt(vec2 at) { return facesExact(nudge(at)); }
  float sameSurface(vec3 position, vec3 facing, vec2 at) {
    float way = max(dot(facing, facesAt(at)), 0.);
    float way2 = way * way;
    return way2 * way2 * way2 * max(1. - abs(dot(position - standsAt(at), facing)) / 6., 0.);
  }`;

/** Takes the grain out of the shade. Each point looks round itself in one of 25 ways, laid out as a 5 x 5 tile over the
 * picture, so a mean that takes every column and every row of the tile alike holds each way once and leaves no grain,
 * where a scattered sample of them leaves specks. It is taken along the rows, then down the columns (`along`), less of a
 * point the farther it lies, so no step shows where the shade runs from light to dark. Only points of the same surface
 * count: no shade runs over an edge. */
const SMOOTH = `
  varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 resolution; uniform vec2 along; ${SURFACE}
  void main() {
    if (textureLod(tDepth, nudge(vUv), 0.).r >= 1.) { gl_FragColor = vec4(1.); return; }
    vec3 position = standsAt(vUv), facing = facesAt(vUv);
    float sum = 5. * textureLod(tDiffuse, vUv, 0.).r, total = 5.;
    for (int i = -4; i <= 4; i++) {
      if (i == 0) continue;
      vec2 at = vUv + along * float(i) / resolution;
      float weight = (5. - abs(float(i))) * sameSurface(position, facing, at);
      sum += weight * textureLod(tDiffuse, at, 0.).r; total += weight;
    }
    gl_FragColor = vec4(vec3(sum / total), 1.);
  }`;

/** Lays the shade over the picture in linear light space (converting the multiplier to sRGB before DstColor blending).
 * Reads exact surface texels at canvas resolution and softens alpha transitions along glass/silhouette edges. */
const LAY = `
  varying vec2 vUv; uniform sampler2D shade; uniform float strength; uniform vec3 colour; ${SURFACE}
  void main() {
    vec2 texel = 1. / vec2(textureSize(tNormal, 0));
    float cTakes = textureLod(tNormal, vUv, 0.).a;
    if (cTakes <= 0.) { gl_FragColor = vec4(1.); return; }
    float takes = cTakes * (.2 + .2 * (
      textureLod(tNormal, vUv + vec2(texel.x, 0.), 0.).a + textureLod(tNormal, vUv - vec2(texel.x, 0.), 0.).a +
      textureLod(tNormal, vUv + vec2(0., texel.y), 0.).a + textureLod(tNormal, vUv - vec2(0., texel.y), 0.).a));
    vec2 points = vec2(textureSize(shade, 0)), place = vUv * points - .5, first = floor(place), part = place - first;
    vec3 position = standsExact(vUv), facing = facesExact(vUv);
    float sum = 0., total = 0.;
    for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
      vec2 at = (first + vec2(float(x), float(y)) + .5) / points;
      float near = (x == 0 ? 1. - part.x : part.x) * (y == 0 ? 1. - part.y : part.y);
      float weight = (near + .01) * (sameSurface(position, facing, at) + .001);
      sum += weight * textureLod(shade, at, 0.).r; total += weight;
    }
    vec3 linearShade = mix(vec3(1.), colour, (1. - sum / total) * strength * takes);
    gl_FragColor = vec4(pow(max(linearShade, vec3(0.)), vec3(1. / 2.2)), 1.);
  }`;

/** Every one of `wanted` in `source` put in its place; a three.js that words its shader otherwise is found out at once. */
const reword = (source: string, wanted: [from: string, to: string][]) => wanted.reduce((text, [from, to]) => {
  if (!text.includes(from)) throw new Error(`ambient-shade: three's GTAO shader no longer has "${from}"`);
  return text.replaceAll(from, to);
}, source);

/** A point looks for what closes it in at a few distances only, the same at every point, which draws a ring round a
 * cabinet at each of them. Here the 25 directions of the tile also stand at 25 places between one distance and the next,
 * well spread over the directions, so the mean of the tile (`SMOOTH`) holds every distance and the rings melt away.
 * Ignoring micro-features under 1.5 cm prevents 2 mm drawer reveals and rounded bevels from self-aliasing. */
function lookEvenly(occlusion: GTAOPass) {
  const { gtaoMaterial: material, gtaoNoiseTexture: tile } = occlusion, way = tile.image.data as Uint8Array;
  material.vertexShader = 'uniform highp sampler2D tDepth;\n' + reword(material.vertexShader, [['vUv = uv;', 'vUv = uv + .25 / vec2(textureSize(tDepth, 0));']]);
  material.fragmentShader = reword(material.fragmentShader, [
    ['0.5 + 0.5 * noiseTexel.w', '1.'],
    ['pow(float(j + 1) / float(STEPS)', 'pow((float(j) + .5 + noiseTexel.w) / float(STEPS)'],
    ['2. / float(j + 2)', '2. / (float(j) + 1.5 + noiseTexel.w)'],
    ['if (abs(viewDelta.z) < thickness)', 'if (abs(viewDelta.z) < thickness && dot(viewDelta, viewDelta) > 2.25)'],
  ]);
  // Five directions and back at once (samples = 30), so directions a tenth of a turn apart are one and the same.
  const turn = (i: number) => (Math.atan2(way[i * 4 + 1]! - 127.5, way[i * 4]! - 127.5) + 2 * Math.PI) % (Math.PI / 5);
  [...Array(way.length / 4).keys()].sort((a, b) => turn(a) - turn(b))
    .forEach((i, rank, all) => { way[i * 4 + 3] = Math.round(255 * ((rank * 7) % all.length) / (all.length - 1)); });
}

/** Frames the view must stand still before the shade is found finely, how often (ms) it is found again at rest, and
 * the most points the shade is found at: finely, and while the view moves. */
const REST = 5, REFRESH = 1500, FINEST = 6e6, MOVING = 1.2e6;

type Swap = [mesh: THREE.Mesh, material: THREE.Material | THREE.Material[], before: THREE.Mesh['onBeforeRender'] | null];

/** What takes no part in the shade: see-through, overlays, shadow-only planes, or slim hardware (handles/rails). */
const apart = (material: THREE.Material) => !material.visible || material.transparent || !material.depthWrite || !material.colorWrite || material.userData.noAmbientShade === true;

/** What closes other surfaces in but takes no shade itself: what shines by itself or is drawn unlit (a lamp, a window's
 * daylight), and what says so (`takesNoShade`: cloth, whose folds are finer than the shade can read). */
const unshaded = (material: THREE.Material) => material.userData.takesNoShade === true || (material as THREE.MeshBasicMaterial).isMeshBasicMaterial === true;

/**
 * The soft shade where surfaces close each other in: the corner of a room, under a shelf, behind hanging clothes, where a
 * cabinet meets the floor. The room's lights do not give it (they light every surface as if it stood alone), and it is
 * most of what makes a drawn room read as a real one.
 *
 * It is worked out from the picture itself after the scene is drawn (ground-truth ambient occlusion, three.js's
 * `GTAOPass`): the scene's solid surfaces are drawn once more as depth and direction, the shade is found from those,
 * smoothed, and laid over the finished picture as a linear-space tint. Nothing else about how the scene is drawn changes, so a board's colour in open light stays the colour reference it is.
 */
export function createAmbientShade(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const depth = new THREE.DepthTexture(1, 1);
  // Bytes hold a direction well enough, and they are drawn at the canvas's own size.
  const surfaces = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.UnsignedByteType, depthTexture: depth });
  const occlusion = new GTAOPass(scene, camera, 1, 1, { depthTexture: depth, normalTexture: surfaces.texture });
  occlusion.updateGtaoMaterial({ radius: AMBIENT_SHADE.reach, thickness: AMBIENT_SHADE.thickness, distanceExponent: 1.6, distanceFallOff: 1, scale: 1.05, samples: 30, screenSpaceRadius: false });
  // The pass's own smoothing scatters its samples and leaves specks: ours takes its place, reading the same inputs.
  occlusion.pdMaterial.fragmentShader = SMOOTH;
  const smoothing = occlusion.pdMaterial.uniforms as Record<string, THREE.IUniform>, smooth = new FullScreenQuad(occlusion.pdMaterial);
  const along = new THREE.Vector2(1, 0);
  smoothing.along = { value: along };
  lookEvenly(occlusion);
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
    uniforms: {
      shade: { value: null as THREE.Texture | null }, tNormal: { value: surfaces.texture }, tDepth: { value: depth },
      cameraProjectionMatrixInverse: { value: camera.projectionMatrixInverse },
      strength: { value: AMBIENT_SHADE.strength }, colour: { value: new THREE.Vector3(...AMBIENT_SHADE.colour) },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: LAY,
    depthTest: false, depthWrite: false, toneMapped: false,
    // Multiplies the picture already drawn and leaves its alpha alone.
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const overlay = new FullScreenQuad(tint), size = new THREE.Vector2(), clear = new THREE.Color();
  const hidden: THREE.Object3D[] = [], swapped: Swap[] = [];
  const view = new THREE.Matrix4(), seen = new THREE.Matrix4(), sizeSeen = new THREE.Vector2();
  let width = 1, height = 1, on = true, rest = 0, found = -Infinity;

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

  /** Works the shade out for the scene as it stands, `detail` shade pixels to a CSS pixel; the surfaces it is laid on are
   * read at `surface` pixels to one, which keeps edges clean however coarse the shade. */
  function find(detail: number, surface: number) {
    const w = Math.max(1, Math.round(size.x * detail)), h = Math.max(1, Math.round(size.y * detail));
    if (w !== width || h !== height) { occlusion.setSize(w, h); width = w; height = h; }
    surfaces.setSize(Math.max(1, Math.round(size.x * surface)), Math.max(1, Math.round(size.y * surface)));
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
    // It writes nowhere itself (`OUTPUT.Off`): the shade smoothed along its rows is read from `pdRenderTarget`, and
    // smoothed down its columns into the target the raw shade has no more use of.
    occlusion.render(renderer, surfaces, surfaces, 0, false);
    const raw = smoothing.tDiffuse!.value;
    smoothing.tDiffuse!.value = occlusion.pdRenderTarget.texture; along.set(0, 1);
    renderer.setRenderTarget(occlusion.gtaoRenderTarget);
    smooth.render(renderer);
    smoothing.tDiffuse!.value = raw; along.set(1, 0);
    tint.uniforms.shade!.value = occlusion.gtaoRenderTarget.texture;
  }

  /**
   * Lays the shade over the picture of the scene just drawn on the canvas. Finding the shade finely costs more than
   * drawing the scene, so it is found that way once, when the view and the scene (`changed`: something in it moved) have
   * come to rest, and again every so often for what changes without saying so. While either moves it is found coarsely
   * each frame; its edges stay the picture's own (`LAY`).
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
      const ratio = renderer.getPixelRatio(), coarse = Math.min(ratio / 2, Math.sqrt(MOVING / (size.x * size.y))), fine = Math.max(coarse, Math.min(Math.max(ratio, 2), Math.sqrt(FINEST / (size.x * size.y))));
      const target = renderer.getRenderTarget();
      find(rest >= REST ? fine : coarse, ratio);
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
    dispose() { surfaces.dispose(); depth.dispose(); occlusion.dispose(); facings.forEach(m => m.dispose()); tint.dispose(); overlay.dispose(); smooth.dispose(); },
  };
}
