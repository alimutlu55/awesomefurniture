import { createSceneHistory } from '../../application/history/scene-history.js';
import { createEditorMapper } from '../../application/projects/editor-mapper';
import type { createEditorModel } from '../../application/projects/editor-model.js';
import type { EditorScene } from '../../application/projects/editor-scene';
import { cableHoleLost, createCableSettling } from '../../application/projects/cable-settling';
import { createInsertSettling, insertLost } from '../../application/projects/insert-settling';
import { createWorktopSettling, worktopSettled } from '../../application/projects/worktop-settling';
import { type Misfit, createMisfit } from '../../application/projects/misfit';
import { createStripsFollow, stripsGoneText } from '../../application/projects/strips-follow';
import { createSkirtingFollow, cutLostText } from '../../application/projects/skirting-follow';
import { WIDTHS_GONE, createWidthsFollow } from '../../application/projects/widths-follow';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

type Model = Pick<ReturnType<typeof createEditorModel>, 'snapshot' | 'restore' | 'scene'>;

/**
 * The editor's undo history, and the one place every edit passes: commands checkpoint before a mutation and gestures
 * checkpoint on release. Once the synchronous edit is done, what it made is compared with what was there:
 *   - an edit that leaves a piece whose fronts cannot open or shut, or whose parts stand in each other, is not kept: the
 *     design goes back to how it was and `refused` says why (application/projects/misfit.ts);
 *   - what the edit left no place for follows it, in the same undo step: the filler strips of every piece take the width of
 *     their gaps as they are after it (projects/strips-follow.ts) and are cut wider where the wall behind was measured at
 *     three heights, whose widths go once it has another length (projects/widths-follow.ts), a piece cut round the skirting is cut to the one
 *     behind it (projects/skirting-follow.ts), a cable hole is taken out (projects/cable-settling.ts), a drawer's insert
 *     too (projects/insert-settling.ts), a sink or hob goes along with the cabinet under it, to the nearest place on a worktop, or out with the worktop
 *     (projects/worktop-settling.ts). `settled` hears that it changed, with what is said of it;
 *   - `edited` hears of an edit that is kept, with the design before it;
 *   - the first real design edit is reported once (`onDesignEdit`); a no-op, a rejected edit or a selection change is not one.
 * A whole design being opened is not an edit: `opened()` keeps it whatever it holds.
 */
export function createReportingHistory(studioCtx: StudioContext, model: Model, onDesignEdit?: (pieceCount: number) => void, refused: (misfit: Misfit) => void = () => {},
    settled: (said: readonly string[]) => void = () => {}, edited: (before: EditorScene) => void = () => {}) {
    requireStudioCtx(studioCtx, 'createReportingHistory');
    const { followWalls } = createStripsFollow({ studioCtx }), { followWidths } = createWidthsFollow({ studioCtx }), { followSkirting } = createSkirtingFollow({ studioCtx });
    const { settleInserts } = createInsertSettling({ studioCtx });
    const { newMisfit } = createMisfit({ studioCtx }), { settleCableHoles } = createCableSettling({ studioCtx }), { settleOnWorktops } = createWorktopSettling({ studioCtx });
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
        const followed = () => JSON.stringify(model.scene.wardrobes.map(({ state }) => [state.wallStrips, state.stripsWider, state.skirtingCut])), were = followed();
        const known = new Set(before.wardrobes.map(c => c.id)), gone = done.opened ? [] : followWalls(model.scene).filter(g => known.has(g.piece.id));
        const unmeasured = !done.opened && followWidths(model.scene), whole = done.opened ? [] : followSkirting(model.scene).filter(c => known.has(c.piece.id));
        const misfit = done.opened ? null : newMisfit(before, model.scene);
        if (misfit) {
            for (let k = 0; k < done.steps; k++) sceneHistory.discardCheckpoint();
            model.restore(done.before);
            refused(misfit);
            return;
        }
        const lost = done.opened ? [] : settleCableHoles(before, model.scene), moved = done.opened ? [] : settleOnWorktops(before, model.scene);
        const inserts = done.opened ? [] : settleInserts(before, model.scene);
        if (followed() !== were || unmeasured || lost.length || moved.length || inserts.length) {
            settled([...stripsGoneText(gone), ...(unmeasured ? [WIDTHS_GONE] : []), ...cutLostText(whole), ...lost.map(cableHoleLost), ...inserts.map(insertLost),
                ...moved.flatMap(one => worktopSettled(one) ?? [])]);
        }
        if (!done.opened) edited(before);
        if (!onDesignEdit || reportedEdit) return;
        reportedEdit = true;
        onDesignEdit(model.scene.wardrobes.length);
    }
    return { sceneHistory, history, reportedEdit: () => reportedEdit, opened: () => { if (edit) edit.opened = true; } };
}
