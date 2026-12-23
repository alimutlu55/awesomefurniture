import { duplicateCeiling, duplicateOpening, moveSlope } from '../domain/room-part-tools';
import type { Studio } from '../../design/domain/studio/studio';
import type { RoomSelection } from '../../view-3d/presentation/studio-renderer';

/** The tools of a door, window, utility or built-in beyond its size (room-part-tools.ts): a copy beside it, and a sloped
 * ceiling taken to the wall tapped next. True when `key` was one of them. */
export function roomPartAction(key: string, { studio, selection, select, editStudio, pending, report, refresh }: {
  studio(): Studio | undefined; selection(): RoomSelection; select(next: NonNullable<RoomSelection>): void;
  editStudio(edit: (room: Studio) => Studio | null): boolean;
  /** The step that waits for a wall to be tapped (selectionState.pendingStudioAction). */
  pending(action: string): void; report(message: string): void; refresh(): void;
}): boolean {
  const chosen = selection();
  if (key === 'duplicate' && chosen?.kind === 'opening') {
    if (editStudio(room => duplicateOpening(room, chosen.id))) select({ kind: 'opening', id: studio()!.openings.at(-1)!.id });
    else report('This wall has no room for another one. Make room on it first.');
  } else if (key === 'duplicate' && chosen?.kind === 'ceiling') {
    if (editStudio(room => duplicateCeiling(room, chosen.id))) select({ kind: 'ceiling', id: studio()!.ceilings!.at(-1)!.id });
    else report('This wall has no room for another one. Make room on it first.');
  } else if (key === 'slope-wall' && chosen?.kind === 'ceiling') {
    pending('slope-to:' + chosen.id);
    report('Tap the wall it comes down to.');
  } else if (key.startsWith('slope-to:') && chosen?.kind === 'wall') {
    const id = key.slice(9);
    if (editStudio(room => moveSlope(room, id, chosen.id))) select({ kind: 'ceiling', id });
    else report('The sloped ceiling does not fit on this wall.');
  } else return false;
  refresh();
  return true;
}
