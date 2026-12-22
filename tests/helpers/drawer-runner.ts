import type { EditorState } from '../../src/application/projects/editor-scene';
import type { StudioContext } from '../../src/domain/catalog/studio-context';
import { RUNNER_ENTRY } from '../../src/domain/hardware/drawer-hardware';
import { withHardwareVariant } from '../../src/domain/hardware/piece-variants';
import { boxesForRunner } from '../../src/domain/make/runner-boxes';

/** Puts a piece's drawers on runner `id`, in the boxes a new piece that starts on it gets: what a saved piece on it holds. */
export function putOnRunner(studioCtx: StudioContext, state: EditorState, id: string): EditorState {
  return Object.assign(state, boxesForRunner(studioCtx, withHardwareVariant(studioCtx, state, RUNNER_ENTRY.key, id)));
}
