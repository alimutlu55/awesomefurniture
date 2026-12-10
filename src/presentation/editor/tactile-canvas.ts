import { createTactileEdits, type ScrubDimension } from '../../application/commands/tactile-edits';
import { createMeasurementPreview } from '../../application/commands/measurement-preview';
import type { SceneMeasurement } from '../../application/commands/scene-measurements';
import { bindMeasurementBadges, type MeasurementBadgeBinding } from '../components/measurement-badge';
import { bindAccordionGestures } from './accordion-gestures';
import { bindPartFraming } from './part-framing';
import { createTactileFeedback } from './tactile-feedback';
import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';
import type { CatalogPort } from '../../domain/catalog/catalog-port';

type TactilePorts = MountEditorBindingsPorts & { readonly catalog: CatalogPort };

export function bindTactileCanvas(ports: TactilePorts) {
    const edits = createTactileEdits({ model: ports.model, checkpoint: ports.history.checkpoint, catalog: ports.catalog });
    bindAccordionGestures({ ...ports, edits });
    bindMeasurementEditing(ports, edits);
    bindPartFraming(ports);
}

/** The measurements on the model are controls: drag one to change it, tap it to type the exact value, or use the
 * arrow keys on it. Cabinet sizes go through the same reversible preview as the Size sliders, everything else
 * (a fitting's size and gaps, a shelf's gaps, room parts) through the scene measurement adapter. Either way a
 * whole gesture or typed value is one undo step, and what the furniture cannot take is not taken. */
function bindMeasurementEditing(ports: TactilePorts, edits: ReturnType<typeof createTactileEdits>) {
    const { dom, model, history, inspector, interactionState, lifetime } = ports;
    const app = dom.$('#app'), preview = createMeasurementPreview({ model, checkpoint: history.checkpoint, catalog: ports.catalog });
    const limit = (el: HTMLElement, name: string) => {
        const value = el.getAttribute(name);
        return value === null || !Number.isFinite(Number(value)) ? undefined : Number(value);
    };
    function resolve(el: HTMLElement): MeasurementBadgeBinding | null {
        const id = el.dataset.measurementBadge;
        if (!id) return null;
        const min = limit(el, 'aria-valuemin'), max = limit(el, 'aria-valuemax');
        const base = { id, selector: '[data-measurement-badge=' + JSON.stringify(id) + ']', entry: true,
            orientation: el.getAttribute('aria-orientation') === 'vertical' ? 'vertical' as const : 'horizontal' as const,
            ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }),
            refresh: () => inspector.update(true) };
        if (el.dataset.sceneMeasurement) {
            let ref: SceneMeasurement;
            try { ref = JSON.parse(decodeURIComponent(el.dataset.sceneMeasurement)); } catch { return null; }
            return { ...base, read: () => preview.read(ref) ?? 0, begin: () => preview.begin(ref),
                preview: delta => preview.preview(delta), finish: cancel => preview.finish(cancel) };
        }
        const dimension = el.dataset.scrubDimension as ScrubDimension | undefined;
        if (!dimension) return null;
        return { ...base, read: () => edits.value(dimension), begin: () => edits.beginDimension(dimension),
            preview: delta => edits.previewDimension(delta), finish: cancel => edits.finish(cancel) };
    }
    // Touches on the editor: a finger that lands while another is down joins that one's gesture (a pinch, a shelf
    // spread), so a measurement under it is left alone. A new first touch means none is down.
    const touches = new Set<number>();
    let pressed = -1;
    lifetime.listen(app, 'pointerdown', (raw: Event) => {
        const e = raw as PointerEvent;
        pressed = e.pointerId;
        if (e.pointerType !== 'touch') return;
        if (e.isPrimary) touches.clear();
        touches.add(e.pointerId);
    }, true);
    const lifted = (raw: Event) => { touches.delete((raw as PointerEvent).pointerId); };
    lifetime.listen(app, 'pointerup', lifted, true);
    lifetime.listen(app, 'pointercancel', lifted, true);
    lifetime.listen(dom.window, 'blur', () => touches.clear());
    bindMeasurementBadges({ layer: dom.$('#labels'), boundary: dom.$('#view'), windowEvents: dom.window, lifetime, resolve,
        feedback: createTactileFeedback(dom),
        // While one is changed the chrome steps aside (tactile-controls.css) and the canvas keys leave it alone.
        active: id => { if (id) app.dataset.scrubbing = id; else delete app.dataset.scrubbing; },
        busy: () => [...touches].some(id => id !== pressed) || !!(interactionState.drag || interactionState.moveMode || interactionState.dividerGesture
            || interactionState.wardrobeGesture || interactionState.rotationGesture) });
}
