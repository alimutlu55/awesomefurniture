import { frontCapabilities, frontLeafCount } from '../../domain/front-capabilities';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { madeIn } from '../../../catalogue/domain/wardrobe/front-style-items';
import { type FrontOverlay, type FrontStyle, type FrontTypeKey, type LeafHandleOverride, type LeafSettings, MAX_LEAVES } from '../../../design/domain/wardrobe/front-settings';
import type { CollectionKey } from '../../../catalogue/domain/collection-items';
import { findDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { cabinetDoorLeaves } from '../../../furniture/domain/wardrobe/door-layout';
import { withHandleOverride } from '../../../catalogue/domain/wardrobe/handles';
import { keepSizing } from '../../../furniture/domain/wardrobe/drawer-stacks';
import { keepDoorsEqual } from '../../../furniture/domain/wardrobe/equal-doors';
import { frontMotionKind, hungFrontAt } from '../../../furniture/domain/drawings/fronts';
import { setFittingHinge } from '../../../furniture/domain/kitchen/fitting-fronts';
import { joinDoors, removeDoor, separateDoor, type DoorShapeResult } from '../../../furniture/domain/wardrobe/door-shaping';
import type { DoorSide } from '../../../furniture/domain/wardrobe/door-groups';
import { columnDoors, type ColumnDoors } from '../../domain/door-choices';
import { doorOn, leafCountProblem, putDoors } from '../../domain/door-offers';
import { planOnShelves, withDoors } from '../../domain/door-shelves';
import { doorOver, doorsOfKind, layDoors, type DoorLayoutId } from '../../domain/door-plans';
import { frontRevealChoices } from '../../../catalogue/domain/construction/front-reveal-choices';
import { DEFAULT_FRONT, frontStyle, leafKey, resolveFronts, parseLeafKey, withFrontOverlay, withFrontSettings, withFrontStyle } from '../../../furniture/domain/wardrobe/front-styles';
import { sectionWidths } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { offeredItem, type ItemOffer } from '../../../catalogue/domain/offered-item';
import type { ParameterLimits } from '../../../catalogue/domain/parameter-limits-port';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

type Ports = {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    getDesign(): EditorDesign;
    /** The cabinet's bay widths, as the doors are laid out on them. */
    widths(): readonly number[];
    run(fn: () => void): void;
    /** One undo step that leaves the doors as the command hung them: a shelf made a fixed one for them comes with them. */
    step(fn: () => void): void;
    /** Says why a door could not be shaped so, or why an item cannot be chosen. */
    report?(message: string): void;
    /** What the business offers: a style, overlay, handle, handle finish or decor it does not offer is refused (B68). */
    items: ItemOffer;
    /** What the business allows each setting to be on the piece (B69): a reveal it does not allow is refused, with why. */
    limits: ParameterLimits;
};
/**
 * One door leaf's own settings, chosen on the leaf: which side it hangs on, and how many leaves its opening is split
 * into. Leaves are named by their front-styles key (bay.row.leaf). Each change is one undo step, written in the design's
 * fronts (`fronts.leaves`) as a saved design reads them.
 */
export function createFrontCommands({ getDesign, widths, run, step, report, items, limits, studioCtx }: Ports) {
    /** False, with the reason said, when the business does not offer `id` (offeredItem). */
    const offers = (collection: CollectionKey, id: string) => {
        const offer = offeredItem(items, collection, id);
        if (offer.ok === false) report?.(offer.message);
        return offer.ok;
    };
    /** The leaf under `key`: a unit door's, or a front a fitting hangs on the carcass (a fridge's door, a flap, a blind
     * corner's door), which keeps its settings under its opening's key as a door does (kitchen/fitting-fronts.ts). */
    const leafOf = (key: string): { readonly of: number; readonly hinge: 'left' | 'right'; readonly bay: number; readonly row: number; readonly item?: readonly [number, number] } | undefined => {
        const design = getDesign(), door = design.doors === 'none' ? undefined : cabinetDoorLeaves(studioCtx, design, widths()).find(l => leafKey(l.bay, l.row, l.leaf) === key);
        if (door) return door;
        const front = hungFrontAt(studioCtx, design, key), at = parseLeafKey(key);
        return front?.item && at && frontMotionKind(front) ? { of: frontLeafCount(front, key), hinge: front.hinge ?? 'left', bay: at.bay, row: at.row, item: front.item } : undefined;
    };
    const write = (edit: (leaves: Record<string, LeafSettings>) => void) => run(() => {
        const design = getDesign(), leaves = { ...design.fronts?.leaves };
        edit(leaves);
        design.fronts = { ...design.fronts, leaves };
    });
    /** Hangs a single-leaf door on its other side: its hinges move to the other upright, its handle to the edge they left.
     * A leaf in a 2-door pair only has an upright on its outer edge, so it cannot flip into mid-air. */
    function flipLeafHinge(key: string) {
        const leaf = leafOf(key);
        if (!leaf || leaf.of > 1 || (leaf.item && !hingedFront(key))) return false;
        // A fitting's doors hang on one side together (a fridge's over its freezer's): set on each of its openings.
        if (leaf.item) run(() => setFittingHinge(studioCtx, getDesign(), leaf.item![0], leaf.item![1], leaf.hinge === 'left' ? 'right' : 'left'));
        else write(leaves => { leaves[key] = { ...leaves[key], hinge: leaf.hinge === 'left' ? 'right' : 'left' }; });
        return true;
    }
    /** A door shaped (door-shaping.ts) as one undo step: the key of the leaf to keep chosen, or null with the reason
     * reported. */
    const shape = (made: DoorShapeResult): string | null => {
        if ('reason' in made) { report?.(made.reason); return null; }
        step(() => { const design = getDesign(); Object.assign(design, withDoors(design, made)); });
        return made.key;
    };
    const shaped = (key: string, make: (design: EditorDesign, ws: readonly number[], key: string) => DoorShapeResult) => {
        // A fitting's door is shaped with its fitting, not here (front-capabilities.ts says why).
        const carried = leafOf(key)?.item ? frontCapabilities(studioCtx, getDesign(), key).takeOff : undefined;
        if (carried && carried !== true) { report?.(carried.blocked); return null; }
        return shape(make(getDesign(), widths(), key));
    };
    /** Whether the front under `key` hangs on hinges (its type's hinge side: a lift-up flap has none). */
    const hingedFront = (key: string) => frontCapabilities(studioCtx, getDesign(), key).hingeSide === true;
    /** The chosen door and the one on its `side` (up, down, left, right) as one door over both. */
    const joinDoor = (key: string, side: DoorSide) => shaped(key, (d, ws, k) => joinDoors(studioCtx, d, ws, k, side));
    /** The chosen door, where it covers several spaces, back as one door on each; one too tall parts at a shelf in it. */
    const separateDoors = (key: string) => shaped(key, (d, ws, k) => planOnShelves(studioCtx, d, ws, piece => separateDoor(studioCtx, piece, ws, k)));
    /** No door on the chosen door's spaces. */
    const takeDoorOff = (key: string) => shaped(key, (d, ws, k) => removeDoor(studioCtx, d, ws, k));
    /** A door on an open space (bay.row), or two that meet at a shelf in it where it is too tall for one. */
    const putDoorOn = (key: string) => shaped(key, (d, ws, k) => doorOn(studioCtx, d, ws, k));
    /** The whole piece's doors laid out one way (door-plans.ts): no doors, one per bay, top and bottom, lower only, one
     * per space. */
    const layOutDoors = (id: DoorLayoutId) => shape(layDoors(studioCtx, getDesign(), widths(), id));
    /** The column `key` (bay.row) of the front closed one way (none, opens left or right, a pair, upper and lower), every
     * other door left as it is hung (door-choices.ts). */
    const setColumnDoors = (key: string, id: ColumnDoors) => shape(columnDoors(studioCtx, getDesign(), widths(), key, id));
    /** The doors every open opening offers, the doors there are staying as they were hung; hinged or glass on a piece that had none. */
    const putAllDoors = (kind?: 'hinged' | 'glass') => shape(putDoors(studioCtx, getDesign(), widths(), undefined, kind));
    /** One door over the rectangle of spaces dragged from one (bay.row) to another. */
    const doorAcross = (from: string, to: string) => shape(doorOver(studioCtx, getDesign(), widths(), from, to));
    /** Splits the leaf's opening into `count` leaves (1 to MAX_LEAVES), or takes its door off (0). The settings of leaves
     * that are gone go with them. False when nothing changes or the count is not allowed. */
    function setOpeningLeaves(key: string, count: number) {
        const leaf = leafOf(key);
        // A fitting's door comes and goes with its fitting: its leaves and taking it off are its fitting's (front-capabilities.ts).
        const carried = leaf?.item ? frontCapabilities(studioCtx, getDesign(), key).leaves : undefined;
        if (carried && carried !== true) { if (count !== leaf!.of) report?.(carried.blocked); return false; }
        if (leaf && count === 0) return takeDoorOff(key) !== null;
        if (!leaf || !Number.isInteger(count) || count < 1 || count > MAX_LEAVES || count === leaf.of) return false;
        const tooWide = leafCountProblem(studioCtx, getDesign(), widths(), key, count);
        if (tooWide) { report?.(tooWide); return false; }
        const opening = leafKey(leaf.bay, leaf.row);
        write(leaves => {
            leaves[opening] = { ...leaves[opening], leaves: count };
            for (let n = count; n < MAX_LEAVES; n++) delete leaves[leafKey(leaf.bay, leaf.row, n)];
        });
        return true;
    }
    /** The chosen door made another type of front hung on the carcass (front-type-fit.ts: a lift-up flap, a fixed panel, a
     * hinged door again), one undo step; a type its opening cannot take is refused with the reason. A door of any type
     * but hinged is one leaf over its opening. The key of the leaf to keep chosen, or null. */
    function setFrontType(key: string, type: FrontTypeKey): string | null {
        const leaf = leafOf(key), can = frontCapabilities(studioCtx, getDesign(), key)[`type-${type}` as const];
        if (!leaf) report?.('There is no door here.');
        if (!leaf || !can) return null;
        if (can !== true) { report?.(can.blocked); return null; }
        const opening = leafKey(leaf.bay, leaf.row), now = getDesign().fronts?.leaves?.[opening]?.type ?? 'hinged';
        if (leaf.item || now === type) return null;
        write(leaves => {
            const { type: _was, ...rest } = leaves[opening] ?? {};
            leaves[opening] = type === 'hinged' ? rest : { ...rest, type };
            if (type !== 'hinged') for (let n = 1; n < MAX_LEAVES; n++) delete leaves[leafKey(leaf.bay, leaf.row, n)];
        });
        return leafKey(leaf.bay, leaf.row, 0);
    }
    /** The cabinet's fronts as a whole, one undo step each; false when nothing changes or the value is not offered. */
    const editFronts = (edit: (design: EditorDesign) => EditorDesign) => {
        const design = getDesign(), next = edit(design);
        if (next === design) return false;
        // The gap and the overlay change what each front covers: drawers set out equal or growing are set out so again, and
        // doors that were equal.
        const drawers = { ...next, secs: keepSizing(studioCtx, design, next) }, { wt, secs, dividers } = keepDoorsEqual(studioCtx, design, drawers) ?? drawers;
        run(() => { Object.assign(design, { fronts: next.fronts, wt, secs, dividers }); });
        return true;
    };
    /** The style and its overlay never change the selected board. */
    function setFrontStyle(style: FrontStyle) {
        if (!offers('front-styles', style)) return false;
        const design = getDesign(), def = frontStyle(studioCtx, style);
        if (!def) return false;
        let next = withFrontStyle(studioCtx, design, style);
        // Keep a mirror, glass or other individually finished door flat if it cannot take the new cut.
        const leaves = { ...next.fronts?.leaves };
        for (const [key, leaf] of Object.entries(leaves)) {
            const own = leaf.decor && findDecor(studioCtx, leaf.decor);
            if (!leaf.style && own && !madeIn(def, own)) {
                if (!offers('front-styles', DEFAULT_FRONT.style)) return false;
                leaves[key] = { ...leaf, style: DEFAULT_FRONT.style };
                next = { ...next, fronts: { ...next.fronts, leaves } };
            }
        }
        return editFronts(() => next);
    }
    /** How the doors sit on the carcass, if the style can hang them so. */
    function setFrontOverlay(overlay: FrontOverlay) {
        return offers('front-overlays', overlay) && editFronts(design => withFrontOverlay(studioCtx, design, overlay));
    }
    /** The gap round each door, one of the reveals the business's frontReveal limit allows this piece (mm). */
    function setFrontReveal(reveal: number) {
        const design = getDesign();
        if (!frontRevealChoices(studioCtx, design, limits).includes(reveal)) {
            const refusal = limits.refusal(studioCtx, 'frontReveal', design, reveal);
            if (refusal) report?.(refusal.message);
            return false;
        }
        return editFronts(design => withFrontSettings(studioCtx, design, { reveal }));
    }
    /** Appearance can be set on an entire opening or a single leaf. Keep the opening key so its leaves
     * inherit the setting unless they already have their own override. */
    const hasFront = (key: string) => {
        const at = parseLeafKey(key);
        if (leafOf(key) || (at && at.leaf === undefined && leafOf(leafKey(at.bay, at.row, 0)))) return true;
        report?.(`There is no door at "${key}".`);
        return false;
    };
    /** Sets or clears the style on one leaf without touching its finish. */
    function setLeafStyle(key: string, style: FrontStyle | null) {
        if (!hasFront(key)) return false;
        if (style === null) {
            // A leaf with its own board can only inherit a style that works on that board.
            const fronts = resolveFronts(studioCtx, getDesign()), id = fronts.leaves[key]?.decor;
            const board = id && findDecor(studioCtx, id), inherited = frontStyle(studioCtx, fronts.style);
            if (inherited && board && !madeIn(inherited, board)) style = DEFAULT_FRONT.style;
        }
        if (style !== null && (!frontStyle(studioCtx, style) || !offers('front-styles', style))) return false;
        write(leaves => {
            const next = { ...leaves[key] };
            if (style === null) delete next.style; else next.style = style;
            leaves[key] = next;
        });
        return true;
    }
    /** Sets or clears (null) one door leaf's own handle override (kind, size, finish, or push-to-open). */
    function setLeafHandle(key: string, handle: LeafHandleOverride | null) {
        if (!hasFront(key)) return false;
        if (handle?.kind !== undefined && !offers('handles', handle.kind)) return false;
        if (handle?.finish !== undefined && !offers('handle-finishes', handle.finish)) return false;
        write(leaves => {
            const next = { ...leaves[key] };
            if (handle === null) delete next.handle;
            else next.handle = withHandleOverride(studioCtx, next.handle, handle);
            leaves[key] = next;
        });
        return true;
    }
    /** Sets or clears (null) one door leaf's own decor/material. */
    function setLeafDecor(key: string, decorId: string | null, fitStyle = false) {
        if (!hasFront(key)) return false;
        if (decorId !== null && !offers('materials', decorId)) return false;
        // Only an explicit finish edit may change the board. Keep the leaf valid if it needs a flat face.
        const { style, leaves } = resolveFronts(studioCtx, getDesign());
        const def = frontStyle(studioCtx, leaves[key]?.style ?? style), board = decorId && findDecor(studioCtx, decorId);
        const flatten = fitStyle && def && board && !madeIn(def, board);
        if (flatten && !offers('front-styles', DEFAULT_FRONT.style)) return false;
        write(leaves => {
            const next = { ...leaves[key] };
            if (flatten) next.style = DEFAULT_FRONT.style;
            if (decorId === null) delete next.decor; else next.decor = decorId;
            leaves[key] = next;
        });
        return true;
    }
    /** The Doors buttons: none, or hinged or glass doors (sliding doors are sliding-commands.ts's). A piece that had none, or
     * sliding ones, gets one door over each opening, its shelves behind it (door-plans.ts doorsOfKind), or why none goes on. */
    function setDoors(doors: EditorDesign['doors']) {
        const before = getDesign();
        // None keeps the doors' settings, sliding ones too, for when they come back.
        if (doors === 'none') { run(() => { getDesign().doors = doors; }); return; }
        const made = doorsOfKind(studioCtx, before, sectionWidths(studioCtx, before), doors);
        if ('reason' in made) { report?.(made.reason); return; }
        const fronts = Object.keys(made.fronts).length ? { fronts: made.fronts } : {};
        step(() => { Object.assign(getDesign(), { ...made.inside, ...fronts, doors }); });
    }
    return { flipLeafHinge, setOpeningLeaves, setFrontType, setLeafStyle, setLeafHandle, setLeafDecor, joinDoor, separateDoors, takeDoorOff, putDoorOn,
        setColumnDoors, putAllDoors, layOutDoors, doorAcross, setFrontStyle, setFrontOverlay, setFrontReveal, setDoors };
}
