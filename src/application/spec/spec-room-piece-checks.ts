import type { EditorScene } from '../projects/editor-scene';
import { FINISHES, FIXTURES, fixtureKind } from '../../domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS, FURNISHING_FINISHES, furnishingKind } from '../../domain/studio/furnishings/furnishing-kinds';

/**
 * Which fixture or furnishing a spec's entry is about, and whether it may go where it says: the rules read from the entry
 * and the room alone, before anything in the room changes.
 */

export const wallId = (n: number) => 'w' + n;
export const numbers = (scene: EditorScene) => (scene.studio?.walls ?? []).map(w => w.id.replace(/^w/, '')).join(', ');

export type Family = 'fixture' | 'furnishing';
export const KINDS = {
  fixture: { list: FIXTURES, of: fixtureKind, at: 'room.fixtures', finishes: FINISHES },
  furnishing: { list: FURNISHINGS, of: furnishingKind, at: 'room.furnishings', finishes: FURNISHING_FINISHES },
} as const;
