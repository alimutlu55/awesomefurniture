import * as THREE from 'three';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { drawPicture } from '../../../view-3d/presentation/capture-preview';
import type { DesignReferenceImage } from '../../application/projects/design-image';
import { createDesignPhoto, type DesignPhotoPorts } from './design-photo';

const WIDTH = 1024, HEIGHT = 768, QUALITY = .85;

/** Lights a photograph as the editor's scene is lit now. The lights are copies: each keeps shadows of its own. */
function lightAs(scene: THREE.Scene, photo: THREE.Scene) {
  photo.environment = scene.environment;
  const lights = scene.children.filter(child => child instanceof THREE.Light && child.visible).map(light => light.clone() as THREE.Light);
  photo.add(...lights);
  // A sun shines at its target, which stands in the scene beside it.
  for (const light of lights) if (light instanceof THREE.DirectionalLight) photo.add(light.target);
  return () => { for (const light of lights) light.dispose(); };
}

/** The picture of the design a person sees before they order an image of it, under the studio's items. */
export function createCaptureDesignPicture({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCaptureDesignPicture');

  /** The design from where a reference view was taken, but lit and shaded as in the editor: the address of a JPEG, or null
   * where it cannot be drawn. */
  function captureDesignPicture(ports: DesignPhotoPorts, from: DesignReferenceImage['camera']): string | null {
    const { renderer, scene, document } = ports, { photo, furnish, frame, dispose } = createDesignPhoto(studioCtx, ports), dark = lightAs(scene, photo);
    try {
      furnish();
      const target = new THREE.Vector3().fromArray(from.target), camera = new THREE.PerspectiveCamera(from.fov, WIDTH / HEIGHT);
      camera.position.fromArray(from.position); camera.lookAt(target);
      const distance = camera.position.distanceTo(target);
      camera.near = Math.max(1, distance * .005); camera.far = distance + 5000;
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      frame(camera);
      // A mirror is drawn for the camera that looks into it: here it would show what the editor saw last.
      photo.traverse(object => { if (object.userData.planarMirror) object.visible = false; });
      renderer.shadowMap.needsUpdate = true;
      return drawPicture(renderer, photo, camera, document, { width: WIDTH, height: HEIGHT, quality: QUALITY });
    } catch { return null; } // An image can be ordered without it.
    finally { dark(); dispose(); renderer.shadowMap.needsUpdate = true; }
  }
  return { captureDesignPicture };
}
