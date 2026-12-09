import type { EditorItem } from '../../domain/wardrobe/editor-design';

const SHUT = 0.0001;
type Target = 0 | 1;
interface FrontState {
    geometry: string;
    travel: number;
}

export const doorFrontKey = (cabinet: number, leaf: string) => `${cabinet}:door:${leaf}`;
export const slidingLeafKey = (leaf: number) => `sliding:${leaf}`;

/** Editor preview state. A request lives only until its animation finishes or is interrupted. */
export function createFrontMotionState() {
    const fronts = new Map<string, FrontState>();
    const itemKeys = new WeakMap<EditorItem, number>();
    const listeners = new Set<() => void>();
    let nextItemKey = 0, resetVersion = 0;
    let request: ReadonlyMap<string, Target> | null = null;
    const notify = () => listeners.forEach(listener => listener());
    const travel = (key: string) => fronts.get(key)?.travel ?? 0;
    const isShut = (value: number) => value <= SHUT;

    function start(keys: readonly string[], target?: Target) {
        const commands = new Map<string, Target>();
        for (const key of keys) {
            const front = fronts.get(key);
            if (!front) continue;
            commands.set(key, target ?? (isShut(front.travel) ? 1 : 0));
        }
        if (!commands.size) return false;
        if (request?.size !== commands.size || [...commands].some(([key, value]) => request?.get(key) !== value)) {
            request = commands;
        }
        return true;
    }

    return {
        itemKey(cabinet: number, item: EditorItem) {
            if (item.id) return `${cabinet}:item:${item.id}`;
            let key = itemKeys.get(item);
            if (key === undefined) { key = nextItemKey++; itemKeys.set(item, key); }
            return `${cabinet}:legacy-item:${key}`;
        },
        bind(keys: ReadonlyMap<string, string>) {
            let changed = false;
            for (const key of fronts.keys()) {
                if (!keys.has(key)) { fronts.delete(key); changed = true; }
            }
            for (const [key, geometry] of keys) {
                if (fronts.get(key)?.geometry === geometry) continue;
                fronts.set(key, { geometry, travel: 0 });
                changed = true;
            }
            if (changed) {
                request = null;
                notify();
            }
        },
        start,
        closeCabinet(cabinet: number) {
            return start([...fronts.keys()].filter(key => key.startsWith(`${cabinet}:`)), 0);
        },
        reset() {
            for (const front of fronts.values()) front.travel = 0;
            request = null;
            resetVersion++;
            notify();
        },
        resetVersion: () => resetVersion,
        request: () => request,
        travel,
        update(key: string, value: number) {
            const front = fronts.get(key)!;
            const crossedShutPosition = isShut(front.travel) !== isShut(value);
            front.travel = value;
            if (crossedShutPosition) notify();
        },
        finish(completed: ReadonlyMap<string, Target>) {
            if (request === completed) request = null;
        },
        label(key: string) {
            return isShut(travel(key)) ? 'Open' : 'Close';
        },
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
    };
}

export type FrontMotionState = ReturnType<typeof createFrontMotionState>;
