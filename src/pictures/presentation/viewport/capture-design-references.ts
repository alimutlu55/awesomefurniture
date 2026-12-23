import * as THREE from 'three';
import { DESIGN_REFERENCE_WIDTH, DESIGN_REFERENCE_HEIGHT, DESIGN_REFERENCE_JPEG_QUALITY, type DesignReferenceImage } from '../../application/projects/design-image';
import { DesignImageUserError } from '../design-image-errors';
import { createDesignPhoto, type DesignPhotoPorts } from './design-photo';
import { designReferenceCameras } from './design-reference-camera';
import { neutralReferenceMaterials } from './design-reference-materials';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

/** The views captured for an AI image, under the studio's items. */
export function createCaptureDesignReferences({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCaptureDesignReferences');

  /** Environment- and furniture-aware reference views, rendered off screen. */
  function captureDesignReferences(ports: DesignPhotoPorts): DesignReferenceImage[] {
    const { renderer, document, design } = ports;
    const width = DESIGN_REFERENCE_WIDTH, height = DESIGN_REFERENCE_HEIGHT;
    if (renderer.getContext().isContextLost()) throw new DesignImageUserError('CAPTURE_FAILED');
    const { photo, subject, furnish, frame: resolve, dispose } = createDesignPhoto({ studioCtx, ...ports });
    // A depth/stencil attachment gives the target 24-bit depth. With 16-bit depth nearby backs, walls and shading
    // planes fight at room-scale distances, producing diagonal stripes.
    const target = new THREE.WebGLRenderTarget(width, height, { stencilBuffer: true, samples: 4, colorSpace: THREE.SRGBColorSpace });
    const previousTarget = renderer.getRenderTarget();
    const previousShadows = renderer.shadowMap.enabled;
    const previousToneMapping = renderer.toneMapping, previousExposure = renderer.toneMappingExposure;
    let neutral: ReturnType<typeof neutralReferenceMaterials> | undefined;
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    const pixels = new Uint8Array(width * height * 4);
    try {
      if (!context) throw new DesignImageUserError('CAPTURE_FAILED');
      furnish();
      neutral = neutralReferenceMaterials(photo);
      renderer.shadowMap.enabled = false;
      renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1;
      const shots = designReferenceCameras(subject, design.wardrobes, design.studio);
      return shots.map(({ view, camera: shot, target: shotTarget }) => {
        resolve(shot);
        renderer.setRenderTarget(target);
        renderer.render(photo, shot);
        renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
        const frame = context.createImageData(width, height);
        for (let y = 0; y < height; y++) {
          frame.data.set(pixels.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
        }
        context.putImageData(frame, 0, 0);
        context.globalCompositeOperation = 'destination-over';
        context.fillStyle = '#e7e1d6'; context.fillRect(0, 0, width, height);
        context.globalCompositeOperation = 'source-over';
        return {
          view, mimeType: 'image/jpeg', data: canvas.toDataURL('image/jpeg', DESIGN_REFERENCE_JPEG_QUALITY).split(',')[1]!, width, height,
          camera: { position: shot.position.toArray(), target: shotTarget, fov: shot.fov }
        };
      });
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.shadowMap.enabled = previousShadows;
      renderer.toneMapping = previousToneMapping; renderer.toneMappingExposure = previousExposure;
      neutral?.dispose();
      target.dispose(); dispose();
      renderer.shadowMap.needsUpdate = true;
    }
  }
  return { captureDesignReferences };
}
