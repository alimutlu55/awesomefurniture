import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { EditorCabinet } from '../../application/projects/editor-scene';
import { piecefronts } from '../../domain/drawings/fronts';
import { isDrawerBoxFitting } from '../../domain/make/board-values';
import { frontsBehindDoors } from '../../domain/wardrobe/door-contents';
import { sectionWidths } from '../../domain/wardrobe/shape/wardrobe-shape';
import { doorFrontKey, slidingLeafKey, type createFrontMotionState } from '../viewport/front-motion-state';

export interface QualityPeekPorts {
  readonly studioCtx: StudioContext;
  readonly frontMotion: Pick<ReturnType<typeof createFrontMotionState>, 'itemKey' | 'peek' | 'endPeek'>;
  readonly view: HTMLElement;
  readonly lifetime: { listen(target: EventTarget, type: string, handler: (event: Event) => void, options?: boolean): void };
  /** Whether the view must stay still: the person asked for less motion, or has something in hand. */
  still(): boolean;
}

/** Shows how a level just taken shuts: one drawer of the pieces, or a door where doors hide the drawers or there are none,
 * opens a little and shuts by itself, once (front-motion-state.ts `peek`). A hand on the view ends it. */
export function createQualityPeek({ studioCtx, frontMotion, view, lifetime, still }: QualityPeekPorts) {
  requireStudioCtx(studioCtx, 'createQualityPeek');
  lifetime.listen(view, 'pointerdown', () => frontMotion.endPeek(), true);

  /** The fronts of a piece that would show it: its drawers on show, and its doors. */
  function frontsOf({ id, state }: EditorCabinet) {
    const behind = frontsBehindDoors(studioCtx, state, sectionWidths(studioCtx, state));
    return {
      drawers: state.secs.flatMap((items, bay) => items.flatMap((item, i) => isDrawerBoxFitting(item.k) && !behind.has(`${bay}.${i}`) ? [frontMotion.itemKey(id, item)] : []).reverse()),
      doors: piecefronts(studioCtx, state).fronts.flatMap(({ leaf, sliding }) => leaf ?? sliding ? [doorFrontKey(id, leaf ?? slidingLeafKey(sliding!.index))] : []),
    };
  }
  /** Of these pieces, when they are drawn next. */
  function show(pieces: readonly EditorCabinet[]): void {
    frontMotion.peek(() => {
      const fronts = still() ? [] : pieces.map(frontsOf);
      return [...fronts.flatMap(one => one.drawers), ...fronts.flatMap(one => one.doors)];
    });
  }
  return { show };
}
