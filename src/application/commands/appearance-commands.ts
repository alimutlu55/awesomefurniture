import { stocksOf } from '../../domain/materials/material-stocks';
import { clearFittingHinges } from '../../domain/kitchen/fitting-fronts';
import { offeredItem, offeredItems, type ItemOffer } from '../../domain/catalog/offered-item';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import { materialItemIds, paletteMaterials } from '../../domain/catalog/material-items';
import type { CollectionKey } from '../../domain/catalog/collections-section';
import { applyBoardMaterial } from '../../domain/make/board-stock-selection';
import { unlistedThickness } from '../../domain/make/unlisted-thickness';
import { boxesOwnBoard, boxesStayIn } from '../../domain/make/drawer-stock';
import { withBacking } from '../../domain/make/backing-stock';
import { hasCarcass, hasDrawers, hasStockBackedRole, isStockBacked } from '../../domain/make/board-values';
import { ownsFront } from '../../domain/wardrobe/fittings';
import {
  assertDecorZone, defaultMaterials, resolveMaterials, withHandleFinish, withAccessoryFinish, withHandle,
  type ConfiguredMaterialsState, type HandleFinish, type AccessoryFinish,
} from '../../domain/materials/configured-materials';
import { getDecor, type TargetZone } from '../../domain/materials/decor-catalog';
import { designerPalettes } from '../../domain/materials/designer-palettes';
import { type HandleSize } from '../../domain/wardrobe/handles';
import { doorsEverywhere } from '../../domain/wardrobe/door-shaping';
import { sectionWidths } from '../../domain/wardrobe/shape/wardrobe-shape';
import type { EditorState } from '../projects/editor-scene';
import type { EditorProfile } from '../../domain/wardrobe/editor-design';
import { boundedProfile } from '../../domain/wardrobe/profile-limits';
import { createBoardFinishes } from './board-finish-command';
import { createStockLimits } from './stock-limits';
import { pieceUser } from '../../domain/ergonomics/piece-users';
import type { StudioContext } from '../../domain/catalog/studio-context';
type Ports = {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    getDesign(): import('../projects/editor-scene').EditorState;
    effects: Pick<Required<import('./command-effects').CommandEffects>, 'checkpoint' | 'changed' | 'announce'> & { report?: (message: string) => void };
    run(fn: () => void): void;
    /** What the business offers: a decor, palette decor, handle, handle finish or accessory finish it does not offer is
     * refused (B68). */
    items: ItemOffer;
    /** What the business allows each setting to be (B69): a material choice that changes a stock thickness keeps to it
     * (B77). */
    limits: Pick<ParameterLimits, 'refusal'>;
};
export function createAppearanceCommands({ getDesign, effects, run, items, limits, studioCtx }: Ports) {
    /** False, with the reason said, when the business does not offer `id` (offeredItem). */
    const { stockLimitRefusal } = createStockLimits({ studioCtx });
    const { resolveCabinetBoardDecor } = createBoardFinishes({ studioCtx });
    const offers = (collection: CollectionKey, id: string) => {
        const offer = offeredItem(items, collection, id);
        if (offer.ok === false) effects.report?.(offer.message);
        return offer.ok;
    };
    /** False, with the reason said, when the business does not offer an item a whole materials state would write
     * (its decors, handle, finishes and the front style it means: `materialItemIds`). */
    const offersAll = (materials: Parameters<typeof materialItemIds>[0]) => {
        const offer = offeredItems(items, materialItemIds(materials, getDesign()));
        if (offer.ok === false) effects.report?.(offer.message);
        return offer.ok;
    };
    function setWardrobeReach(value: number) {
        if (!Number.isFinite(value) || pieceUser(getDesign())) {
            return false;
        }
        const next = Math.max(140, Math.min(210, Math.round(value)));
        if (getDesign().profile.reach === next && (getDesign().reachLine ?? getDesign().profile.engaged)) {
            return false;
        }
        effects.checkpoint();
        getDesign().profile.reach = getDesign().profile.reachStd = next;
        getDesign().reachLine = true;
        getDesign().proposal = null;
        effects.changed(true);
        return true;
    }
    /** Whatever the caller sends, the profile keeps counts and heights a person can own and reach. */
    function setPreferences(profile: EditorProfile) {
        effects.checkpoint();
        getDesign().profile = boundedProfile(profile, getDesign().profile);
        effects.changed();
    }
    /** A legacy finish (Oak, White...) as its decors, handle and fittings' finishes: refused when the business does not
     * offer one of them. */
    function setFinish(finish: EditorState['fin']) {
        const materials = defaultMaterials(finish), boxes = boxesStayIn(studioCtx, getDesign(), materials.carcassDecorId);
        if (!offersAll(materials)) return false;
        run(() => { getDesign().fin = finish; getDesign().materials = { ...materials, ...(boxes ? { drawerDecorId: boxes } : {}) }; });
        return true;
    }
    /** Puts a finish on the piece in one undo step, and says so when it has boards in a thickness that finish is not
     * listed in: the finish is taken, the person knows to ask. */
    function putFinish(next: Partial<EditorState>) {
        const design = getDesign(), unlisted = unlistedThickness(studioCtx, design, { ...design, ...next });
        run(() => { Object.assign(getDesign(), next); });
        if (unlisted) effects.announce(unlisted);
    }
    const offeredMaterials = () => items.offered('materials').map(entry => entry.item);
    function setDecor(zone: TargetZone, id: string) {
        assertDecorZone(studioCtx, id, zone);
        const result = resolveCabinetBoardDecor(getDesign(), zone, id, items, limits);
        if (result.ok === false) { if (result.message) effects.report?.(result.message); return false; }
        putFinish(result.state);
        return true;
    }
    /** A finish on one part leaves the other visible parts alone. */
    function setOwnDecor(zone: TargetZone, id: string) {
        assertDecorZone(studioCtx, id, zone);
        const design = getDesign();
        const result = resolveCabinetBoardDecor(design, zone, id, items, limits, { own: true });
        if (result.ok === false) { if (result.message) effects.report?.(result.message); return false; }
        let next = result.state;
        // An open cabinet only offers Inside. Keep its future doors in that finish unless a separate
        // front finish already exists. Validate the door stock before saving both in one undo step.
        const before = resolveMaterials(design);
        if (zone === 'carcass' && design.doors === 'none' && hasCarcass(design) && !hasDrawers(design)
            && before.frontDecorId === before.carcassDecorId
            && !design.secs.slice(0, design.n).some(bay => bay.some(it => ownsFront(it.k)))) {
            const front = resolveCabinetBoardDecor(next, 'fronts', resolveMaterials(next).carcassDecorId, items, limits, { own: true });
            if (front.ok) {
                next = front.state;
                next.materials = { ...resolveMaterials(next), linkedDecors: before.linkedDecors };
            }
        }
        if (JSON.stringify(next.materials) === JSON.stringify(design.materials)
            && JSON.stringify(next.construction) === JSON.stringify(design.construction)
            && next.doors === design.doors) return false;
        putFinish(next);
        return true;
    }
    /** Resolve all cabinet boards before committing. Keep countertop, hardware, individual part overrides and drawer boxes in a
     * board of their own (plywood). `fronts`: the fronts in a finish of their own (a style's, piece-styles.ts), or null to leave
     * them as they are. */
    function finishCabinet(id: string, fronts: string | null = id) {
        const design = getDesign(), original = resolveMaterials(design), offered = offeredMaterials();
        let candidate = design;
        const zones: TargetZone[] = fronts === null ? ['carcass'] : ['carcass', 'fronts'];
        if (original.drawerDecorId && !boxesOwnBoard(studioCtx, design)) zones.push('drawers');
        if (original.backingDecorId) zones.push('backing');
        for (const zone of zones) {
            const wanted = zone === 'fronts' ? fronts! : id, choices = stocksOf(offered, wanted, zone);
            const current = zone === 'backing' ? original.backingDecorId : zone === 'drawers' ? original.drawerDecorId : wanted;
            const mm = current && getDecor(studioCtx, current).thicknessMm;
            const sku = choices.find(s => s.id === wanted && s.thicknessMm === mm) ?? choices.find(s => s.thicknessMm === mm);
            if (!sku) { effects.report?.('No matching board is available for '+zone+'.'); return false; }
            const result = resolveCabinetBoardDecor(candidate, zone, sku.id, items, limits, { own: true });
            if (result.ok === false) { if (result.message) effects.report?.(result.message); return false; }
            candidate = result.state;
        }
        if (JSON.stringify(candidate) !== JSON.stringify(design)) putFinish(candidate);
        return true;
    }
    function applyDesignerPalette(id: string) {
        const palette = designerPalettes.find(p => p.id === id);
        if (!palette) return false;
        const design = getDesign();
        const own = paletteMaterials(palette, design), boxes = boxesStayIn(studioCtx, design, own.drawerDecorId ?? own.carcassDecorId);
        if (!offersAll(own)) return false;
        const combined = { ...own, ...(boxes ? { drawerDecorId: boxes } : {}) };
        const zoneEntries: readonly [TargetZone, string | undefined][] = [
            ['carcass', combined.carcassDecorId],
            ['drawers', boxes ? undefined : combined.drawerDecorId ?? (hasStockBackedRole(design, 'drawer') ? combined.carcassDecorId : undefined)],
            ['fronts', combined.frontDecorId],
            ['backing', combined.backingDecorId],
            ...(design.product === 'kitchen' ? [
                ['worktop', combined.worktopDecorId] as [TargetZone, string | undefined],
                ['backsplash', combined.backsplashDecorId] as [TargetZone, string | undefined],
            ] : []),
        ];
        const offered = offeredMaterials();
        /** The palette's backing, with its drawer bottom stock among the offered materials (B72). */
        const backed = (materials: ConfiguredMaterialsState, backingId: string | undefined) => backingId
            ? withBacking(materials, offered.find(item => item.id === backingId) ?? getDecor(studioCtx, backingId), offered) : materials;
        if (isStockBacked(design)) {
            let candidate: EditorState = { ...design, materials: { ...resolveMaterials(design), linkedDecors: false } };
            for (const [zone, decorId] of zoneEntries) {
                if (!decorId) continue;
                const result = applyBoardMaterial(studioCtx, candidate, zone, decorId, offered);
                if (result.ok === false) { effects.report?.(result.message); return false; }
                candidate = result.value;
            }
            const resolved = candidate.materials!;
            const nextMaterials = backed({
                ...combined,
                carcassDecorId: resolved.carcassDecorId,
                frontDecorId: resolved.frontDecorId,
                ...(resolved.shelfDecorId ? { shelfDecorId: resolved.shelfDecorId } : {}),
                ...(combined.drawerDecorId || hasStockBackedRole(design, 'drawer')
                    ? { drawerDecorId: resolved.drawerDecorId } : {}),
                ...(combined.worktopDecorId ? { worktopDecorId: resolved.worktopDecorId } : {}),
                ...(combined.backsplashDecorId ? { backsplashDecorId: resolved.backsplashDecorId } : {}),
                // Glass fronts are slab: the stock selection's profile when it set one (as setDecor keeps it).
                ...(resolved.frontProfile !== resolveMaterials(design).frontProfile ? { frontProfile: resolved.frontProfile } : {}),
                linkedDecors: !!combined.linkedDecors && resolved.carcassDecorId === resolved.frontDecorId,
            }, combined.backingDecorId ? resolved.backingDecorId : undefined);
            // Stock-backed fronts are cut at their material's thickness (D4): the thickness the stock selection chose.
            return dress(design, {
                materials: nextMaterials, secs: candidate.secs, dividers: candidate.dividers,
                ...(candidate.construction ? { construction: candidate.construction } : {}),
                ...(candidate.frontThickness !== design.frontThickness ? { frontThickness: candidate.frontThickness } : {}),
            });
        }
        return dress(design, { materials: backed(combined, combined.backingDecorId) });
    }
    /** A palette's result written whole, once the business allows every stock thickness it changes (B77): a refused
     * palette changes nothing and says one message. It dresses the doors a piece has; it never hangs doors where the
     * person put none. */
    function dress(design: EditorState, changes: Pick<EditorState, 'materials'> & Partial<Pick<EditorState, 'secs' | 'dividers' | 'construction' | 'frontThickness'>>) {
        const doors = design.product !== 'kitchen' && design.doors !== 'none'
            ? { doors: getDecor(studioCtx, changes.materials!.frontDecorId).category === 'glass_mirror' ? 'glass' as const : 'hinged' as const } : {};
        const next = { ...changes, ...doors, open: false };
        const refusal = stockLimitRefusal(limits, design, { ...design, ...next });
        if (refusal) { effects.report?.(refusal.message); return false; }
        putFinish(next);
        return true;
    }
    function setLinkedDecors(linked: boolean) {
        run(() => {
            const materials = { ...resolveMaterials(getDesign()), linkedDecors: linked };
            if (linked) materials.frontDecorId = materials.carcassDecorId;
            getDesign().materials = materials;
        });
    }
    function setHandleFinish(finish: HandleFinish) {
        if (!offers('handle-finishes', finish)) return false;
        const next = withHandleFinish(studioCtx, getDesign(), finish);
        if (next) run(() => { getDesign().materials = next.materials; });
        return !!next;
    }
    /** The handle's kind and size: a size the kind does not come in becomes 128 mm where it comes in that, else its first;
     * the 128 mm bar every design starts with is not written down. One undo step. */
    function setHandle(kind: string, size?: HandleSize, finish?: HandleFinish) {
        if (!offers('handles', kind) || (finish !== undefined && !offers('handle-finishes', finish))) return false;
        const base = finish === undefined ? getDesign() : withHandleFinish(studioCtx, getDesign(), finish);
        const next = base && withHandle(studioCtx, base, kind, size);
        if (!next) return false;
        run(() => { getDesign().materials = next.materials; });
        return true;
    }
    function setAccessoryFinish(finish: AccessoryFinish) {
        if (!offers('accessory-finishes', finish)) return false;
        const next = withAccessoryFinish(studioCtx, getDesign(), finish);
        if (next) run(() => { getDesign().materials = next.materials; });
        return !!next;
    }
    /** The Doors buttons: none, or hinged or glass doors (sliding doors are sliding-commands.ts's). Doors put on a piece that had none go on every space
     * that takes one (as joined; door-shaping.ts doorsEverywhere); shaped one by one after. */
    function setDoors(doors: EditorState['doors']) {
        run(() => {
            const design = getDesign();
            // Every space that takes a door: one a drawer's own front closes, or too short to hinge, is left open.
            if (design.doors === 'none' && doors !== 'none') {
                const fronts = doorsEverywhere(studioCtx, design, sectionWidths(studioCtx, design));
                if (design.fronts || Object.keys(fronts.leaves ?? {}).length) design.fronts = fronts;
            }
            // Hinged or glass doors in place of sliding ones; None keeps the sliding settings for when they come back.
            if (doors !== 'none' && design.fronts?.sliding) { const { sliding: _sliding, ...fronts } = design.fronts; design.fronts = fronts; }
            design.doors = doors;
            design.open = false;
        });
    }
    function setDoorHang(doorHang: 'left' | 'right' | 'corner-l' | 'corner-r' | null) {
        run(() => {
            if (doorHang === 'corner-l' || doorHang === 'corner-r') {
                for (const sec of getDesign().secs) for (const it of sec) if (it.k === 'corner') it.ax = doorHang === 'corner-r' ? 'r' : 'l';
                return;
            }
            if (!doorHang) delete getDesign().doorHang;
            else getDesign().doorHang = doorHang;
            for (const sec of getDesign().secs) for (const it of sec) delete it.hinge;
            clearFittingHinges(studioCtx, getDesign());
            // Every door of the piece: one turned on its own turns with the rest.
            for (const leaf of Object.values(getDesign().fronts?.leaves ?? {})) delete (leaf as { hinge?: string }).hinge;
        });
    }
    function setReachLine(enabled: boolean) {
        effects.checkpoint();
        getDesign().reachLine = enabled;
        effects.changed(true);
    }
    return { setDecor, setOwnDecor, finishCabinet, setLinkedDecors, applyDesignerPalette, setHandleFinish, setHandle, setAccessoryFinish, setWardrobeReach, setPreferences, setFinish, setDoors, setDoorHang, setReachLine };
}
