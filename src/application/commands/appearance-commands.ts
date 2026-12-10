import { activeCatalog } from '../../domain/catalog/active-catalog';
import { catalogPort } from '../../domain/catalog/catalog-port';
import { applyBoardMaterial } from '../../domain/make/board-stock-selection';
import { hasStockBackedRole, isStockBacked } from '../../domain/make/board-values';
import {
  assertDecorZone, defaultMaterials, resolveMaterials, withHandleFinish, withAccessoryFinish, withHandle,
  type HandleFinish, type AccessoryFinish,
} from '../../domain/materials/configured-materials';
import { getDecor, type TargetZone } from '../../domain/materials/decor-catalog';
import { designerPalettes } from '../../domain/materials/designer-palettes';
import { type HandleSize } from '../../domain/wardrobe/handles';
import type { EditorState } from '../projects/editor-scene';
import type { EditorProfile } from '../../domain/wardrobe/editor-design';
import { boundedProfile } from '../../domain/wardrobe/profile-limits';
import { resolveCabinetBoardDecor } from './board-finish-command';
type Ports = {
    getDesign(): import('../projects/editor-scene').EditorState;
    effects: Pick<Required<import('./command-effects').CommandEffects>, 'checkpoint' | 'changed'> & { report?: (message: string) => void };
    run(fn: () => void): void;
};
export function createAppearanceCommands({ getDesign, effects, run }: Ports) {
    function setWardrobeReach(value: number) {
        if (!Number.isFinite(value) || getDesign().profile.accessible) {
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
    function setFinish(finish: EditorState['fin']) {
        run(() => { getDesign().fin = finish; getDesign().materials = defaultMaterials(finish); });
    }
    const materialsCollection = () => activeCatalog().collections.get('materials');
    const isRetiredDecor = (id: string) => materialsCollection().isRetired(id);
    const offeredMaterials = () => materialsCollection().offered.map(entry => entry.item);
    function setDecor(zone: TargetZone, id: string) {
        assertDecorZone(id, zone);
        const result = resolveCabinetBoardDecor(getDesign(), zone, id, catalogPort(activeCatalog()));
        if (result.ok === false) { if (result.message) effects.report?.(result.message); return false; }
        run(() => { Object.assign(getDesign(), result.state); });
        return true;
    }
    /** One part's decor on its own (fronts, inside, worktop...): fronts linked to the carcass are unlinked first, so
     * choosing for one part never changes another. One undo step; false when nothing changes. */
    function setOwnDecor(zone: TargetZone, id: string) {
        assertDecorZone(id, zone);
        const design = getDesign();
        const result = resolveCabinetBoardDecor(design, zone, id, catalogPort(activeCatalog()), { own: true });
        if (result.ok === false) { if (result.message) effects.report?.(result.message); return false; }
        const next = result.state;
        if (JSON.stringify(next.materials) === JSON.stringify(design.materials)
            && JSON.stringify(next.construction) === JSON.stringify(design.construction)
            && next.doors === design.doors) return false;
        run(() => { Object.assign(getDesign(), next); });
        return true;
    }
    function applyDesignerPalette(id: string) {
        const palette = designerPalettes.find(p => p.id === id);
        if (!palette) return false;
        const design = getDesign();
        const combined = { ...palette.materials, ...(design.product === 'kitchen' ? palette.kitchen : {}) };
        const zoneEntries: readonly [TargetZone, string | undefined][] = [
            ['carcass', combined.carcassDecorId],
            ['drawers', combined.drawerDecorId ?? (hasStockBackedRole(design, 'drawer') ? combined.carcassDecorId : undefined)],
            ['fronts', combined.frontDecorId],
            ['backing', combined.backingDecorId],
            ...(design.product === 'kitchen' ? [
                ['worktop', combined.worktopDecorId] as [TargetZone, string | undefined],
                ['backsplash', combined.backsplashDecorId] as [TargetZone, string | undefined],
            ] : []),
        ];
        const offered = offeredMaterials();
        for (const [, decorId] of zoneEntries) {
            if (!decorId) continue;
            if (isRetiredDecor(decorId)) {
                effects.report?.(`Material ${decorId} is retired`);
                return false;
            }
            if (!offered.some(item => item.id === decorId)) {
                effects.report?.(`Material ${decorId} is not offered`);
                return false;
            }
        }
        if (isStockBacked(design)) {
            let candidate: EditorState = { ...design, materials: { ...resolveMaterials(design), linkedDecors: false } };
            for (const [zone, decorId] of zoneEntries) {
                if (!decorId) continue;
                const result = applyBoardMaterial(candidate, zone, decorId, offered);
                if (result.ok === false) { effects.report?.(result.message); return false; }
                candidate = result.value;
            }
            const resolved = candidate.materials!;
            const nextMaterials = {
                ...combined,
                carcassDecorId: resolved.carcassDecorId,
                frontDecorId: resolved.frontDecorId,
                ...(resolved.shelfDecorId ? { shelfDecorId: resolved.shelfDecorId } : {}),
                ...(combined.drawerDecorId || hasStockBackedRole(design, 'drawer')
                    ? { drawerDecorId: resolved.drawerDecorId } : {}),
                ...(combined.backingDecorId ? { backingDecorId: resolved.backingDecorId } : {}),
                ...(combined.worktopDecorId ? { worktopDecorId: resolved.worktopDecorId } : {}),
                ...(combined.backsplashDecorId ? { backsplashDecorId: resolved.backsplashDecorId } : {}),
                linkedDecors: !!combined.linkedDecors && resolved.carcassDecorId === resolved.frontDecorId,
            };
            run(() => {
                const target = getDesign();
                target.materials = nextMaterials;
                target.secs = candidate.secs;
                target.dividers = candidate.dividers;
                if (candidate.construction) target.construction = candidate.construction;
                if (target.product !== 'kitchen' && target.doors !== 'none') {
                    target.doors = getDecor(target.materials.frontDecorId).category === 'glass_mirror' ? 'glass' : 'hinged';
                }
                target.open = false;
            });
            return true;
        }
        run(() => {
            const target = getDesign();
            target.materials = combined;
            // A palette dresses the doors a piece has; it never hangs doors where the person put none.
            if (target.product !== 'kitchen' && target.doors !== 'none') target.doors = getDecor(target.materials.frontDecorId).category === 'glass_mirror' ? 'glass' : 'hinged';
            target.open = false;
        });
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
        const next = withHandleFinish(getDesign(), finish);
        if (next) run(() => { getDesign().materials = next.materials; });
    }
    /** The handle's kind and size: a size the kind does not come in becomes 128 mm where it comes in that, else its first;
     * the 128 mm bar every design starts with is not written down. One undo step. */
    function setHandle(kind: string, size?: HandleSize) {
        const next = withHandle(getDesign(), kind, size);
        if (!next) return false;
        run(() => { getDesign().materials = next.materials; });
        return true;
    }
    function setAccessoryFinish(finish: AccessoryFinish) {
        const next = withAccessoryFinish(getDesign(), finish);
        if (next) run(() => { getDesign().materials = next.materials; });
    }
    /** The Doors buttons: none, or hinged or glass doors (sliding doors are sliding-commands.ts's). Doors put on a piece that had none go on every space (as
     * joined); shaped one by one after (door-shaping.ts). */
    function setDoors(doors: EditorState['doors']) {
        run(() => {
            const design = getDesign();
            if (design.doors === 'none' && doors !== 'none' && design.fronts) {
                const { openByDefault: _open, leaves = {}, ...fronts } = design.fronts;
                design.fronts = { ...fronts, leaves: Object.fromEntries(Object.entries(leaves).map(([k, { leaves: _n, ...own }]) => [k, own])) };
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
        });
    }
    function setReachLine(enabled: boolean) {
        effects.checkpoint();
        getDesign().reachLine = enabled;
        effects.changed(true);
    }
    return { setDecor, setOwnDecor, setLinkedDecors, applyDesignerPalette, setHandleFinish, setHandle, setAccessoryFinish, setWardrobeReach, setPreferences, setFinish, setDoors, setDoorHang, setReachLine };
}
