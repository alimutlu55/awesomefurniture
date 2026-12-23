import { createAlignTargets } from './align-commands';
import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import { sceneKey } from '../../../editing/application/projects/scene-key';
import { createSceneCommands } from './scene-commands';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { setCabinetWidths } from '../../../furniture/domain/kitchen/kitchen-fit';
import { sectionWidths } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

type Axis = 'w' | 'h' | 'd';
type Ranges = Record<Axis, [number, number]>;
/** Query reachable millimetre dimensions through the same placement, ceiling,
 * skeleton and fitting rules as a resize, under the business's catalog. Probes never touch the live model. */
export function createCabinetSizeRange(studioCtx: StudioContext, getScene: () => EditorScene) {
    const { sizeTargets } = createAlignTargets({ studioCtx });
    let key = '', cached: Ranges | null = null;
    return () => {
        const scene = getScene(), cabinet = scene.wardrobes.find(c => c.id === scene.activeWardrobe);
        if (!cabinet) return null;
        // What is chosen in a piece does not alter what it can become.
        const nextKey = sceneKey(scene);
        if (cached && nextKey === key) return cached;
        const original = structuredClone(scene);
        let probe = original;
        const commands = createSceneCommands(() => probe, { studioCtx }), catalogue = furnitureModule(cabinet.state).sizes(studioCtx, cabinet.state);
        const setWidths = (setCabinetWidths(studioCtx, cabinet.state, sectionWidths(studioCtx, cabinet.state)) ?? []).map(s => s.usual);
        const result = {} as Ranges;
        for (const axis of ['w', 'h', 'd'] as const) {
            const start = cabinet.state[axis];
            const accepts = (value: number) => {
                if (Math.abs(value - start) < .001) return true;
                probe = structuredClone(original);
                if (!commands.setCabinetSize(axis, value, false)) return false;
                const applied = probe.wardrobes.find(c => c.id === cabinet.id)!.state[axis];
                return Math.abs(applied - value) < .001;
            };
            const endpoint = (target: number) => {
                if (accepts(target)) return target;
                const direction = Math.sign(target - start);
                // Contact can remove automatic finish panels between units, so a reachable exact contact
                // may sit beyond an interval that those panels obstruct. Probe the shared alignment targets.
                // A set made in fixed widths (waste bins) leaves widths between them it cannot have: those are stops too.
                const stops = [...sizeTargets(original, cabinet, axis).map(t => t.v), ...(axis === 'w' ? setWidths : [])]
                    .filter(v => (v - start) * direction > 0 && (target - v) * direction >= 0)
                    .sort((a, b) => direction * (b - a));
                const contact = stops.find(accepts) ?? start;
                let lo = Math.round(Math.abs(contact - start) * 10), hi = Math.ceil(Math.abs(target - start) * 10);
                while (hi - lo > 1) {
                    const mid = Math.floor((lo + hi) / 2), value = Math.round((start + direction * mid / 10) * 10) / 10;
                    if (accepts(value)) lo = mid; else hi = mid;
                }
                return Math.round((start + direction * lo / 10) * 10) / 10;
            };
            result[axis] = [endpoint(Math.min(start, catalogue[axis][0]!)), endpoint(Math.max(start, catalogue[axis][1]!))];
        }
        key = nextKey; cached = result;
        return result;
    };
}
