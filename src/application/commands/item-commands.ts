import type { EditorItem } from '../../domain/wardrobe/editor-design';
import type { ItemKind } from '../../domain/wardrobe/wardrobe';
import type { ItemEdit, ItemMovePlan, ItemResizeSession, ItemResizeTarget } from './command-types';
import { shelfPossession } from '../../domain/wardrobe/possessions';
import { hangsItsFront, setFittingHinge } from '../../domain/kitchen/fitting-fronts';
import { itemName, MODS } from '../../domain/wardrobe/catalog.js';
import { hasTrait } from '../../domain/wardrobe/fittings';
import { layShoeTray } from '../../domain/wardrobe/shoe-tray';
import { settledItem } from '../../domain/interior/chosen-part';
import { heightEdit, sectionAfterEdgeResize } from './item-edge-resize';
import { kitchenFitHeight } from '../../domain/kitchen/kitchen-fit';
import { cargoTiersProblem } from '../../domain/kitchen/cargo-pullout';
import { resolveDrawerStockForFitting } from './board-finish-command';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import { fitRefusal, type FitShortfall } from './fit-refusal';
type Ports = {
    getDesign(): import('../projects/editor-scene').EditorState;
    effects: Pick<Required<import('./command-effects').CommandEffects>, 'changed' | 'report' | 'closeInspector' | 'requestUndo' | 'milestone' | 'checkpoint'>;
    rules: Pick<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'computeLayout' | 'interiorFloor' | 'ih' | 'fitsCeiling' | 'sectionFits' | 'itemFit' | 'dividerOverlaps' | 'itemMeasurements' | 'itemYBounds' | 'sectionDividers' | 'sectionSpaceMeasurements' | 'effectiveMin' | 'effectiveMax' | 'usualHeight' | 'itemFeasible' | 'fitShortfall' | 'newItem' | 'widths' | 'itemFreeAbove' | 'free' | 'edgeGap' | 'splitFor' | 'sectionLayoutValid' | 'duplicateSideSpot' | 'itemMinW' | 'used' | 'itemGeom' | 'maxN' | 'carryOnMove' | 'resizeObstacles' | 'itemEdgeSize'>;
    /** Add item › Shelf: a board, or a shelf on the bay's Shelves; false where the piece takes it as an open shelf fitting. */
    callbacks: { addShelfBoard(): boolean | void };
    run(fn: () => void): void;
    limits: Pick<ParameterLimits, 'refusal'>; // what the business allows: a new drawer keeps to its drawer box thickness (B77)
    materials(): readonly import('../../domain/materials/decor-types').BoardDecorSKU[]; // offered: a drawer's stock is chosen among them (B78)
};
export function createItemCommands({ getDesign, effects, rules, callbacks, run, limits, materials }: Ports) {
    /** Height a new fitting takes where `free` cm are open; a kitchen unit's fronts close it (domain/kitchen/kitchen-fit.ts). */
    const addHeight = (k: ItemKind, free: number) => getDesign().product === 'kitchen'
        ? kitchenFitHeight(getDesign(), k, free) : Math.min(rules.usualHeight(k), free);
    /** In a chosen room, an opening put to a use (folded clothes, boxes, shoes) takes the whole room where the heights set
     * for that use allow: the room is already between its boards, and no board is added to part it. */
    const roomHeight = (k: ItemKind, free: number) => getDesign().product !== 'kitchen' && hasTrait(k, 'opening') && free <= rules.effectiveMax(k) + .01
        ? Math.round(free * 1000) / 1000 : addHeight(k, free);
    function applyItemEdgeSize(a: ItemResizeSession, target: ItemResizeTarget) {
        const sec = sectionAfterEdgeResize(a, target);
        if (!sec)
            return false;
        const layout = rules.computeLayout(a.section, sec), valid = layout.every((q, j) => rules.fitsCeiling(a.section, q, sec[j]) && layout.every((r, k) => j === k || q.x0 >= r.x1 - .01 || r.x0 >= q.x1 - .01 || q.y0 >= r.y1 - .01 || r.y0 >= q.y1 - .01));
        if (!valid || rules.dividerOverlaps(a.section, layout)) {
            return false;
        }
        getDesign().secs[a.section] = sec;
        getDesign().proposal = null;
        effects.changed(true);
        return true;
    }
    function setItemClearance(i: number, j: number, side: 'top' | 'bottom' | 'before' | 'after', value: number) {
        if (!Number.isFinite(value) || value < 0) {
            return null;
        }
        const m = rules.itemMeasurements(i, j), b = rules.itemYBounds(i, j);
        if (!m || !b) {
            return null;
        }
        const want = side === 'top' ? b.cur + (m.top - value) : value, next = Math.round(Math.max(b.lo, Math.min(b.hi, want)) * 10) / 10;
        if (Math.abs(next - b.cur) < .05) {
            return { changed: false, limited: Math.abs(want - b.cur) > .15 };
        }
        run(() => {
            getDesign().secs[i]![j]!.y = next;
        });
        return { changed: true, limited: Math.abs(next - want) > .15 };
    }
    /** A shelf for a possession that stands on one (handbags...): it fills the selected open space at
     * full width, at the height its registry entry gives. */
    function addPossessionShelf(key: string) {
        const held = shelfPossession(key);
        if (!held) return;
        const i = getDesign().sel, space = rules.sectionSpaceMeasurements(i), h = held.holder.height, minWidth = held.holder.pitch + held.holder.margin;
        if (space.x0 === undefined || space.x1 === undefined) return;
        if (space.h < h || space.w < minWidth) {
            effects.report('No room for a ' + held.label.toLowerCase() + ' shelf here. It needs ' + h + ' cm of height and ' + minWidth + ' cm of width.');
            return;
        }
        run(() => {
            const it = { ...rules.newItem('shelf', h), purpose: held.key, w: space.w, x: space.x0, y: space.y0 - rules.interiorFloor() };
            getDesign().secs[i]!.push(it);
            getDesign().item = getDesign().secs[i]!.length - 1;
            getDesign().space = null;
        });
        effects.report(held.label + ' shelf added');
    }
    function addMod(k: ItemKind) {
        // A shelf is a board (Add item › Shelf), unless the piece takes it as an open shelf of its own (a kitchen unit's).
        if (k === 'shelf' && callbacks.addShelfBoard() !== false) {
            return;
        }
        getDesign().divider = -1;
        const i = getDesign().sel, before = JSON.stringify(getDesign().secs), inSpace = getDesign().item < 0 && (getDesign().space?.i === i || rules.sectionDividers(i).length), space = inSpace ? rules.sectionSpaceMeasurements(i) : null;
        addMod0(k);
        if (JSON.stringify(getDesign().secs) === before || getDesign().item < 0) {
            return;
        }
        // Keep the "Add to this space" panel open so several items can be added in a row.
        // The new item is not left selected, so the next add targets free space instead of stacking on it.
        const it = getDesign().secs[i]![getDesign().item]!;
        getDesign().item = -1;
        if (space && it) {
            const top = space.y0 + it.h;
            if (space.y1 - top >= .5) {
                getDesign().space = { i, x: (space.x0! + space.x1!) / 2, y: (top + space.y1) / 2 };
            }
        }
        effects.changed(true);
    }
    function addMod0(k: ItemKind) {
        const drawerStock = resolveDrawerStockForFitting(getDesign(), k, limits, materials());
        if (drawerStock.ok === false) { if (drawerStock.message) effects.report(drawerStock.message); return; }
        const commit = (fn: () => void) => run(() => { if (drawerStock.state !== getDesign()) Object.assign(getDesign(), { materials: drawerStock.state.materials, construction: drawerStock.state.construction }); fn(); });
        if (getDesign().item < 0 && (getDesign().space?.i === getDesign().sel || rules.sectionDividers(getDesign().sel).length)) {
            const space = rules.sectionSpaceMeasurements(getDesign().sel), m = MODS[k], mn = rules.effectiveMin(k);
            if (!rules.itemFeasible(k, space.w) || space.h < mn) {
                effects.report(fitRefusal(k, rules.fitShortfall(k, space.w, space.h) as FitShortfall));
                return;
            }
            // Under a sloped or stepped top the fitting fills the space and is cut to
            // the angle; its working core keeps the default height where it fits.
            const y0 = space.y0 - rules.interiorFloor(), fit = (h: number) => rules.itemFit(getDesign().sel, { x0: space.x0!, x1: space.x1!, relY0: y0, relY1: y0 + h }, rules.newItem(k, h));
            let hh = roomHeight(k, space.h), place = fit(hh);
            for (let h = hh; !place && h >= mn - .01; h = Math.round((h - .5) * 10) / 10) {
                if ((place = fit(h))) hh = h;
            }
            if (!place) {
                effects.report(m.n + ' needs ' + mn + ' cm of height; the top is too low across this space');
                return;
            }
            if (place.cut) effects.report(m.n + ' cut to the angle of the top');
            commit(() => {
                const it = { ...rules.newItem(k, hh), w: space.w, x: space.x0, y: y0 };
                getDesign().secs[getDesign().sel]!.push(it);
                getDesign().item = getDesign().secs[getDesign().sel]!.length - 1;
                getDesign().space = null;
            });
            return;
        }
        const m = MODS[k], w = rules.widths()[getDesign().sel]!, mn = rules.effectiveMin(k);
        if (!rules.itemFeasible(k, w)) {
            effects.report(fitRefusal(k, rules.fitShortfall(k, w, Infinity) as FitShortfall, 'this bay'));
            return;
        }
        const selIt = getDesign().item >= 0 ? getDesign().secs[getDesign().sel]![getDesign().item]! : null, selFree = selIt ? rules.itemFreeAbove(getDesign().sel, getDesign().item) : 0;
        if (selIt && selIt.w && selFree >= mn) {
            commit(() => {
                const nit = { ...rules.newItem(k, addHeight(k, selFree)), w: selIt.w, ...(selIt.ax ? { ax: selIt.ax } : {}) };
                getDesign().secs[getDesign().sel]!.splice(getDesign().item + 1, 0, nit);
                getDesign().item = getDesign().item + 1;
                getDesign().proposal = null;
            });
            return;
        }
        const f = rules.free(getDesign().sel);
        if (f < mn && addUnderSlope(k, drawerStock.state)) return;
        if (f < mn) {
            const g = rules.edgeGap(k);
            if (g) {
                const hh = addHeight(k, rules.ih(getDesign().sel));
                commit(() => {
                    getDesign().divider = -1;
                    getDesign().secs[getDesign().sel]!.push({ ...rules.newItem(k, hh), w: g.w, ax: (g.ax as 'l' | 'c' | 'r') });
                    getDesign().item = getDesign().secs[getDesign().sel]!.length - 1;
                });
                return;
            }
            if (rules.splitFor(k)) return;
            effects.report(m.n + ' needs ' + mn + ' cm of height but only ' + f + ' cm is free here, and there is not enough width for this item');
            return;
        }
        commit(() => {
            getDesign().secs[getDesign().sel]!.push(rules.newItem(k, addHeight(k, f)));
            getDesign().item = getDesign().secs[getDesign().sel]!.length - 1;
            getDesign().proposal = null;
        });
    }
    /** On top of the stack under a sloped top: the fitting spans the bay and is
     * cut to the angle, keeping the tallest working core that fits. */
    function addUnderSlope(k: ItemKind, drawerState?: import('../projects/editor-scene').EditorState) {
        const i = getDesign().sel, m = MODS[k], mn = rules.effectiveMin(k), y = rules.used(i), bw = rules.widths()[i]!;
        for (let h = rules.usualHeight(k); h >= mn - .01; h = Math.round((h - .5) * 10) / 10) {
            if (!rules.itemFit(i, { x0: 0, x1: bw, relY0: y, relY1: y + h }, rules.newItem(k, h))) continue;
            run(() => {
                if (drawerState && drawerState !== getDesign()) Object.assign(getDesign(), { materials: drawerState.materials, construction: drawerState.construction });
                getDesign().secs[i]!.push({ ...rules.newItem(k, h), y });
                getDesign().item = getDesign().secs[i]!.length - 1;
            });
            effects.report(m.n + ' cut to the angle of the top');
            return true;
        }
        return false;
    }
    function duplicateItem(i: number = getDesign().sel, j: number = getDesign().item) {
        const a = getDesign().secs[i]!, it = a && a[j];
        if (!it) {
            return;
        }
        const h = Math.min(it.h, rules.itemFreeAbove(i, j));
        if (h >= rules.effectiveMin(it.k)) {
            run(() => {
                const q = rules.computeLayout(i)[j]!;
                a.splice(j + 1, 0, { ...it, h, y: q.relY1 });
                if (!rules.sectionLayoutValid(i)) {
                    a.splice(j + 1, 1);
                    effects.report('The duplicate would overlap an item or divider');
                    return;
                }
                getDesign().item = j + 1;
                effects.report('Item duplicated');
            });
            return;
        }
        const spot = rules.duplicateSideSpot(i, j);
        if (spot == null) {
            effects.report('No room above or beside this item');
            return;
        }
        const x = spot.x;
        if (x === undefined)
            return;
        run(() => {
            const q = rules.computeLayout(i)[j]!, bw = rules.widths()[i]!, w = q.w, mxx = bw - w, copy = { ...it, w, y: spot.y };
            delete copy.ax;
            delete copy.x;
            if (x < .01) {
                copy.ax = 'l';
            }
            else if (x > mxx - .01) {
                copy.ax = 'r';
            }
            else {
                copy.x = x;
            }
            a.splice(j + 1, 0, copy);
            if (!rules.sectionLayoutValid(i)) {
                a.splice(j + 1, 1);
                effects.report('The duplicate would overlap an item or divider');
                return;
            }
            getDesign().item = j + 1;
            effects.report('Item duplicated beside the original');
        });
    }
    function deleteItem(i: number = getDesign().sel, j: number = getDesign().item) {
        const a = getDesign().secs[i]!;
        if (!a || !a[j]) {
            return;
        }
        const name = itemName(a[j]);
        run(() => {
            a.splice(j, 1);
            getDesign().item = -1;
        });
        effects.closeInspector();
        effects.report(name + ' removed', { label: 'Undo', fn: effects.requestUndo });
    }
    function removeTop() {
        const a = getDesign().secs[getDesign().sel]!;
        if (a && a.length) {
            deleteItem(getDesign().sel, getDesign().item >= 0 ? getDesign().item : a.length - 1);
        }
    }
    function setItemH(h: number) {
        const edit = Number.isFinite(h) ? heightEdit(rules, getDesign().secs[getDesign().sel]!, getDesign().sel, getDesign().item, h) : null;
        if (!edit || !applyItemEdgeSize(edit.session, edit.target)) return;
        effects.milestone('tune');
        if (edit.stopped) effects.report(edit.stopped);
    }
    function setItemW(x: number) {
        const it = getDesign().secs[getDesign().sel]![getDesign().item]!;
        if (!it || !Number.isFinite(x)) {
            return;
        }
        const bw = rules.widths()[getDesign().sel]!, mn = rules.itemMinW(it);
        x = Math.max(mn, Math.min(bw, Math.round(x * 10) / 10));
        const oldW = it.w;
        if (x >= bw - .05) {
            delete it.w;
        }
        else {
            it.w = x;
        }
        if (!rules.sectionFits(getDesign().sel)) {
            if (oldW === undefined) {
                delete it.w;
            }
            else {
                it.w = oldW;
            }
            effects.report('Not enough height under the top for items to stack at this width');
            return;
        }
        getDesign().proposal = null;
        effects.milestone('tune');
        effects.changed();
    }
    function editItem(i: number, j: number, edit: ItemEdit) {
        const it = getDesign().secs[i]!?.[j]!;
        if (!it) return false;
        if (edit.kind) {
            const drawerStock = resolveDrawerStockForFitting(getDesign(), edit.kind, limits, materials());
            if (drawerStock.ok === false) { if (drawerStock.message) effects.report(drawerStock.message); return false; }
            const m = MODS[edit.kind], f = it.h + rules.itemFreeAbove(i, j), mn = rules.effectiveMin(edit.kind), nh = Math.min(rules.usualHeight(edit.kind), f);
            if (nh < mn || !rules.itemFeasible(edit.kind, rules.itemGeom(i, j)!.w)) {
                if (nh < mn && rules.itemFeasible(edit.kind, rules.widths()[i]!) && rules.splitFor(edit.kind)) return false;
                const why = rules.fitShortfall(edit.kind, rules.itemGeom(i, j)!.w, f) as FitShortfall;
                effects.report(why?.what === 'limits' ? fitRefusal(edit.kind, why) : m.n + ' does not fit the space or clearance, around the current items');
                return false;
            }
            run(() => {
                if (drawerStock.state !== getDesign()) Object.assign(getDesign(), { materials: drawerStock.state.materials, construction: drawerStock.state.construction });
                Object.assign(it, rules.newItem(edit.kind, nh));
                if (it.w && it.w < rules.itemMinW(it)) delete it.w;
                it.front = !!rules.newItem(edit.kind, nh).front;
            });
            return true;
        }
        if (edit.tiers !== undefined && cargoTiersProblem(it, edit.tiers)) { effects.report(cargoTiersProblem(it, edit.tiers)!); return false; }
        let accepted = true;
        run(() => {
            const original = { ...it };
            if (edit.fullWidth) {
                delete it.w;
                delete it.x;
                delete it.ax;
            }
            if (edit.align !== undefined) {
                delete it.x;
                if (edit.align === 'c') {
                    delete it.ax;
                }
                else {
                    it.ax = edit.align;
                }
            }
            if ((edit.fullWidth || edit.align !== undefined) && !rules.sectionLayoutValid(i)) {
                Object.keys(it).forEach(k => delete it[k as keyof EditorItem]);
                Object.assign(it, original);
                accepted = false;
                effects.report(edit.fullWidth ? 'Full width would overlap an item or divider' : 'This alignment would overlap an item or divider');
                return;
            }
            if (edit.fullWidth || edit.align !== undefined || edit.stretch) {
                effects.milestone('tune');
            }
            if (edit.finish !== undefined) { it.f = edit.finish || null; if (edit.finish) effects.milestone('paint'); }
            if (edit.decor !== undefined) { if (edit.decor) { it.decor = edit.decor; effects.milestone('paint'); } else delete it.decor; }
            if (edit.stretch) {
                it.h = Math.min(rules.effectiveMax(it.k), it.h + rules.itemFreeAbove(i, j));
            }
            if (edit.purpose !== undefined) {
                it.purpose = edit.purpose;
            }
            if (edit.hinge !== undefined) {
                // A fitting's hung front (a corner's door, a fridge's) hinges as its opening says (fitting-fronts.ts).
                if (hangsItsFront(it.k)) { delete it.hinge; setFittingHinge(getDesign(), i, j, edit.hinge); }
                else if (edit.hinge === null) delete it.hinge;
                else it.hinge = edit.hinge;
                effects.milestone('tune');
            }
            if (edit.tiers !== undefined) it.tiers = edit.tiers;
            if (edit.basketStyle !== undefined) it.basketStyle = edit.basketStyle;
            if (edit.cargoMount !== undefined) it.cargoMount = edit.cargoMount;
            const trayLaid = edit.tray !== undefined && layShoeTray(it, edit.tray);
            if (edit.tiers !== undefined || edit.basketStyle !== undefined || edit.cargoMount !== undefined || trayLaid) effects.milestone('tune');
        });
        return accepted;
    }
    function clearSection(i: number) {
        run(() => {
            getDesign().secs[i] = [];
            getDesign().dividers = (getDesign().dividers || []).filter(d => d.i !== i);
            getDesign().space = null;
        });
    }
    function applyMove(plan: ItemMovePlan) {
        if (!plan?.valid || plan.unchanged) {
            return false;
        }
        effects.checkpoint();
        Object.assign(getDesign(), rules.carryOnMove(plan)); // What stands on the fitting goes with it.
        getDesign().sel = plan.to;
        getDesign().item = plan.index;
        getDesign().proposal = null;
        effects.changed();
        return true;
    }
    function restoreSection(i: number, items: EditorItem[]) {
        getDesign().secs[i] = structuredClone(items);
        effects.changed(true);
    }
    /** The selection kept true to the piece: a bay it has, and in it a fitting that is a thing (chosen-part.ts). */
    function normalizeSelection(boardChosen = false) {
        const state = getDesign(), mn = rules.maxN();
        if (state.n > mn) {
            state.n = mn;
        }
        if (state.sel >= state.n) {
            state.sel = state.n - 1;
        }
        state.item = settledItem(state.secs[state.sel]!, state.item, boardChosen);
    }
    return { applyItemEdgeSize, setItemClearance, addPossessionShelf, addMod, addMod0, duplicateItem, deleteItem, removeTop, setItemH, setItemW, editItem, clearSection, applyMove, restoreSection, normalizeSelection };
}
