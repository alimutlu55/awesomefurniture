import type { EditorModel } from '../projects/editor-model';

/**
 * An edit for as long as a hand is on it: a drag, a slider, a size being typed. The design changes with every move, and once
 * it is let go of it is one step to undo, or nothing at all. It ends once; to end it again does nothing.
 */
export interface OpenEdit {
  /** The design is again as it was when the edit began, for the next try to start from. Nobody is told. */
  restart(): void;
  /** Tells everyone how it stands now. */
  show(): void;
  /** Lets go: one step to undo if the design is another one now, which is the answer. Everyone is told. */
  keep(): boolean;
  /** Gives up: the design is as it was when the edit began. Everyone is told. */
  cancel(): void;
  /** Ends it with no step to undo, the design left as it is now: whoever held it has put back what it moved, and another edit
   * made in the meantime stays. Everyone is told. */
  drop(): void;
}

interface OpenEditPorts {
  readonly model: Pick<EditorModel, 'snapshot' | 'restore'>;
  /** Whether the design is another one than `before`: to choose something in it does not make it one. */
  changedFrom(before: string): boolean;
  checkpoint(before: string): void;
  tell(): void;
}

export function openEdit({ model, changedFrom, checkpoint, tell }: OpenEditPorts): OpenEdit {
  const before = model.snapshot();
  let open = true;
  return {
    restart() { if (open) model.restore(before); },
    show() { if (open) tell(); },
    keep() {
      if (!open) return false;
      open = false;
      const changed = changedFrom(before);
      if (changed) checkpoint(before);
      tell();
      return changed;
    },
    cancel() {
      if (!open) return;
      open = false;
      model.restore(before);
      tell();
    },
    drop() {
      if (!open) return;
      open = false;
      tell();
    },
  };
}
