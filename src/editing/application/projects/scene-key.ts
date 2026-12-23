import { designKey } from '../../../design/domain/design-settings';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { EditorScene } from './editor-scene';

/** A piece as its key reads it: which one, where it stands, and its design. */
interface Placed { readonly id: number | string; readonly x: number; readonly y?: number | undefined; readonly z: number; readonly angle: number; readonly state: EditorDesign }

/** Pieces written down: the same text until one of them moves or turns, or what is read of a design (`read`) changes. */
export const placedKey = (pieces: readonly Placed[], read: (design: EditorDesign) => unknown = () => null): string =>
  JSON.stringify(pieces.map(({ id, x, y, z, angle, state }) => [id, x, y || 0, z, angle, read(state)]));

/** A scene written down: the same text until something in it changes. What is chosen in a piece is left out. */
export const sceneKey = ({ wardrobes, ...rest }: EditorScene): string => JSON.stringify([rest, wardrobes.map(({ state, chosen: _chosen, ...piece }) => [piece, designKey(state)])]);
