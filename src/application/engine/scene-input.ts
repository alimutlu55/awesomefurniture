import type { EditorScene } from '../projects/editor-scene';
import type { DrawingInput } from '../../domain/drawings/room-pieces';

/** What the drawings, Make and the engine are made from: the room and every piece in it as it stands, and who the home is
 * for where the project says it. */
export function drawingInputOf(scene: EditorScene): DrawingInput {
  const { personHeight: height, maxReach: reach } = scene, person = height === undefined && reach === undefined ? {} : { person: { height, reach } };
  return { ...person, studio: scene.studio, pieces: scene.wardrobes.map(c => ({ id: c.id, name: c.name, x: c.x, y: c.y || 0, z: c.z, angle: c.angle, design: c.state })) };
}
