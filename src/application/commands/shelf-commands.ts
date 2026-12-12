import { holdsShelves, shelfEdits, type ShelfEdit, type ShelfHold } from '../../domain/kitchen/cupboard-shelves';
import type { EditorState } from '../projects/editor-scene';
import { pinsRefusal } from '../../domain/interior/shelf-hold';

/** A shelf of a Shelves fitting: its bay, the fitting's index there and the shelf's place among the fitting's shelves,
 * lowest first (cupboard-shelves.ts itemShelves). */
export interface ShelfRef { readonly bay: number; readonly item: number; readonly shelf: number }

type Ports = {
    getDesign(): EditorState;
    run(fn: () => void): void;
    report(message: string): void;
};

/**
 * A Shelves fitting's shelves as items (C4): added, duplicated, made fixed or adjustable and removed, one undo step each;
 * moved without one (a drag takes its own step when it ends, as a divider's does). Each answers the shelf to keep chosen
 * (null when there is none), or false with the reason said.
 */
export function createShelfCommands({ getDesign, run, report }: Ports) {
    const apply = (bay: number, item: number, made: ShelfEdit, step = true): ShelfRef | null | false => {
        if (made.ok === false) { report(made.reason); return false; }
        const write = () => { getDesign().secs[bay]![item] = { ...getDesign().secs[bay]![item]!, shelves: made.shelves }; getDesign().proposal = null; };
        if (step) run(write); else write();
        return made.index >= 0 ? { bay, item, shelf: made.index } : null;
    };
    /** The Shelves fitting a new shelf goes on in bay `bay`: the chosen fitting, else the first. */
    const shelvesIn = (bay: number, chosen: number) => {
        const sec = getDesign().secs[bay] ?? [];
        return holdsShelves(sec[chosen]?.k) ? chosen : sec.findIndex(it => holdsShelves(it.k));
    };
    return {
        /** Whether bay `bay` has a Shelves fitting a shelf can be added to. */
        takesShelf: (bay: number, chosen = -1) => shelvesIn(bay, chosen) >= 0,
        /** A shelf more on the Shelves fitting of bay `bay` (the chosen one, else the first), in its largest room. */
        addShelf(bay: number, chosen = -1) {
            const item = shelvesIn(bay, chosen);
            if (item < 0) { report('No shelves go here'); return false; }
            return apply(bay, item, shelfEdits(getDesign(), bay, item).add());
        },
        duplicateShelf: (ref: ShelfRef) => apply(ref.bay, ref.item, shelfEdits(getDesign(), ref.bay, ref.item).duplicate(ref.shelf)),
        removeShelf: (ref: ShelfRef) => apply(ref.bay, ref.item, shelfEdits(getDesign(), ref.bay, ref.item).remove(ref.shelf)),
        setShelfHold: (ref: ShelfRef, held: ShelfHold) => apply(ref.bay, ref.item, shelfEdits(getDesign(), ref.bay, ref.item).hold(ref.shelf, held)),
        /** The shelf moved as near `y` (the piece's frame) as it goes; no undo step (the drag's own). */
        moveShelfTo: (ref: ShelfRef, y: number) => apply(ref.bay, ref.item, shelfEdits(getDesign(), ref.bay, ref.item).move(ref.shelf, y), false),
        /** A loose shelf board held on pins or fixed (one undo step). */
        setDividerHold(index: number, held: ShelfHold) {
            const d = getDesign().dividers?.[index];
            if (!d || d.orientation !== 'horizontal' || (d.held ?? 'fixed') === held) return false;
            const refusal = held === 'pins' ? pinsRefusal(getDesign(), index) : null;
            if (refusal) { report(refusal); return false; }
            run(() => {
                const { held: _was, ...rest } = getDesign().dividers[index]!;
                getDesign().dividers[index] = held === 'pins' ? { ...rest, held } : rest;
            });
            return true;
        },
    };
}
