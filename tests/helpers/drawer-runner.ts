import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import type { StudioContext } from '../../src/catalogue/domain/studio-context';
import { RUNNER_ENTRY } from '../../src/catalogue/domain/hardware/drawer-hardware';
import { withHardwareVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { boxesForRunner } from '../../src/furniture/domain/boards/runner-boxes';

/** Puts a piece's drawers on runner `id`, in the boxes a new piece that starts on it gets: what a saved piece on it holds. */
export function putOnRunner(studioCtx: StudioContext, state: EditorState, id: string): EditorState {
  return Object.assign(state, boxesForRunner(studioCtx, withHardwareVariant(studioCtx, state, RUNNER_ENTRY.key, id)));
}
