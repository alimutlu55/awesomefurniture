import type { DrawingInput } from '../../furniture/domain/placed-piece';
import type { EditorScene } from '../../editing/application/projects/editor-scene';

/** What the drawings, Make and the engine are made from: the room and every piece in it as it stands, and the project's max
 * reach where it has one. */
export function drawingInputOf(scene: EditorScene): DrawingInput {
  return { ...scene.maxReach === undefined ? {} : { maxReach: scene.maxReach }, studio: scene.studio, pieces: scene.wardrobes.map(c => ({ id: c.id, name: c.name, x: c.x, y: c.y || 0, z: c.z, angle: c.angle, design: c.state })) };
}
