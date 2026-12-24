import { SHELF_POSSESSIONS, shelfFits, unitsOnShelf } from '../../design/domain/wardrobe/possessions';
import { MODS, ADD_ORDER } from '../../furniture/domain/wardrobe/catalog.js';
import { interiorFloorOf, wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { fitting } from '../../design/domain/wardrobe/fittings';
import { frontRailNeeds, railDropOf, railFacesFront } from '../../furniture/domain/wardrobe/interior-values';
import { isKitchen } from '../../design/domain/furniture/furniture-traits';
import { piecePreset } from '../../furniture/domain/piece-presets';
import { createKitchenSuggestions } from '../../furniture/presentation/kitchen-suggestions';
import { fittingScore, sizeNeeded, spaceDescription, suggestedSpace, whyItDoesNotFit } from '../../furniture/presentation/suggestion-scores';
import { addKinds } from '../../furniture/domain/fitting-fit';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** A card of Add item: a fitting (`k` its kind), the Divider, or a possession that stands on a shelf (`k` and `possession` its key).
 * `o` is its place before ranking, `s` its score (the higher is suggested first), `why` its reason, `hint` what it needs or what is
 * wrong there, `warn` that it would be out of reach. `more` marks a card under More; `label` is what a kitchen unit calls it.
 * @typedef {{ k: string, o: number, fit: boolean, s: number, why: string, hint: string, warn: boolean, more?: boolean,
 *   possession?: string, label?: string }} SuggestionCard */
/** The wardrobe rules the cards ask.
 * @typedef {Pick<ReturnType<typeof import('../../furniture/domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>,
 *   'spaceAt' | 'edgeGap' | 'effectiveMin' | 'itemFeasible' | 'fitShortfall' | 'sectionSpaceMeasurements' | 'spaceSpan'>} SuggestionRules */
/** The space the cards are asked for: the piece it is in, the piece's rules, the space as they measured it (`measured`) and
 * as the scores ask about it (`space`).
 * @typedef {object} AskedSpace
 * @property {import('../../editing/application/projects/editor-scene').WorkedPiece['state']} design
 * @property {number} bay
 * @property {SuggestionRules} rules
 * @property {ReturnType<SuggestionRules['sectionSpaceMeasurements']>} measured
 * @property {import('../../furniture/presentation/suggestion-scores').SuggestedSpace} space */
/** Whether fitting `k` goes in the space at its least height: in the space itself, or in a gap at the side of the bay. A rail
 * that faces the front here (`front`) needs its own width.
 * @param {AskedSpace} asked @param {import('../../design/domain/wardrobe/fittings').FittingKind} k @param {boolean} front @param {number} least */
function fitsSpace({ bay, rules, measured }, k, front, least) {
    return rules.itemFeasible(k, measured.w)
        && ((least <= measured.h + .01 && !!rules.spaceSpan(bay, measured, least, front ? frontRailNeeds().width : MODS[k].w)) || !!rules.edgeGap(bay, k));
}
/** What fitting `k`'s card says of the space: its score there and why, or what it needs. `front`: its rail faces the front here.
 * @param {AskedSpace} asked @param {import('../../design/domain/wardrobe/fittings').FittingKind} k @param {boolean} front */
function fittingCard(asked, k, front) {
    const { design, rules, measured, space } = asked, least = rules.effectiveMin(k);
    if (!fitsSpace(asked, k, front, least)) {
        return { fit: false, s: 0, why: '', hint: whyItDoesNotFit(rules.fitShortfall(k, measured.w, Infinity), least), warn: false };
    }
    // A rail hangs the piece's rail drop under the top of its space (interior-values.ts): it must be within reach.
    const { s, why, warn } = fittingScore(k, space, least, railDropOf(design), design.profile);
    return { fit: true, s, why, hint: warn ? 'Out of reach' : '', warn };
}
/** What the Divider's card says of the space: a board `board` thick up the middle leaves 25 cm on each side, or the space is too narrow.
 * @param {AskedSpace['space']} space @param {number} board */
function dividerCard({ width, height, high }, board) {
    const fit = (width - board) / 2 >= 25;
    return { fit, s: (width >= 100 ? 45 : 30) + (height >= 100 ? 8 : 0) - (high ? 15 : 0), why: 'Splits this space side by side', hint: fit ? '' : 'Space too narrow', warn: false };
}
/** What the card of a possession that stands on a shelf says of the space: how well a shelf for it does there, or the shelf it needs.
 * @param {AskedSpace['space']} space @param {(typeof SHELF_POSSESSIONS)[number]} possession */
function possessionCard({ width, height, high }, { holder, menu }) {
    const fit = shelfFits(holder, width, height);
    const hint = fit ? '' : unitsOnShelf(holder, width) < 1 ? sizeNeeded(holder.pitch + holder.margin, 'width') : sizeNeeded(holder.height, 'height');
    return { fit, s: menu.score + (height >= 60 ? 6 : 0) - (high ? 15 : 0), why: menu.why, hint, warn: false };
}
/** Add item menu content for the selected space: which fittings fit, ranked, with the reason and the
 * hint shown on each card, and a one-line description of the space. This is presentation copy; the
 * sizing rules it asks come from the wardrobe rules (furniture/domain/geometry/wardrobe-rules).
 * @param {() => import('../../editing/application/projects/editor-scene').WorkedPiece} worked The piece, with the space chosen in it.
 * @param {SuggestionRules} rules
 * @param {(kind: string) => boolean} offersFitting Whether the business offers a fitting (`FurnitureOffer.offersFitting`).
 * @param {import('../../catalogue/domain/studio-context').StudioContext} studioCtx The studio's items, by id.
 * @param {() => boolean} [open] Whether the piece's fronts are open, so what is behind its doors is in reach. */
export function createAddSuggestions(studioCtx, worked, rules, offersFitting, open = () => false) {
    requireStudioCtx(studioCtx, 'createAddSuggestions');
    const { kitchenSuggestions } = createKitchenSuggestions({ studioCtx });
    /** The cards for what suits the piece (`more` false), or for every other kind that fits it, under More (fitting-fit.ts,
     * D4).
     * @param {boolean} [more] @returns {{ list: SuggestionCard[], intent: string }} */
    function suggestions(more = false) {
        // A kitchen unit offers kitchen fittings, ranked by the registry.
        const { state: design, chosen: { bay, space: at } } = worked();
        if (isKitchen(design)) return kitchenSuggestions(design, { bay, space: at }, rules, offersFitting, more);
        const preset = piecePreset(studioCtx, design.piecePreset), measured = rules.sectionSpaceMeasurements(bay, at);
        const space = suggestedSpace(measured, interiorFloorOf(studioCtx, design), design.profile), asked = { design, bay, rules, measured, space };
        // What suits the piece, or what else fits it under More (fitting-fit.ts, D4).
        const kinds = addKinds(studioCtx, design).filter(a => offersFitting(a.kind) && a.more === more).map(a => a.kind);
        /** @type {SuggestionCard[]} */
        const list = kinds.map((k, o) => ({ k, o, ...fittingCard(asked, k, railFacesFront(studioCtx, design, k)), ...(more ? { more } : {}) }));
        if (more) return { list, intent: '' };
        // The Divider is a board, not a fitting: it stays with what suits.
        list.push({ k: 'divider', o: kinds.length, ...dividerCard(space, wardrobePanelThickness(studioCtx, design)) });
        // Possessions that stand on a shelf (handbags...): suggested where a shelf can hold them, ranked with the shelves.
        // Each stands on a shelf, so only where shelves are offered.
        SHELF_POSSESSIONS.filter(p => (!preset || p.key in preset.holds) && offersFitting('shelf'))
            .forEach((p, n) => { list.push({ k: p.key, possession: p.key, o: ADD_ORDER.length + 1 + n, ...possessionCard(space, p) }); });
        return { list, intent: preset ? '<b>' + preset.name + '</b>' : spaceDescription(space) };
    }
    return {
        /** Add item's cards for what suits the piece. */
        addSuggestions: () => suggestions(false),
        /** More's cards: every other kind that fits the piece. */
        moreSuggestions: () => suggestions(true).list,
    };
}
/** The menu group a card belongs to (fittings registry, `menu.group`): what is no fitting is a shelf board, or stands on one.
 * @param {string} k @returns {import('../../design/domain/wardrobe/fittings').MenuGroup} */
export const menuGroup = k => fitting(k)?.menu?.group ?? 'shelves';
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
