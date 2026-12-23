import { designKey } from '../../domain/design/design-settings';
import type { EditorScene } from './editor-scene';

/** A scene written down: the same text until something in it changes. What is chosen or shown open in a piece is left out. */
export const sceneKey = (scene: EditorScene): string => JSON.stringify({ ...scene, wardrobes: scene.wardrobes.map(piece => ({ ...piece, state: designKey(piece.state) })) });
