import { createSceneMeasurements, type SceneMeasurement } from './scene-measurements';
import type { DesignHistory } from '../../../editing/application/history/design-edits';
import type { OpenEdit } from '../../../editing/application/history/open-edit';
import type { EditorModel } from '../../../editing/application/projects/editor-model';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** One transaction for every non-cabinet badge, independent of presentation. */
export function createMeasurementPreview({ model, history, studioCtx }: {
    model: Pick<EditorModel, 'scene'>; history: Pick<DesignHistory, 'begin'>;
    /** The studio's catalog: the commands the measurements run keep to it (B68). */
    studioCtx: StudioContext;
}) {
    const measurements = createSceneMeasurements(studioCtx, () => model.scene);
    /** `edit` begins with the first try: a badge that is only tapped changes nothing, and is still there for the click that opens it. */
    let session: { ref: SceneMeasurement; edit: OpenEdit | null; start: number } | null = null;
    return {
        active: () => session !== null, read: measurements.read,
        begin(ref: SceneMeasurement) {
            const start = measurements.read(ref);
            if (start === null) return;
            session = { ref, edit: null, start };
        },
        preview(delta: number) {
            const s = session;
            if (!s || !Number.isFinite(delta)) return null;
            const edit = s.edit ??= history.begin();
            const apply = (fraction: number) => {
                edit.restart();
                return fraction === 0 || Math.abs(delta) < .001 || measurements.apply(s.ref, Math.round((s.start + delta * fraction) * 10) / 10);
            };
            if (!apply(1)) {
                let lo = 0, hi = 1;
                for (let n = 0; n < 9; n++) { const mid = (lo + hi) / 2; if (apply(mid)) lo = mid; else hi = mid; }
                apply(lo);
            }
            return measurements.read(s.ref);
        },
        /** Tells everyone how the edit stands now. */
        show: () => { session?.edit?.show(); },
        finish(cancel: boolean) {
            const s = session; session = null;
            if (!s?.edit) return false;
            if (cancel) { s.edit.cancel(); return false; }
            if (s.ref.kind === 'studio') measurements.settle();
            return s.edit.keep();
        },
    };
}
