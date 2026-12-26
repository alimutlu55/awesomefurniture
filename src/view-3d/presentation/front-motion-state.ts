import type { EditorItem } from '../../design/domain/wardrobe/editor-design';

const SHUT_TRAVEL = 0.0001, OPEN_TRAVEL = 0.999;
type Target = 0 | 1;
interface FrontGeometry {
    readonly geometry: string;
    readonly shutTravel?: number | undefined;
}
interface FrontState extends FrontGeometry {
    travel: number;
    /** Where it was last sent. Something in its way can keep it from getting there (solveFrontTravel). */
    sent: Target;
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
    /** The piece whose doors are kept open through its edits, and for how long (openDoors). */
    let kept: { readonly cabinet: number; readonly still: () => boolean } | null = null;
    /** The doors openDoors opened, which close again when their piece is left (leaveDoors): not those opened by hand. */
    const lent = new Set<string>();
    const notify = () => listeners.forEach(listener => listener());
    const travel = (key: string) => fronts.get(key)?.travel ?? 0;
    const isShut = (front: FrontState | undefined, position = front?.travel ?? 0) =>
        position <= (front?.shutTravel ?? SHUT_TRAVEL);

    /** `under`: motions still running that this one goes along with, rather than stopping them. */
    function start(keys: readonly string[], target?: Target, under: typeof request = null) {
        const commands = new Map<string, Target>(under);
        for (const key of keys) {
            const front = fronts.get(key);
            if (!front) continue;
            const to = target ?? (isShut(front) ? 1 : 0);
            front.sent = to;
            commands.set(key, to);
        }
        if (!commands.size) return false;
        if (request?.size !== commands.size || [...commands].some(([key, value]) => request?.get(key) !== value)) {
            request = commands;
        }
        return true;
    }

    /** Moved by hand: how these fronts stand is the person's choice from now on. */
    function byHand(keys: readonly string[], target?: Target) {
        kept = null;
        keys.forEach(key => lent.delete(key));
        return start(keys, target);
    }

    const frontsOf = (cabinet: number) => [...fronts.keys()].filter(key => key.startsWith(`${cabinet}:`));
    const doorsOf = (cabinet: number) => [...fronts.keys()].filter(key => key.startsWith(doorFrontKey(cabinet, '')));

    /** A fitting's front, or one leaf (`part`) of a fitting's pair of doors. */
    function itemKey(cabinet: number, item: EditorItem, part = 0) {
        let key = item.id ? `${cabinet}:item:${item.id}` : itemKeys.get(item);
        if (key === undefined) { itemKeys.set(item, nextItemKey); key = nextItemKey++; }
        const base = typeof key === 'string' ? key : `${cabinet}:legacy-item:${key}`;
        return part ? `${base}#${part}` : base;
    }

    /**
     * What there is to do with several fronts together, undefined when none of them moves: 'Close' once one of them stands open
     * and no shut one is left to try, else 'Open'. A front that was sent open and is held shut by what stands before it is not
     * left to try: waiting for it, the others could never be closed.
     */
    function together(keys: readonly string[]): 'Open' | 'Close' | undefined {
        const all = keys.flatMap(key => fronts.get(key) ?? []);
        if (!all.length) return undefined;
        return all.some(front => !isShut(front)) && all.every(front => !isShut(front) || front.sent === 1) ? 'Close' : 'Open';
    }
    /** Does with these fronts what `together` says. */
    const toggle = (keys: readonly string[]) => byHand(keys, together(keys) === 'Close' ? 0 : 1);

    return {
        itemKey,
        /** Every moving front of a fitting that the editor can open now: its drawer, or each leaf of its doors. */
        itemFronts(cabinet: number, item: EditorItem) {
            const base = itemKey(cabinet, item);
            return [...fronts.keys()].filter(key => key === base || key.startsWith(base + '#'));
        },
        bind(keys: ReadonlyMap<string, FrontGeometry>) {
            let changed = false;
            if (kept && !kept.still()) kept = null;
            const open = new Set(kept ? doorsOf(kept.cabinet) : []);
            for (const key of fronts.keys()) {
                if (!keys.has(key)) { fronts.delete(key); changed = true; }
            }
            for (const [key, front] of keys) {
                if (fronts.get(key)?.geometry === front.geometry) continue;
                fronts.set(key, { ...front, travel: open.has(key) ? travel(key) : 0, sent: 0 });
                changed = true;
            }
            if (changed) {
                request = null;
                // An edit hangs the doors anew (their hinges move): the ones kept open stay open, a new one opens too.
                if (kept) {
                    const doors = doorsOf(kept.cabinet);
                    for (const key of doors) if (!open.has(key)) lent.add(key);
                    start(doors, 1);
                }
                notify();
            }
        },
        start: (keys: readonly string[], target?: Target) => byHand(keys, target),
        closeCabinet: (cabinet: number) => byHand(frontsOf(cabinet), 0),
        /** Opens every front hung over a piece's inside (doors, flaps, sliding leaves), so what is behind them is in view,
         * and keeps them open through its edits while `still` says so, or until a front is opened or closed by hand. Its
         * drawers and pull-outs stay as they are. False when it has none. */
        openDoors(cabinet: number, still: () => boolean) {
            kept = { cabinet, still };
            const doors = doorsOf(cabinet);
            for (const key of doors) if (isShut(fronts.get(key)) || request?.get(key) === 0) lent.add(key);
            return start(doors, 1, request);
        },
        /** Closes the doors openDoors opened on every piece but the chosen one (null: none is chosen). */
        leaveDoors(chosen: number | null) {
            const left = [...lent].filter(key => chosen === null || !key.startsWith(doorFrontKey(chosen, '')));
            if (!left.length) return;
            if (kept && kept.cabinet !== chosen) kept = null;
            left.forEach(key => lent.delete(key));
            start(left, 0, request);
        },
        /** Opens or closes these fronts together, as `labelOf` says. False when none of them moves. */
        toggle,
        /** The same for every moving front of these pieces. */
        toggleCabinets: (cabinets: readonly number[]) => toggle(cabinets.flatMap(frontsOf)),
        /** Whether a door, a flap or a drop-down front of a piece is not fully open, so what is behind it may be out of
         * reach: the one rule the gestures that refuse behind shut fronts read. A drawer is no front over anything. */
        hasShutFronts(cabinet: number) {
            return [...fronts].some(([key, front]) => key.startsWith(`${cabinet}:`) && front.shutTravel !== undefined && front.travel < OPEN_TRAVEL);
        },
        /** What `toggle` does with these fronts now: 'Open' or 'Close'; undefined when none of them moves. */
        labelOf: together,
        /** The same for every moving front of these pieces. */
        cabinetsLabel: (cabinets: readonly number[]) => together(cabinets.flatMap(frontsOf)),
        reset() {
            for (const front of fronts.values()) { front.travel = 0; front.sent = 0; }
            request = kept = null;
            lent.clear();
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
