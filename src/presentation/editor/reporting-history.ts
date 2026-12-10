import { createSceneHistory } from '../../application/history/scene-history.js';
import { sceneDesignKey } from '../../application/projects/editor-mapper';
import type { createEditorModel } from '../../application/projects/editor-model.js';
import type { EditorScene } from '../../application/projects/editor-scene';

type Model = Pick<ReturnType<typeof createEditorModel>, 'snapshot' | 'restore' | 'scene'>;

/**
 * The editor's undo history, reporting the first real design edit once (`onDesignEdit`). Commands checkpoint before a
 * mutation and gestures checkpoint on release. Compare after the synchronous edit so a no-op, rejected edit or selection
 * change cannot count.
 */
export function createReportingHistory(model: Model, onDesignEdit?: (pieceCount: number) => void) {
    const sceneHistory = createSceneHistory(model.snapshot, model.restore);
    let reportedEdit = false;
    const history = Object.create(sceneHistory) as typeof sceneHistory;
    history.checkpoint = (before = model.snapshot()) => {
        sceneHistory.checkpoint(before);
        if (!onDesignEdit || reportedEdit) return;
        queueMicrotask(() => {
            if (reportedEdit || !sceneHistory.undoCount) return;
            model.snapshot();
            if (sceneDesignKey(JSON.parse(before) as EditorScene) === sceneDesignKey(model.scene)) return;
            reportedEdit = true;
            onDesignEdit(model.scene.wardrobes.length);
        });
    };
    return { sceneHistory, history, reportedEdit: () => reportedEdit };
}
