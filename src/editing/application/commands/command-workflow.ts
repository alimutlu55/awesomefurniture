import type { CommandEffects } from './command-effects';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
/** Shared history and refresh hooks; command families own validation and mutations. */
export function createCommandWorkflow(getDesign: () => EditorDesign, supplied: CommandEffects = {}) {
    // A fitting may also change the remaining space and move under a worktop.
    // Publish the final state once, preserving any request to focus the furniture.
    let pending: { keep: boolean | undefined } | null = null;
    let batching = false;
    const effects: Required<CommandEffects> = {
        getBudget: supplied.getBudget ?? (() => 900),
        report: supplied.report ?? (() => { }),
        announce: supplied.announce ?? (message => supplied.report?.(message)),
        refused: supplied.refused ?? (reason => supplied.report?.(reason)),
        changed(keep) {
            if (!batching) return supplied.changed?.(keep);
            if (!pending || !keep) pending = { keep };
        },
        checkpoint: supplied.checkpoint ?? (() => { }), discardCheckpoint: supplied.discardCheckpoint ?? (() => { }),
        closeInspector: supplied.closeInspector ?? (() => { }), takenOut: supplied.takenOut ?? (() => { }), milestone: supplied.milestone ?? (() => { }),
        workInside: supplied.workInside ?? (() => { }), requestUndo: supplied.requestUndo ?? (() => { }),
        resizeCabinet: supplied.resizeCabinet ?? (() => false),
    };
    return {
        effects,
        batchChanges(mutate: () => void) {
            if (batching) return mutate();
            batching = true;
            try { mutate(); }
            finally {
                batching = false;
                const change = pending;
                pending = null;
                if (change) supplied.changed?.(change.keep);
            }
        },
        run(mutate: () => void): void {
            effects.checkpoint();
            getDesign().proposal = null;
            mutate();
            effects.changed();
        }
    };
}
