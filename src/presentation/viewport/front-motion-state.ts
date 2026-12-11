import type { EditorItem } from '../../domain/wardrobe/editor-design';

const SHUT_TRAVEL = 0.0001;
type Target = 0 | 1;
interface FrontGeometry {
    readonly geometry: string;
    readonly shutTravel?: number | undefined;
}
interface FrontState extends FrontGeometry {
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
    const isShut = (front: FrontState | undefined, position = front?.travel ?? 0) =>
        position <= (front?.shutTravel ?? SHUT_TRAVEL);

    function start(keys: readonly string[], target?: Target) {
        const commands = new Map<string, Target>();
        for (const key of keys) {
            const front = fronts.get(key);
            if (!front) continue;
            commands.set(key, target ?? (isShut(front) ? 1 : 0));
        }
        if (!commands.size) return false;
        if (request?.size !== commands.size || [...commands].some(([key, value]) => request?.get(key) !== value)) {
            request = commands;
        }
        return true;
    }

    /** A fitting's front, or one leaf (`part`) of a fitting's pair of doors. */
    function itemKey(cabinet: number, item: EditorItem, part = 0) {
        let key = item.id ? `${cabinet}:item:${item.id}` : itemKeys.get(item);
        if (key === undefined) { itemKeys.set(item, nextItemKey); key = nextItemKey++; }
        const base = typeof key === 'string' ? key : `${cabinet}:legacy-item:${key}`;
        return part ? `${base}#${part}` : base;
    }

    return {
        itemKey,
        /** Every moving front of a fitting that the editor can open now: its drawer, or each leaf of its doors. */
        itemFronts(cabinet: number, item: EditorItem) {
            const base = itemKey(cabinet, item);
            return [...fronts.keys()].filter(key => key === base || key.startsWith(base + '#'));
        },
        bind(keys: ReadonlyMap<string, FrontGeometry>) {
            let changed = false;
            for (const key of fronts.keys()) {
                if (!keys.has(key)) { fronts.delete(key); changed = true; }
            }
            for (const [key, front] of keys) {
                if (fronts.get(key)?.geometry === front.geometry) continue;
                fronts.set(key, { ...front, travel: 0 });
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
            const crossedShutPosition = isShut(front) !== isShut(front, value);
            front.travel = value;
            if (crossedShutPosition) notify();
        },
        finish(completed: ReadonlyMap<string, Target>) {
            if (request === completed) request = null;
        },
        label(key: string) {
            return isShut(fronts.get(key)) ? 'Open' : 'Close';
        },
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
    };
}

export type FrontMotionState = ReturnType<typeof createFrontMotionState>;
