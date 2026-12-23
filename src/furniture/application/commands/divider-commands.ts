import { PARTITION_LEAST, removeShelfBoard as shelfBoardOut, roomForPartition, roomForShelf, type ShelfBoardRef } from '../../domain/interior/shelf-boards';
import { pinsRefusal, type ShelfHold } from '../../domain/interior/shelf-hold';
import { horizontalDividerOrdinate, horizontalDividerUnderside, interiorFloorOf, wardrobeDividerThickness, wardrobePanelThickness, wardrobeShelfThickness } from '../../domain/wardrobe/carcass';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { ChosenInside } from '../../../editing/application/projects/editor-scene';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
type Ports = {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    getDesign(): EditorDesign;
    /** What is chosen in the piece: a new board goes there, and is chosen itself. */
    chosen(): ChosenInside;
    choose(change: Partial<ChosenInside>): void;
    effects: Pick<Required<import('../../../editing/application/commands/command-effects').CommandEffects>, 'report' | 'selectionChanged' | 'milestone' | 'closeInspector' | 'requestUndo'>;
    rules: Pick<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'dividerBounds' | 'dividerValid' | 'dividerMeasurements' |
        'sectionSpaceMeasurements' | 'boardCopy' | 'clampDivider' | 'ceilingIn' | 'sectionSpaces'
        | 'moveWithAttachments' | 'sectionLayoutValid' | 'ceilingTop' | 'spaceAt' | 'widths' | 'boardRun' | 'shelfCutRefusal'>;
    run(fn: () => void): void;
    /** Makes a change of boards that takes no undo step of its own (a slider's step, a drag), the doors staying as they are. */
    keepFronts(fn: () => void): void;
};
export function createDividerCommands({ getDesign, chosen, choose, effects, rules, run, keepFronts, studioCtx }: Ports) {
    /** The design with a board moved to `v` and what is attached to it (`moveWithAttachments`), when
     * everything in its section still fits; else null. Nothing is changed. */
    function planMove(index: number, v: number) {
        const plan = rules.moveWithAttachments(index, v);
        if (!plan) return null;
        const design = getDesign(), dividers = design.dividers, secs = design.secs[plan.i];
        design.dividers = plan.dividers;
        design.secs[plan.i] = plan.secs;
        try {
            const ok = rules.sectionLayoutValid(plan.i) && plan.dividers.every((d, k) => d.i !== plan.i || rules.dividerValid(d, k));
            return ok ? plan : null;
        } finally {
            design.dividers = dividers;
            design.secs[plan.i] = secs!;
        }
    }
    /** Moves a board as far towards `value` as it can go: anywhere in its section, fitted to the space where
     * it stands, with the shelves and fittings attached to it. Returns 'all' when attached parts moved too
     * (the section needs redrawing), true when only the board did, false when nothing moved. */
    function moveDividerTo(index: number, value: number): boolean | 'all' {
        const d = getDesign().dividers?.[index];
        if (!d || !Number.isFinite(value)) {
            return false;
        }
        const horizontal = d.orientation === 'horizontal', key = horizontal ? 'y' : 'x', start = d[key];
        if (start === undefined)
            return false;
        const width = rules.widths()[d.i]!, thickness = wardrobeDividerThickness(studioCtx, getDesign(), d), lo = horizontal ? horizontalDividerOrdinate(0) : thickness / 2;
        const hi = horizontal ? rules.ceilingTop(d.i, 0, width) - thickness + lo : width - lo;
        const end = Math.max(lo, Math.min(hi, value));
        // Step by centimetres so nothing is jumped over; the last step is found exactly by halving.
        const steps = Math.max(1, Math.ceil(Math.abs(end - start)));
        let last = start, plan: ReturnType<typeof planMove> = null;
        for (let n = 1; n <= steps; n++) {
            const v = start + (end - start) * n / steps, next = planMove(index, v);
            if (!next) {
                let low = last, high = v;
                for (let k = 0; k < 16; k++) {
                    const mid = (low + high) / 2, m = planMove(index, mid);
                    if (m) { low = mid; plan = m; } else high = mid;
                }
                // Stopped against something: settle exactly onto its face (the halving lands a hair short),
                // else on the last whole millimetre before it, so a board never stands between millimetres.
                const flush = Math.round(low * 10) / 10, m = Math.abs(flush - low) < .02 ? planMove(index, flush) : null;
                const dir = Math.sign(end - start), back = (dir > 0 ? Math.floor(low * 10 + 1e-6) : Math.ceil(low * 10 - 1e-6)) / 10;
                const whole = !m && (back - start) * dir > 0 ? planMove(index, back) : null;
                if (m) plan = m;
                else if (whole) plan = whole;
                last = m ? flush : whole ? back : low;
                break;
            }
            last = v;
            plan = next;
        }
        if (Math.abs(last - start) < .001 || !plan) {
            return false;
        }
        const { dividers, secs, moved } = plan;
        choose({ space: null });
        keepFronts(() => Object.assign(getDesign(), { dividers, secs: getDesign().secs.map((bay, k) => k === d.i ? secs : bay), proposal: null }));
        return moved ? 'all' : true;
    }
    /** Height of a vertical divider, from its base. Limited by the slope above it and by
     * the shortest divider; a height the slope cannot reach is reported and kept as the
     * tallest allowed. `preview`: a slider's step, changed without an undo step or a word (the slider takes one when let go). */
    function setDividerHeight(index: number, height: number, { preview = false } = {}) {
        const d = getDesign().dividers?.[index];
        if (!d || d.orientation !== 'vertical' || !Number.isFinite(height)) {
            return false;
        }
        const base = d.y0 ?? 0, current = d.y1 ?? base;
        const top = rules.clampDivider({ ...d, want: base + height, y1: base + height }).y1 ?? base;
        if ((top ?? base) - base < PARTITION_LEAST - .01) {
            if (!preview) effects.report(`A divider needs at least ${PARTITION_LEAST} cm of height here.`);
            return false;
        }
        // Asking above the slope always says so, even when the divider already stands at its limit.
        if (!preview && top < base + height - .05) {
            effects.report('The slope limits this divider to ' + Math.round((top - base) * 10) / 10 + ' cm here.');
        }
        const wanted = base + height;
        if (Math.abs(top - current) < .05 && Math.abs(wanted - (d.want ?? current)) < .05) {
            return false;
        }
        const apply = () => {
            // The wanted height is kept, so the divider returns to it when the slope allows.
            getDesign().dividers[index]!.roofFit = false;
            getDesign().dividers[index]!.want = wanted;
            getDesign().dividers[index]!.y1 = top;
            choose({ space: null });
        };
        if (preview) keepFronts(apply); else run(apply);
        return true;
    }
    /** Which end of loose shelf `index` is open, when one is: a shelf made shorter stands on its support at the other. */
    function shelfOpenEnd(index: number): 'left' | 'right' | null {
        const d = getDesign().dividers?.[index], span = rules.boardRun(index);
        if (!d || d.orientation !== 'horizontal' || !span || d.x0 === undefined || d.x1 === undefined) return null;
        const left = Math.abs(d.x0 - span.lo) < .05, right = Math.abs(d.x1 - span.hi) < .05;
        return left && !right ? 'right' : right && !left ? 'left' : null;
    }
    /** A loose shelf's width, made shorter or longer from its `open` end (else the end already open, else the right):
     * the other end stays on the side or board it stands on. It reaches at most from support to support and keeps what
     * stands on it or hangs under it; a shelf on pins rests on a board at each end and keeps its whole width. The
     * nearest whole millimetre. `preview`: a slider's step, without an undo step or a word. */
    function setShelfWidth(index: number, width: number, open?: 'left' | 'right', { preview = false } = {}) {
        const d = getDesign().dividers?.[index], span = rules.boardRun(index);
        if (!d || d.orientation !== 'horizontal' || !span || !Number.isFinite(width)) return false;
        const full = span.hi - span.lo, wanted = Math.min(full, Math.round(width * 10) / 10);
        const say = (message: string) => { if (!preview) effects.report(message); return false; };
        if (d.held === 'pins' && wanted < full - .05) return say('A shelf on pins rests on a board at each end: set it fixed to make it shorter');
        const end = open ?? shelfOpenEnd(index) ?? 'right';
        const [x0, x1] = end === 'right' ? [span.lo, span.lo + wanted] : [span.hi - wanted, span.hi];
        if (Math.abs(x0 - (d.x0 ?? x0)) < .005 && Math.abs(x1 - (d.x1 ?? x1)) < .005) return false;
        const refusal = rules.shelfCutRefusal(index, x0, x1);
        if (refusal) return say(refusal);
        const next = { ...d, x0, x1, area: { ...(d.area ?? { y0: 0, y1: rules.ceilingTop(d.i, 0, rules.widths()[d.i]!) }), x0, x1 } };
        if (!rules.dividerValid(next, index)) return say('The shelf cannot be that wide here');
        const apply = () => { getDesign().dividers[index] = next; choose({ space: null }); };
        if (preview) keepFronts(apply); else run(apply);
        return true;
    }
    function setDividerClearance(index: number, side: 'top' | 'bottom' | 'before' | 'after', value: number) {
        if (!Number.isFinite(value) || value < 0 || !['before', 'after'].includes(side)) {
            return false;
        }
        const m = rules.dividerMeasurements(index);
        if (!m) {
            return false;
        }
        const beforeOffset = m.hor ? horizontalDividerOrdinate(0) : m.width / 2, afterOffset = m.hor ? m.height - horizontalDividerOrdinate(0) : m.width / 2;
        return !!moveDividerTo(index, side === 'before' ? m.low + value + beforeOffset : m.high - value - afterOffset);
    }
    function addSpaceDivider() {
        const i = chosen().bay, need = roomForPartition(studioCtx, getDesign()), takes = (q: { w: number; h: number }) => q.w >= need.w - 1e-9 && q.h >= need.h - 1e-9;
        let space = rules.sectionSpaceMeasurements(i, chosen().space);
        // No space is chosen: it stands in the highest one with room for it.
        if (!takes(space) && !rules.spaceAt(i, chosen().space)) space = rules.sectionSpaces(i).filter(takes).sort((a, b) => b.h - a.h || b.w - a.w)[0] ?? space;
        if (space.x0 === undefined || space.x1 === undefined)
            return;
        if (!takes(space)) {
            effects.report(space.w < need.w - 1e-9 ? 'This space is too narrow for a divider' : `A divider needs at least ${PARTITION_LEAST} cm of height here.`);
            return;
        }
        const stock = wardrobePanelThickness(studioCtx, getDesign()), floor = interiorFloorOf(studioCtx, getDesign());
        // A new divider starts at the most the slope allows above its position.
        const d = rules.clampDivider({ i, orientation: ('vertical' as const), x: (space.x0! + space.x1!) / 2, y0: space.y0 - floor, y1: space.y1 - floor, area: { x0: space.x0, x1: space.x1, y0: space.y0 - floor, y1: space.y1 - floor } });
        run(() => {
            getDesign().dividers = (getDesign().dividers || []).concat(d);
            // Under a sloped or stepped top it reaches up to the top where it stands, not only the section's lowest point.
            const fitted = planMove(getDesign().dividers.length - 1, d.x);
            if (fitted) { getDesign().dividers = fitted.dividers; getDesign().secs[fitted.i] = fitted.secs; }
            choose({ space: { i, x: (space.x0! + d.x - stock / 2) / 2, y: (space.y0 + space.y1) / 2 }, item: -1, divider: getDesign().dividers.length - 1 });
            effects.selectionChanged({ deep: true, pillOn: false });
            effects.milestone('cut');
        });
    }
    const shelfFits = (q: { w: number; h: number }) => { const need = roomForShelf(studioCtx, getDesign()); return q.h >= need.h - 1e-9 && q.w >= need.w; };
    function addShelfBoard() {
        const i = chosen().bay;
        let space = rules.sectionSpaceMeasurements(i, chosen().space);
        if (!shelfFits(space)) {
            // The selected space is too small. Use the open space nearest the selection that fits a shelf,
            // so shelves fill the area being worked on before they move elsewhere in the section.
            const point = chosen().space;
            const distance = (q: { x0?: number | undefined; x1?: number | undefined; y0?: number | undefined; y1?: number | undefined }) => {
                if (!point) return 0;
                const dx = Math.max((q.x0 ?? 0) - point.x, 0, point.x - (q.x1 ?? 0));
                const dy = Math.max((q.y0 ?? 0) - point.y, 0, point.y - (q.y1 ?? 0));
                return Math.hypot(dx, dy);
            };
            const fitting = rules.sectionSpaces(i).filter(shelfFits).sort((a, b) => distance(a) - distance(b) || b.w * b.h - a.w * a.h)[0];
            if (!fitting) {
                effects.report('No open space in this section is big enough for a shelf');
                return;
            }
            space = fitting;
            choose({ space: { i, x: (fitting.x0! + fitting.x1!) / 2, y: (fitting.y0! + fitting.y1!) / 2 } });
        }
        if (space.x0 === undefined || space.x1 === undefined)
            return;
        const floor = interiorFloorOf(studioCtx, getDesign()), y = horizontalDividerOrdinate((space.y0 + space.y1 - wardrobeShelfThickness(studioCtx, getDesign())) / 2 - floor);
        const d = { i, orientation: ('horizontal' as const), x0: space.x0, x1: space.x1, y,
            area: { x0: space.x0, x1: space.x1, y0: space.y0 - floor, y1: space.y1 - floor } };
        run(() => {
            getDesign().dividers = (getDesign().dividers || []).concat(d);
            choose({ item: -1, divider: -1 });
            getDesign().proposal = null;
            choose({ space: { i, x: (space.x0! + space.x1!) / 2, y: (space.y0 + horizontalDividerUnderside(y) + interiorFloorOf(studioCtx, getDesign())) / 2 } });
        });
    }
    function removeDivider() {
        run(() => {
            getDesign().dividers.splice(chosen().divider, 1);
            choose({ divider: -1, item: -1 });
        });
        effects.selectionChanged({ pillOn: true });
        effects.closeInspector();
    }
    /** Take out the shelf board an opening brings with it (shelf-boards.ts): the two rooms it parted join, within the
     * heights set for the piece, and the joined room is chosen. A board that has to stay says why. */
    function removeShelfBoard(ref: ShelfBoardRef) {
        const plan = shelfBoardOut(studioCtx, getDesign(), ref);
        if (plan.ok === false) {
            effects.report(plan.reason);
            return false;
        }
        run(() => {
            Object.assign(getDesign(), { dividers: plan.dividers, proposal: null });
            choose({ bay: ref.bay, item: plan.item, divider: -1, space: plan.item < 0 ? { i: ref.bay, ...plan.at } : null });
            getDesign().secs[ref.bay] = plan.secs;
            effects.selectionChanged({ pillOn: plan.item < 0, deep: true });
        });
        if (plan.item < 0) effects.closeInspector();
        if (plan.note) effects.report(plan.note);
        return true;
    }
    /** A copy that stands as its original does (board-copy.ts): as far over it as it is from what is under it, or at the
     * same height in the next space or bay. */
    function duplicateDivider() {
        const index = chosen().divider, d = getDesign().dividers?.[index], copy = rules.boardCopy(index);
        if (!d) return false;
        if (!copy) {
            effects.report('No room for another ' + (d.orientation === 'horizontal' ? 'shelf' : 'divider') + ' in this piece');
            return false;
        }
        run(() => {
            const design = getDesign(), at = design.dividers.length;
            design.dividers.push(structuredClone(copy));
            // Where its pins have nothing to rest in, the copy is fixed.
            if (copy.held === 'pins' && pinsRefusal(studioCtx, design, at)) delete design.dividers[at]!.held;
            choose({ bay: copy.i, divider: at, item: -1, space: null });
            effects.selectionChanged({ pillOn: false, deep: true });
        });
        return true;
    }
    /** A loose shelf board held on pins or fixed (one undo step). */
    function setDividerHold(index: number, held: ShelfHold) {
        const d = getDesign().dividers?.[index];
        if (!d || d.orientation !== 'horizontal' || (d.held ?? 'fixed') === held) return false;
        const refusal = held === 'pins' ? pinsRefusal(studioCtx, getDesign(), index) : null;
        if (refusal) { effects.report(refusal); return false; }
        run(() => {
            const { held: _was, ...rest } = getDesign().dividers[index]!;
            getDesign().dividers[index] = held === 'pins' ? { ...rest, held } : rest;
        });
        return true;
    }
    return { moveDividerTo, setDividerHeight, setShelfWidth, shelfOpenEnd, setDividerClearance, addSpaceDivider, addShelfBoard, removeDivider, removeShelfBoard, duplicateDivider, setDividerHold };
}
