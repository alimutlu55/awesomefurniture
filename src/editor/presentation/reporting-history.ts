import { createSceneHistory } from '../../editing/application/history/scene-history.js';
import { createEditorMapper } from '../../saving/application/editor-mapper';
import type { createEditorModel } from '../../editing/application/projects/editor-model.js';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import { createWorktopSettling, worktopSettled } from '../../layout/application/projects/worktop-settling';
import { type Misfit, createMisfit } from '../../build/application/projects/misfit';
import { createStripsFollow, stripsGoneText } from '../../layout/application/projects/strips-follow';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

type Model = Pick<ReturnType<typeof createEditorModel>, 'snapshot' | 'restore' | 'scene'>;

/**
 * The editor's undo history, and the one place every edit passes: commands checkpoint before a mutation and gestures
 * checkpoint on release. Once the synchronous edit is done, what it made is compared with what was there:
 *   - an edit that leaves a piece whose fronts cannot open or shut, or whose parts stand in each other, is not kept: the
 *     design goes back to how it was and `refused` says why (build/application/projects/misfit.ts);
 *   - what the edit left no place for follows it, in the same undo step: the filler strips of every piece take the width of
 *     their gaps as they are after it (projects/strips-follow.ts), a sink or hob goes along with the cabinet under it, to the nearest place on a worktop,
 *     or out with the worktop (projects/worktop-settling.ts). `settled` hears that it changed, with what is said of it;
 *   - `edited` hears of an edit that is kept, with the design before it;
 *   - the first real design edit is reported once (`onDesignEdit`); a no-op, a rejected edit or a selection change is not one.
 * A whole design being opened is not an edit: `opened()` keeps it whatever it holds.
 */
export function createReportingHistory(studioCtx: StudioContext, model: Model, onDesignEdit?: (pieceCount: number) => void, refused: (misfit: Misfit) => void = () => {},
    settled: (said: readonly string[]) => void = () => {}, edited: (before: EditorScene) => void = () => {}) {
    requireStudioCtx(studioCtx, 'createReportingHistory');
    const { newMisfit } = createMisfit({ studioCtx }), { followWalls } = createStripsFollow({ studioCtx }), { settleOnWorktops } = createWorktopSettling({ studioCtx });
    const { sceneDesignKey } = createEditorMapper({ studioCtx });
    const sceneHistory = createSceneHistory(model.snapshot, model.restore);
    let reportedEdit = false;
    /** The edit being made: the design before it, and the undo steps it took. */
    let edit: { before: string; steps: number; opened: boolean } | null = null;
    const history = Object.create(sceneHistory) as typeof sceneHistory;
    history.checkpoint = (before = model.snapshot()) => {
        sceneHistory.checkpoint(before);
        if (edit) { edit.steps++; return; }
        edit = { before, steps: 1, opened: false };
        queueMicrotask(settle);
    };
    history.discardCheckpoint = () => {
        sceneHistory.discardCheckpoint();
        if (edit) edit.steps--;
    };
    function settle() {
        const done = edit!;
        edit = null;
        if (done.steps < 1) return;
        model.snapshot();
        const before = JSON.parse(done.before) as EditorScene;
        if (sceneDesignKey(before) === sceneDesignKey(model.scene)) return;
        const strips = () => JSON.stringify(model.scene.wardrobes.map(c => c.state.wallStrips)), were = strips();
        const known = new Set(before.wardrobes.map(c => c.id)), gone = done.opened ? [] : followWalls(model.scene).filter(g => known.has(g.piece.id));
        const misfit = done.opened ? null : newMisfit(before, model.scene);
        if (misfit) {
            for (let k = 0; k < done.steps; k++) sceneHistory.discardCheckpoint();
            model.restore(done.before);
            refused(misfit);
            return;
        }
        const moved = done.opened ? [] : settleOnWorktops(before, model.scene);
        if (strips() !== were || moved.length) {
            settled([...stripsGoneText(gone), ...moved.flatMap(one => worktopSettled(one) ?? [])]);
        }
        if (!done.opened) edited(before);
        if (!onDesignEdit || reportedEdit) return;
        reportedEdit = true;
        onDesignEdit(model.scene.wardrobes.length);
    }
    return { sceneHistory, history, reportedEdit: () => reportedEdit, opened: () => { if (edit) edit.opened = true; } };
}
