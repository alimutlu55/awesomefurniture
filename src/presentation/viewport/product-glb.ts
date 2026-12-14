import { Group } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

/** Scene units are centimetres, glTF units are metres. Keep the piece's
 * geometry, finishes and pose, excluding the studio set and camera. */
export function productGLB(subject: Group): Promise<Blob> {
  const exportRoot = new Group();
  exportRoot.scale.setScalar(.01);
  exportRoot.add(subject.clone());
  return new Promise((resolve, reject) => {
    new GLTFExporter().parse(exportRoot, data => {
      if (data instanceof ArrayBuffer) resolve(new Blob([data], { type: 'model/gltf-binary' }));
      else reject(Error('Expected binary glTF'));
    }, reject, { binary: true });
  });
}
