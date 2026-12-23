import type { SceneMeasurement } from '../../layout/application/commands/scene-measurements';
import { decorateMeasurementBadge } from '../../kit/presentation/components/measurement-badge';

/** A measurement on the model: drag it, tap it to type, or use the arrow keys (bound in `tactile-canvas.ts`).
 * A fitting's or board's depth is the cabinet's, so it only reads: changing it there would resize the whole piece. */
export function sceneMeasurementBadge(el: HTMLElement, ref: SceneMeasurement, label: string, value: number,
    orientation: 'horizontal' | 'vertical', min = 0, max = 2000) {
    const encoded = encodeURIComponent(JSON.stringify(ref));
    el.dataset.sceneMeasurement = encoded;
    const readOnly = 'axis' in ref && ref.axis === 'd';
    decorateMeasurementBadge(el, { id: 'scene:' + encoded, label, value, orientation, min, max, readOnly });
    el.onclick = null; el.onpointerdown = null; el.onkeydown = null;
}
