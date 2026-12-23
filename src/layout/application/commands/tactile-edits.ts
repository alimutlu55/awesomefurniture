import type { DesignHistory } from '../../../editing/application/history/design-edits';
import type { OpenEdit } from '../../../editing/application/history/open-edit';
import type { EditorModel } from '../../../editing/application/projects/editor-model';
import { createSceneCommands } from './scene-commands';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { createAccordionShelves } from '../../../furniture/application/commands/accordion-shelves';
import { resolveShape } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { editProfilePoint } from '../../../furniture/domain/wardrobe/shape/shape-handle-edit';
import { AUTO_ALIGN_CM } from '../../../basics/domain/geometry/alignment';
import { createAlignTargets } from './align-commands';
import { cabinetResizeTravel } from './millimetre-alignment';

export type ScrubDimension = 'w' | 'd' | 'h' | 'h-left' | 'h-right';
interface Ports {
    model: Pick<EditorModel, 'activeCabinet' | 'snapshot' | 'restore' | 'scene'>;
    history: Pick<DesignHistory, 'begin'>;
    /** The business's catalog, which the resizes keep to (B78). */
    studioCtx: StudioContext;
}
/** A reversible preview transaction. Every preview starts from the same design,
 * so returning a finger to its origin also restores any fitted contents. */
export function createTactileEdits({ model, history, studioCtx }: Ports) {
    const { sizeTargets } = createAlignTargets({ studioCtx });
    const { changeAccordionShelf } = createAccordionShelves({ studioCtx });
    const commands = createSceneCommands(() => model.scene, { studioCtx });
    /** The edit of a size begins with the first try: a badge that is only tapped changes nothing, and is still there for the click that opens it. */
    type Gesture = { edit: OpenEdit | null; id: number; dimension: ScrubDimension; start: number }
        | { edit: OpenEdit; id: number; section: number; x: number; y: number; applied: number };
    let gesture: Gesture | null = null;
    const value = (key: ScrubDimension) => {
        const state = model.activeCabinet().state;
        if (key === 'h-left' || key === 'h-right') {
            const top = resolveShape(studioCtx, state).top; return top[key === 'h-left' ? 0 : top.length - 1]!.y;
        }
        return state[key];
    };
    function finish(cancel = false) {
        const g = gesture; gesture = null;
        if (!g?.edit) return false;
        if (cancel || ('section' in g && g.applied === 0)) { g.edit.cancel(); return false; }
        return g.edit.keep();
    }
    /** `tolerance`: how near (cm) a size must come to one that lines up with a neighbour or wall to catch it, from
     * the slider's own scale; without it, typed values catch only within a millimetre or two. */
    function previewDimension(delta: number, tolerance?: number) {
        const g = gesture;
        if (!g || !('dimension' in g) || !Number.isFinite(delta)) return null;
        const edit = g.edit ??= history.begin();
        const apply = (amount: number) => {
            edit.restart();
            if (Math.abs(amount) < .01) return true;
            if (g.dimension === 'h-left' || g.dimension === 'h-right') {
                const shape = resolveShape(studioCtx, model.activeCabinet().state), index = g.dimension === 'h-left' ? 0 : shape.top.length - 1;
                const next = editProfilePoint(shape, 'front', index, { y: Math.round((g.start + amount) * 10) / 10 });
                return commands.setShape({ ...commands.growFrontShape(next, shape), template: 'custom' }, false);
            }
            return commands.setCabinetSize(g.dimension, g.start + amount, false);
        };
        if (!apply(delta)) {
            // Search whole millimetres, so a large pointer jump cannot leave a
            // visible remainder at a wall after a fixed number of iterations.
            const sign = Math.sign(delta);
            let lo = 0, hi = Math.min(Number.MAX_SAFE_INTEGER, Math.ceil(Math.abs(delta) * 10));
            while (hi - lo > 1) {
                const mid = Math.floor(lo + (hi - lo) / 2);
                if (apply(sign * mid / 10)) lo = mid; else hi = mid;
            }
            apply(sign * lo / 10);
        }
        if (g.dimension === 'w' || g.dimension === 'h' || g.dimension === 'd') {
            const raw = model.snapshot(), before = structuredClone(model.activeCabinet()), key = g.dimension;
            const limit = tolerance ?? (key === 'h' ? AUTO_ALIGN_CM : AUTO_ALIGN_CM * 2);
            const targets = sizeTargets(model.scene, before, key).filter(t => Math.abs(t.v - before.state[key]) <= limit + 1e-6)
                .sort((a, b) => Math.abs(a.v - before.state[key]) - Math.abs(b.v - before.state[key]));
            for (const target of targets) {
                if (Math.abs(target.v - before.state[key]) < 1e-6) continue;
                if (apply(target.v - g.start) && Math.abs(value(key) - target.v) < .001
                    && cabinetResizeTravel(before, model.activeCabinet()) <= (tolerance ?? AUTO_ALIGN_CM) + 1e-6) return value(key);
                model.restore(raw);
            }
        }
        return value(g.dimension);
    }
    return {
        value, finish, previewDimension, active: () => gesture !== null,
        /** Tells everyone how the edit stands now. */
        show: () => { gesture?.edit?.show(); },
        /** `edit`: the open edit this is part of, where another holds it (a slider). */
        beginDimension(dimension: ScrubDimension, edit?: OpenEdit) {
            finish(true);
            gesture = { edit: edit ?? null, id: model.activeCabinet().id, dimension, start: value(dimension) };
        },
        beginShelves(section: number, x: number, y: number, cabinetId = model.activeCabinet().id) {
            finish(true);
            if (!model.scene.wardrobes.some(c => c.id === cabinetId)) return;
            const edit = history.begin();
            model.scene.activeWardrobe = cabinetId;
            gesture = { edit, id: cabinetId, section, x, y, applied: 0 };
        },
        previewShelves(count: number) {
            const g = gesture;
            if (!g || !('section' in g) || !Number.isFinite(count)) return 0;
            g.edit.restart();
            model.scene.activeWardrobe = g.id;
            let applied = 0;
            for (let n = 0; n < Math.min(8, Math.abs(Math.trunc(count))); n++) {
                if (!changeAccordionShelf(model.activeCabinet(), g.section, g.x, g.y, Math.sign(count))) break;
                applied += Math.sign(count);
            }
            g.applied = applied; return applied;
        },
    };
}
