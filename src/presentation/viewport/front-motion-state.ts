import type { EditorItem } from '../../domain/wardrobe/editor-design';

const SHUT = 0.0001;
type Target = 0 | 1;
interface FrontState {
    geometry: string;
    travel: number;
    blocked: boolean;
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

    function start(keys: readonly string[], target?: Target) {
        const commands = new Map<string, Target>();
        for (const key of keys) {
            const front = fronts.get(key);
            if (!front) continue;
            const active = request?.get(key);
            commands.set(key, target ?? (active === undefined ? (front.travel <= SHUT ? 1 : 0) : active === 1 ? 0 : 1));
            front.blocked = false;
        }
        if (!commands.size) return false;
        request = commands;
        notify();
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
                fronts.set(key, { geometry, travel: 0, blocked: false });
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
            for (const front of fronts.values()) Object.assign(front, { travel: 0, blocked: false });
            request = null;
            resetVersion++;
            notify();
        },
        resetVersion: () => resetVersion,
        request: () => request,
        travel,
        update(key: string, value: number) {
            fronts.get(key)!.travel = value;
        },
        finish(completed: ReadonlyMap<string, Target>) {
            if (request !== completed) return;
            for (const [key, target] of completed) {
                const front = fronts.get(key)!;
                front.blocked = Math.abs(front.travel - target) > SHUT;
            }
            request = null;
            notify();
        },
        label(key: string) {
            const target = request?.get(key);
            if (target !== undefined) return target ? 'Opening…' : 'Closing…';
            const value = travel(key), action = value <= SHUT ? 'Open' : 'Close';
            if (fronts.get(key)?.blocked) return value > SHUT && value < 1 - SHUT
                ? `${action} (partly open, blocked)` : `${action} (blocked)`;
            return action;
        },
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
    };
}

export type FrontMotionState = ReturnType<typeof createFrontMotionState>;
