import type { EditorItem } from '../../domain/wardrobe/editor-design';

const SHUT_TRAVEL = 0.0001, OPEN_TRAVEL = 0.999;
/** How far a front opens when it only shows itself (peek), as a share of its whole travel. */
const PEEK_TRAVEL = 0.35;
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
    let request: ReadonlyMap<string, number> | null = null;
    /** The front showing itself (peek), and the one to show once its piece is drawn anew. */
    let peeking: string | null = null, waiting: (() => readonly string[]) | null = null;
    /** The piece whose doors are kept open through its edits, and for how long (openDoors). */
    let kept: { readonly cabinet: number; readonly still: () => boolean } | null = null;
    /** The doors openDoors opened, which close again when their piece is left (leaveDoors): not those opened by hand. */
    const lent = new Set<string>();
    /** The fitting looked into (lookInto): the one at its place while it is chosen, by its front's key now, and whether its own
     * front and the doors before it are kept open; and what that opened. */
    let looked: { readonly cabinet: number; readonly chosen: () => EditorItem | undefined; base: string; own: boolean; doors: boolean } | null = null;
    const lookedOpen = new Set<string>();
    const notify = () => listeners.forEach(listener => listener());
    const travel = (key: string) => fronts.get(key)?.travel ?? 0;
    const isShut = (front: FrontState | undefined, position = front?.travel ?? 0) =>
        position <= (front?.shutTravel ?? SHUT_TRAVEL);

    /** `under`: motions still running that this one goes along with, rather than stopping them. */
    function start(keys: readonly string[], target?: Target, under: typeof request = null) {
        const commands = new Map<string, number>(under);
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

    /** Moved by hand: how these fronts stand is the person's choice from now on. */
    function byHand(keys: readonly string[], target?: Target) {
        kept = peeking = waiting = null;
        for (const key of keys) { lent.delete(key); lookedOpen.delete(key); }
        if (looked) {
            const { base, cabinet } = looked;
            if (keys.some(key => ofItem(key, base))) looked.own = false;
            if (keys.some(key => key.startsWith(doorFrontKey(cabinet, '')))) looked.doors = false;
        }
        return start(keys, target);
    }

    /** Opens the first of these fronts that can a little; `finish` shuts it again. Not while its piece has one open, or any moves. */
    function showFront(which: () => readonly string[]) {
        const shut = (piece: string) => [...fronts].every(([key, front]) => !key.startsWith(piece) || isShut(front));
        const key = request ? undefined : which().find(one => fronts.has(one) && shut(one.slice(0, one.indexOf(':') + 1)));
        if (key === undefined) return;
        peeking = key;
        request = new Map([[key, PEEK_TRAVEL]]);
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

    const ofItem = (key: string, base: string) => key === base || key.startsWith(base + '#');
    function itemFronts(cabinet: number, item: EditorItem) {
        const base = itemKey(cabinet, item);
        return [...fronts.keys()].filter(key => ofItem(key, base));
    }
    const lookedKeys = () => looked ? [...fronts.keys()].filter(key => (looked!.own && ofItem(key, looked!.base)) || (looked!.doors && key.startsWith(doorFrontKey(looked!.cabinet, '')))) : [];
    /** An edit may put a new object in the looked-into fitting's place: its fronts stand where the old one's stood. */
    function followLooked(keys: Iterable<string>) {
        const item = looked?.chosen();
        if (!looked || !item) { looked = null; return; }
        const was = looked.base, base = looked.base = itemKey(looked.cabinet, item);
        if (base !== was) for (const key of keys) if (ofItem(key, base)) {
            const before = was + key.slice(base.length), front = fronts.get(before);
            if (front && !fronts.has(key)) fronts.set(key, front);
            if (lookedOpen.delete(before)) lookedOpen.add(key);
        }
    }

    return {
        itemKey,
        /** Every moving front of a fitting that the editor can open now: its drawer, or each leaf of its doors. */
        itemFronts,
        bind(keys: ReadonlyMap<string, FrontGeometry>) {
            let changed = false;
            if (kept && !kept.still()) kept = null;
            followLooked(keys.keys());
            const open = new Set([...(kept ? doorsOf(kept.cabinet) : []), ...lookedKeys()]);
            for (const key of fronts.keys()) {
                if (!keys.has(key)) { fronts.delete(key); changed = true; }
            }
            for (const [key, front] of keys) {
                if (fronts.get(key)?.geometry === front.geometry) continue;
                fronts.set(key, { ...front, travel: open.has(key) ? travel(key) : 0 });
                changed = true;
            }
            if (changed) {
                request = peeking = null;
                // An edit hangs the doors anew (their hinges move): the ones kept open stay open, a new one opens too.
                if (kept) {
                    const doors = doorsOf(kept.cabinet);
                    for (const key of doors) if (!open.has(key)) lent.add(key);
                    start(doors, 1);
                }
                if (looked) start(lookedKeys(), 1, request);
                notify();
            }
            const show = waiting;
            waiting = null;
            if (show) showFront(show);
        },
        /** One front opens a little and shuts by itself, once: what has just changed about it, shown. `which` lists the fronts
         * that would show it, the best first, and is asked when the pieces are next drawn: the change draws them. */
        peek(which: () => readonly string[]) {
            waiting = which;
        },
        /** The front showing itself is shut at once: a person has put a hand on the view. */
        endPeek() {
            waiting = null;
            if (!peeking) return;
            fronts.get(peeking)!.travel = 0;
            request = peeking = null;
            resetVersion++;
            notify();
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
        /** Closes the doors openDoors opened on every piece but the chosen one (null: none is chosen), and the drawer looked
         * into (lookInto) where it is no longer the one chosen. */
        leaveDoors(chosen: number | null) {
            if (looked && (looked.cabinet !== chosen || !looked.chosen())) looked = null;
            if (!looked && lookedOpen.size) {
                const own = [...lookedOpen];
                lookedOpen.clear();
                start(own, 0, request);
            }
            const left = [...lent].filter(key => chosen === null || !key.startsWith(doorFrontKey(chosen, '')));
            if (!left.length) return;
            if (kept && kept.cabinet !== chosen) kept = null;
            left.forEach(key => lent.delete(key));
            start(left, 0, request);
        },
        /** Opens the front of the fitting `chosen` gives, and the doors before it when it stands behind them, to look into it
         * while what stands in it is chosen: they stay open through its edits and while the view is turned, as long as
         * `chosen` still gives one, and shut again after (leaveDoors). What was open already stays as it is. False when
         * nothing opens. */
        lookInto(cabinet: number, chosen: () => EditorItem | undefined, behindDoors: boolean) {
            const item = chosen();
            if (!item) return false;
            looked = { cabinet, chosen, base: itemKey(cabinet, item), own: true, doors: behindDoors };
            const own = lookedKeys();
            for (const key of own) if (isShut(fronts.get(key)) || request?.get(key) === 0) lookedOpen.add(key);
            return start(own, 1, request);
        },
        /** Opens every moving front of a piece when any is shut, else closes them all. False when it has none. */
        toggleCabinet(cabinet: number) {
            const keys = frontsOf(cabinet);
            return byHand(keys, keys.some(key => isShut(fronts.get(key))) ? 1 : 0);
        },
        /** Whether a door, a flap or a drop-down front of a piece is not fully open, so what is behind it may be out of
         * reach: the one rule the gestures that refuse behind shut fronts read. A drawer is no front over anything. */
        hasShutFronts(cabinet: number) {
            return [...fronts].some(([key, front]) => key.startsWith(`${cabinet}:`) && front.shutTravel !== undefined && front.travel < OPEN_TRAVEL);
        },
        /** 'Open' while any front of the piece is shut, else 'Close'; undefined when it has none that moves. */
        cabinetLabel(cabinet: number) {
            const keys = [...fronts.keys()].filter(key => key.startsWith(`${cabinet}:`));
            return keys.length ? keys.some(key => isShut(fronts.get(key))) ? 'Open' : 'Close' : undefined;
        },
        reset() {
            for (const front of fronts.values()) front.travel = 0;
            request = kept = looked = peeking = waiting = null;
            lent.clear(); lookedOpen.clear();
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
        finish(completed: ReadonlyMap<string, number>) {
            if (request !== completed) return;
            const back = peeking !== null && completed.get(peeking) === PEEK_TRAVEL ? peeking : null;
            request = back === null ? null : new Map([[back, 0]]);
            if (back === null) peeking = null;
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
