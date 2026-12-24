import type { EditorModel } from '../projects/editor-model';
import type { EditorScene } from '../projects/editor-scene';
import { createChanges, type Changes } from '../changes';
import { openEdit, type OpenEdit } from './open-edit';
import { createSceneHistory } from './scene-history';

type Model = Pick<EditorModel, 'snapshot' | 'restore' | 'scene'>;

/** What an edit that is kept took along: whether that changed the design again, and what a person is told of it. */
export interface EditFollowed { readonly changed: boolean; readonly said: readonly string[] }
const AS_IT_IS: EditFollowed = { changed: false, said: [] };

/** What every edit is held to once it is done, handed in by those who know the rules of a room and its furniture. */
export interface EditRules<Refusal> {
  /** Whether the two are one design to a person: to choose something is no edit, nor is a gesture that came to nothing. */
  sameDesign(before: EditorScene, after: EditorScene): boolean;
  /** Lets the rest of the design follow the edit, in `after` itself; or why the edit cannot be kept. */
  follow(before: EditorScene, after: EditorScene): EditFollowed | { readonly refused: Refusal };
}

/** The steps to undo and redo, and the way to put in what was worked out on a copy of the design. */
export type DesignHistory = ReturnType<typeof createSceneHistory> & {
  /** The design is `scene` from now on: one undo step, and whoever listens is told at once. */
  replaceWith(scene: EditorScene): void;
  /** Begins an edit that takes a while: a drag, a slider, a size being typed. */
  begin(): OpenEdit;
  /** How many edits were begun here. It only grows; `undoCount` stops at the most steps that are kept. */
  readonly edits: number;
};

/** Who hears how an edit went. */
export interface EditOutcome<Refusal> {
  /** It was not kept: the design is as it was before. */
  refused?(why: Refusal): void;
  /** It took something along: what there is to say of that. */
  followed?(said: readonly string[]): void;
  /** The first real edit of this design, with the pieces it now has. */
  first?(pieces: number): void;
}

/**
 * The one way in for every edit. A command takes a checkpoint before it changes the design, a gesture begins an `OpenEdit` and
 * keeps it when it lets go; from there on nobody has to think of anything else:
 *   - once what is running is done, the rules are applied: an edit that cannot be kept is put back and `refused` says why,
 *     and what the edit left no place for follows it in the same undo step (`followed`);
 *   - whoever listens to `changes` is told: at once by a command that runs through `telling`, and for any other edit once
 *     what is running is done;
 *   - the first real edit is reported once (`first`); a rejected edit, or one that changes nothing, is not one.
 * A whole design put in is held to no rule: `opened()` keeps it whatever it holds.
 */
export function createDesignEdits<Refusal>(model: Model, { sameDesign, follow }: EditRules<Refusal>, { refused, followed, first }: EditOutcome<Refusal> = {}) {
  const steps = createSceneHistory(model.snapshot, model.restore);
  let edited = false, checkpoints = 0;
  /** The edit being made: the design before it, the undo steps it took, and the design as it was when who listens was told. */
  let edit: { readonly before: string; steps: number; opened: boolean; told: string | null } | null = null;
  const history = Object.create(steps) as DesignHistory;
  history.checkpoint = (before = model.snapshot()) => {
    steps.checkpoint(before);
    checkpoints++;
    if (edit) { edit.steps++; edit.told = null; return; }
    edit = { before, steps: 1, opened: false, told: null };
    queueMicrotask(settle);
  };
  history.discardCheckpoint = () => {
    steps.discardCheckpoint();
    if (edit) edit.steps--;
  };
  history.replaceWith = scene => {
    history.checkpoint();
    model.restore(JSON.stringify(scene));
    changes.tell();
  };
  Object.defineProperty(history, 'edits', { get: () => checkpoints });
  history.begin = () => openEdit({ model, checkpoint: history.checkpoint, tell: () => { changes.tell(); },
    changedFrom: before => before !== model.snapshot() && !sameDesign(JSON.parse(before) as EditorScene, model.scene) });
  const changes: Changes = createChanges(tellAll => {
    const taken = checkpoints;
    tellAll();
    if (edit && taken === checkpoints) edit.told = model.snapshot();
  });

  function settle() {
    const { before: snapshot, steps: taken, opened, told } = edit!, known = told === model.snapshot();
    edit = null;
    if (taken < 1) return;
    const before = JSON.parse(snapshot) as EditorScene;
    if (sameDesign(before, model.scene)) { if (!known) changes.tell(); return; }
    const result = opened ? AS_IT_IS : follow(before, model.scene);
    if ('refused' in result) {
      for (let step = 0; step < taken; step++) steps.discardCheckpoint();
      model.restore(snapshot);
      changes.tell();
      refused?.(result.refused);
      return;
    }
    if (!known || result.changed) changes.tell();
    if (result.changed) followed?.(result.said);
    if (edited) return;
    edited = true;
    first?.(model.scene.wardrobes.length);
  }

  /** Commands that tell who listens as soon as one of them has made an edit, so that what is shown is true when it returns.
   * One that breaks off has nothing to return: what it had done is told as any other edit is. */
  function telling<T extends object>(commands: T): T {
    const heard = { ...commands } as Record<string, unknown>;
    for (const [name, command] of Object.entries(heard)) {
      if (typeof command !== 'function') continue;
      heard[name] = (...given: unknown[]): unknown => changes.together(() => {
        const taken = checkpoints, answer: unknown = (command as (...given: unknown[]) => unknown).apply(heard, given);
        if (taken !== checkpoints && edit && edit.steps > 0) changes.tell();
        return answer;
      });
    }
    return heard as T;
  }

  return {
    history, changes, telling,
    /** Whether anything was edited here yet. */
    edited: () => edited,
    opened: () => { if (edit) edit.opened = true; },
    /** Puts the design as it now is among the steps to undo, and holds what follows to no rule: another design comes in. */
    keepForUndo: () => { steps.checkpoint(); },
  };
}
