import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { Point2 } from './frame-geometry';
import { asOnScreen } from './three-compat';

/**
 * A mirror on a front: a planar Reflector that shows the room, in the outline of the panel it covers. The one mirror of
 * the 3D view: hinged doors and drawer fronts (front-surface.ts) and sliding leaves (sliding-door-renderer.ts) all draw
 * theirs with it, from a decor whose `glassStyle` ends in "mirror" (silver or bronze).
 */
let reflecting = false;

/** Whether a front in this material is a mirror. */
export const isMirror = (material: THREE.Material) => !!(material.userData.glassStyle as string | undefined)?.endsWith('mirror');

/** A mirror over the face of a panel `depth` thick centred at `z`, its outline in the parent's frame. */
export function addMirror(outline: readonly Point2[], depth: number, z: number, material: THREE.Material, parent: THREE.Object3D) {
  const style = material.userData.glassStyle as string | undefined;
  const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(p.x, p.y)));
  // Reflector blends its colour over the reflection as an overlay: mid-grey (0x808080) leaves the room as it is, lighter
  // washes it out to white. Silver is a touch darker and cooler than neutral, as real silvered glass; bronze is warm.
  // Scene units are centimetres with camera.far = 50000: a positive clipBias (e.g. 0.003) pushes the oblique near clip
  // plane ~1 cm behind the mirror into the cabinet interior, letting clothes, drawer handles and hinges bleed into the
  // reflection. A slight negative clipBias keeps everything behind the mirror strictly clipped.
  const mirror = new Reflector(new THREE.ShapeGeometry(shape), { color: new THREE.Color(style === 'bronze_mirror' ? 0x8f7558 : 0x7a7f83),
    textureWidth: 512, textureHeight: 1024, clipBias: -0.0005 });
  mirror.position.z = z + depth / 2 + .01;
  mirror.userData.planarMirror = true;
  // The reflection is drawn as the room is on screen, each surface tone mapped as it asks; the mirror adds none of its own.
  asOnScreen(mirror.getRenderTarget());
  (mirror.material as THREE.Material).toneMapped = false;
  // A hair in front of the leaf's own face: without an offset the two fight for each pixel and the glass stripes.
  Object.assign(mirror.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const renderReflection = mirror.onBeforeRender.bind(mirror);
  mirror.onBeforeRender = (...args) => {
    if (reflecting) return;
    // The whole room, walls the view lowers included (studio-renderer.ts), so the mirror never shows the room cut open.
    const restore = (args[1].userData.wholeRoom as (() => () => void) | undefined)?.();
    // The view clears to a transparent canvas over the page's backdrop; the reflection has no page behind it, so it clears
    // to the backdrop's colour, opaque, or what stands round the piece would reflect as black.
    const renderer = args[0], alpha = renderer.getClearAlpha();
    renderer.setClearAlpha(1);
    reflecting = true; try { renderReflection(...args); } finally { reflecting = false; renderer.setClearAlpha(alpha); restore?.(); }
  };
  (mirror.material as THREE.Material).addEventListener('dispose', () => mirror.getRenderTarget().dispose());
  parent.add(mirror);
  return mirror;
}
