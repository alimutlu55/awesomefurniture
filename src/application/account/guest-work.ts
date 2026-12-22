import { createStudio, DEFAULT_STARTING_ROOM, type BuiltInStudioId } from '../../domain/studio/studio-templates';
import { singleWallStudio } from '../../domain/studio/studio-edit';
import type { ProjectDocument } from '../../domain/project/project';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/** Objects with their keys in order, so the same content compares equal however it was stored. */
const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)]))
    : value;
const same = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** Whether a guest's design holds work, under the studio's items. */
export function createGuestWork({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createGuestWork');

  /**
   * Whether a design holds anything the person did: a wardrobe added, a room built or changed (walls, openings, ceiling,
   * fixtures), a reach or the person's height set. The editor saves a fresh design as no wardrobe and the single starting wall, which is the same
   * rule the welcome uses for "nothing here yet": that is not work, and not worth asking about. Anything else is.
   */
  function hasDesignWork(document: ProjectDocument, startingRoom: BuiltInStudioId = DEFAULT_STARTING_ROOM, start?: ProjectDocument): boolean {
    if (start && isUntouchedStart(document, start)) return false;
    if (document.wardrobes.length || document.maxReach !== undefined || document.personHeight !== undefined) return true;
    // The business's starting room untouched (B81) is no work, as the bedroom is when it names none.
    return !!document.studio && !same(document.studio, createStudio(startingRoom)) && !same(document.studio, singleWallStudio(studioCtx));
  }
  return { hasDesignWork };
}

/** Ids a document is given as it is saved (its own, its pieces', their items'), never what the person did. */
const withoutIds = (value: unknown): unknown => Array.isArray(value) ? value.map(withoutIds)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([key]) => key !== 'id').map(([key, item]) => [key, withoutIds(item)]))
    : value;
const designOf = (document: ProjectDocument) => withoutIds({ wardrobes: document.wardrobes, studio: document.studio, maxReach: document.maxReach, personHeight: document.personHeight });

/** Whether a design is still the session's own start under a business's starting room (B81, `createSessionStart(...).untouched`): its room
 * as placed with its first piece, nothing moved, added or changed. Its ids may differ: they are given when it is saved. */
export function isUntouchedStart(document: ProjectDocument, start: ProjectDocument): boolean {
  return same(designOf(document), designOf(start));
}
