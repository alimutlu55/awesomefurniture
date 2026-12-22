import { SHELF_POSSESSIONS, shelfFits, unitsOnShelf } from '../../domain/wardrobe/possessions';
import { MODS, ADD_ORDER } from '../../domain/wardrobe/catalog.js';
import { interiorFloorOf, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { fitting, hasTrait } from '../../domain/wardrobe/fittings';
import { frontRailNeeds, railDropOf, railFacesFront } from '../../domain/wardrobe/interior-values';
import { isKitchen } from '../../domain/furniture/furniture';
import { piecePreset } from '../../domain/furniture/piece-presets';
import { drawerTopOf } from '../../domain/ergonomics/piece-users';
import { createKitchenSuggestions } from './kitchen-suggestions';
import { addKinds } from '../../domain/furniture/fitting-fit';
import { measureNumber, unitSuffix } from './editor-format.js';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
/** Add item menu content for the selected space: which fittings fit, ranked, with the reason and the
 * hint shown on each card, and a one-line description of the space. This is presentation copy; the
 * sizing rules it asks come from the wardrobe rules (domain/geometry/wardrobe-rules).
 * @param {import('../../domain/geometry/wardrobe-rules/context.js').GeometryContext['getDesign']} getDesign
 * @param {Pick<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'chosenSpace' | 'edgeGap' | 'effectiveMin' | 'itemFeasible' | 'fitShortfall' | 'sectionSpaceMeasurements' | 'spaceSpan'>} rules
 * @param {(kind: string) => boolean} offersFitting Whether the business offers a fitting (`FurnitureOffer.offersFitting`).
 * @param {import('../../domain/catalog/studio-context').StudioContext} studioCtx The studio's items, by id.
 * @param {() => boolean} [open] Whether the piece's fronts are open, so what is behind its doors is in reach. */
export function createAddSuggestions(studioCtx, getDesign, rules, offersFitting, open = () => false) {
    requireStudioCtx(studioCtx, 'createAddSuggestions');
    const { kitchenSuggestions } = createKitchenSuggestions({ studioCtx });
    const { edgeGap, effectiveMin, itemFeasible, fitShortfall, sectionSpaceMeasurements, spaceSpan } = rules;
    /** The cards for what suits the piece (`more` false), or for every other kind that fits it, under More (fitting-fit.ts,
     * D4). @param {boolean} [more] */
    function suggestions(more = false) {
        // A kitchen unit offers kitchen fittings, ranked by the registry.
        const design = getDesign();
        if (isKitchen(design)) return kitchenSuggestions(design, rules, offersFitting, more);
        // A rail hangs the piece's rail drop under the top of its space (interior-values.ts): it must be within reach.
        const railDrop = railDropOf(design);
        const preset = piecePreset(studioCtx, design.piecePreset);
        const sp = sectionSpaceMeasurements(getDesign().sel), w = sp.w, H = sp.h, b = sp.y0, t = sp.y1, reach = getDesign().profile.reach, dMax = drawerTopOf(design) ?? (getDesign().profile.accessible ? 105 : Math.max(100, Math.min(135, Math.round(reach * .7)))), onFloor = b - interiorFloorOf(studioCtx, design) <= 1, high = b >= reach - 1, above = Math.max(0, t - Math.max(b, reach)), eng = !!getDesign().profile.engaged, need = { short: 'short', long: 'long', pants: 'pants', folded: 'folded', drawer: 'folded', shoe: 'shoes', sdrawer: 'small' }, list = [];
        // What suits the piece, or what else fits it under More (fitting-fit.ts, D4). The Divider is a board, not a fitting:
        // it stays with what suits.
        const kinds = addKinds(studioCtx, design).filter(a => offersFitting(a.kind) && a.more === more).map(a => /** @type {string} */ (a.kind));
        [...kinds, ...(more ? [] : ['divider'])].forEach((k, o) => {
            let fit = true, s = 0, why = '', hint = '', warn = false;
            if (k === 'divider') {
                fit = (w - wardrobePanelThickness(studioCtx, design)) / 2 >= 25;
                s = (w >= 100 ? 45 : 30) + (H >= 100 ? 8 : 0) - (high ? 15 : 0);
                why = 'Splits this space side by side';
                if (!fit) {
                    hint = 'Space too narrow';
                }
            }
            else {
                const m = MODS[k], mn = effectiveMin(k), front = railFacesFront(studioCtx, design, k);
                fit = itemFeasible(k, w) && ((mn <= H + .01 && !!spaceSpan(getDesign().sel, sp, mn, front ? frontRailNeeds().width : m.w)) || !!edgeGap(k));
                if (!fit) {
                    const needs = (cm, what) => 'Needs ' + measureNumber(cm) + unitSuffix() + ' ' + what;
                    const short = fitShortfall(k, w, Infinity);
                    hint = short?.what === 'off' ? 'Pull-down is off' : short?.what === 'width' || short?.what === 'depth' ? needs(short.need, short.what)
                        : short?.what === 'wide' ? 'Up to ' + measureNumber(short.need) + unitSuffix() + ' wide'
                        : short?.what === 'limits' ? needs(mn, 'height, above this piece\'s highest') : needs(mn, 'height');
                }
                else {
                    const top = b + mn, ok = k === 'seasonal' || k === 'shelf' || k === 'void' ? true : hasTrait(k, 'fixedRail') ? top - railDrop <= reach + .03 : k === 'lift' ? top - railDrop - 65 <= reach + .03 : hasTrait(k, 'drawerBox') ? top <= Math.min(reach, dMax) + .03 : top <= reach + .03;
                    switch (k) {
                        case 'seasonal':
                            s = high ? 100 : above >= 34 ? (b >= reach - 60 ? 70 : 50) : b >= reach - 40 ? 25 : -10;
                            why = 'Occasional items belong above your reach';
                            break;
                        case 'shelf':
                            s = 40 + (high ? 25 : 0) + (above >= 34 ? 10 : 0) + (H >= 150 ? 10 : 0);
                            why = 'Flexible shelf';
                            break;
                        case 'short':
                            s = 55 + (H >= 100 ? 20 : 0) + (b >= 30 && b <= 130 ? 5 : 0);
                            why = 'Daily hanging';
                            break;
                        case 'long':
                            s = 40 + (onFloor ? 25 : b <= 50 ? 10 : -30) + (H >= 170 ? 5 : 0);
                            why = 'Long garments need floor-length hanging';
                            break;
                        case 'lift':
                            s = top - 6 > reach ? 50 : 10;
                            why = 'Brings a high rail down to reach';
                            break;
                        case 'pants':
                            s = 45 + (b <= 60 ? 20 : -10);
                            why = 'Trousers hang best low to mid';
                            break;
                        case 'shoe':
                            s = (onFloor ? 75 : b < 30 ? 55 : b < 60 ? 20 : -30) - (H >= 130 ? 25 : 0) + (H <= 60 ? 10 : 0);
                            why = 'Shoes sit best at floor level';
                            break;
                        case 'drawer':
                            s = 50 + (b >= 20 && b <= 90 ? 20 : 0) + (H <= 45 ? 15 : 0) - (b > 100 ? 20 : 0) - (H >= 130 ? 5 : 0);
                            why = 'Drawers keep folded clothes easy to reach';
                            break;
                        case 'sdrawer':
                            s = 30 + (b >= 60 && b <= 110 ? 25 : 0);
                            why = 'Small items sit best at hand height';
                            break;
                        case 'basket':
                            s = 35 + (onFloor ? 20 : b < 60 ? 10 : 0);
                            why = 'Low pull-out for laundry or bulky items';
                            break;
                        case 'folded':
                            s = 48 + (b >= 60 && b <= 150 ? 18 : 0) + (H <= 45 ? 10 : 0) - (H >= 140 ? 15 : 0);
                            why = 'Folded clothes work best at chest height';
                            break;
                    }
                    if (!ok) {
                        s -= 45;
                        warn = true;
                        why = 'Out of easy reach here';
                    }
                    const nk = need[k];
                    if (eng && nk) {
                        s += getDesign().profile.needs[nk] > 0 ? 8 : -8;
                    }
                    if (eng && k === 'seasonal' && getDesign().profile.upper === 'none') {
                        s -= 30;
                    }
                    hint = warn ? 'Out of reach' : '';
                }
            }
            list.push({ k, o, fit, s, why, hint, warn, ...(more ? { more } : {}) });
        });
        if (more) return { list, intent: '' };
        const intent = high ? '<b>High space</b>, above your ' + measureNumber(reach) + unitSuffix() + ' reach. Best for seasonal boxes and occasional storage.'
            : onFloor && H >= 130 ? '<b>Full-height space.</b> Good for hanging, long garments and pull-outs.'
                : above >= 34 ? '<b>Reaches above your ' + measureNumber(reach) + unitSuffix() + ' line.</b> Keep daily items below it and boxes on top.'
                    : onFloor && H <= 60 ? '<b>Low space at floor level.</b> Good for shoes, drawers and folded clothes.'
                        : H >= 100 ? '<b>Roomy space within reach.</b> Good for hanging and everyday storage.'
                            : b >= 100 ? '<b>Upper shelf zone.</b> Good for folded clothes and light storage.'
                                : '<b>Compact space.</b> Good for drawers, shelves and folded clothes.';
        // Possessions that stand on a shelf (handbags...): suggested where a shelf can hold them, ranked with the shelves.
        // Each stands on a shelf, so only where shelves are offered.
        SHELF_POSSESSIONS.filter(p => (!preset || p.key in preset.holds) && offersFitting('shelf')).forEach((p, n) => {
            const fits = shelfFits(p.holder, w, H), minWidth = p.holder.pitch + p.holder.margin;
            list.push({ k: p.key, possession: p.key, o: ADD_ORDER.length + 1 + n, fit: fits, s: p.menu.score + (H >= 60 ? 6 : 0) - (high ? 15 : 0), why: p.menu.why, hint: fits ? '' : unitsOnShelf(p.holder, w) < 1 ? 'Needs ' + measureNumber(minWidth) + unitSuffix() + ' width' : 'Needs ' + measureNumber(p.holder.height) + unitSuffix() + ' height', warn: false });
        });
        return { list, intent: preset ? '<b>' + preset.name + '</b>' : intent };
    }
    return {
        /** Add item's cards for what suits the piece. */
        addSuggestions: () => suggestions(false),
        /** More's cards: every other kind that fits the piece. */
        moreSuggestions: () => suggestions(true).list,
    };
}
/** The menu group a card belongs to (fittings registry, `menu.group`); shelf possessions and anything else are storage. */
export const menuGroup = k => k === 'divider' ? 'shelves' : fitting(k)?.menu?.group ?? 'storage';
/** The phone sheet's order for the selected space: what fits first, then what suits this zone best (the same
 * ranking as Suggested for this space), the registry's phone rank breaking ties.
 * @template {{ k: string, o: number, fit: boolean, s: number }} T @param {T[]} list @returns {T[]} */
export function orderForSpace(list) {
    const rank = k => fitting(k)?.menu?.mobileRank ?? 4;
    return list.slice().sort((a, c) => (Number(c.fit) - Number(a.fit)) || c.s - a.s || rank(a.k) - rank(c.k) || a.o - c.o);
}
/** Category pills in the order of their best product for this space; a category with nothing that fits goes last.
 * @param {{ k: string, fit: boolean }[]} ordered from orderForSpace @param {string[]} keys @returns {string[]} */
export function categoriesForSpace(ordered, keys) {
    const firstAt = key => { const at = ordered.findIndex(x => x.fit && menuGroup(x.k) === key); return at < 0 ? ordered.length : at; };
    return keys.slice().sort((a, c) => firstAt(a) - firstAt(c));
}
