import { activeCatalog } from '../../domain/catalog/active-catalog';
import { applyBoardMaterial } from '../../domain/make/board-stock-selection';
import { isStockBacked, savedCarcassThicknessMm, savedDrawerThicknessMm, savedShelfThicknessMm } from '../../domain/make/board-values';
import {
  assertDecorZone, defaultMaterials, resolveMaterials, withBoardFinish, withOwnBoardFinish, withHandleFinish, withAccessoryFinish, withHandle,
  type HandleFinish, type AccessoryFinish,
} from '../../domain/materials/configured-materials';
import { getDecor, type TargetZone } from '../../domain/materials/decor-catalog';
import { designerPalettes } from '../../domain/materials/designer-palettes';
import { type HandleSize } from '../../domain/wardrobe/handles';
import type { EditorState } from '../projects/editor-scene';
import type { EditorProfile } from '../../domain/wardrobe/editor-design';
import { boundedProfile } from '../../domain/wardrobe/profile-limits';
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
    const offeredMaterials = () => activeCatalog().collections.get('materials').offered.map(entry => entry.item);
    const hasThicknessConstraint = (design: EditorState) =>
        isStockBacked(design)
        || savedCarcassThicknessMm(design) !== undefined
        || savedShelfThicknessMm(design) !== undefined
        || savedDrawerThicknessMm(design) !== undefined;
    function setDecor(zone: TargetZone, id: string) {
        assertDecorZone(id, zone);
        const design = getDesign(), offered = offeredMaterials();
        if (!hasThicknessConstraint(design) && !offered.some(item => item.id === id)) {
            const next = withBoardFinish(design, zone, id);
            if (!next) return false;
            run(() => { Object.assign(getDesign(), next); });
            return true;
        }
        const result = applyBoardMaterial(design, zone, id, offered);
        if (result.ok === false) { effects.report?.(result.message); return false; }
        run(() => { Object.assign(getDesign(), result.value); });
        return true;
    }
    /** One part's decor on its own (fronts, inside, worktop...): fronts linked to the carcass are unlinked first, so
     * choosing for one part never changes another. One undo step; false when nothing changes. */
    function setOwnDecor(zone: TargetZone, id: string) {
        assertDecorZone(id, zone);
        const design = getDesign(), offered = offeredMaterials();
        let next: EditorState | null;
        if (!hasThicknessConstraint(design) && !offered.some(item => item.id === id)) {
            next = withOwnBoardFinish(design, zone, id);
        } else {
            const unlinked = { ...design, materials: { ...resolveMaterials(design), linkedDecors: false } };
            const result = applyBoardMaterial(unlinked, zone, id, offered);
            if (result.ok === false) { effects.report?.(result.message); return false; }
            next = result.value;
        }
        if (!next || (JSON.stringify(next.materials) === JSON.stringify(design.materials) && next.doors === design.doors)) return false;
        run(() => { Object.assign(getDesign(), next); });
        return true;
    }
    function applyDesignerPalette(id: string) {
        const palette = designerPalettes.find(p => p.id === id);
        if (!palette) return false;
        run(() => {
            const design = getDesign();
            design.materials = { ...palette.materials, ...(design.product === 'kitchen' ? palette.kitchen : {}) };
            // A palette dresses the doors a piece has; it never hangs doors where the person put none.
            if (design.product !== 'kitchen' && design.doors !== 'none') design.doors = getDecor(design.materials.frontDecorId).category === 'glass_mirror' ? 'glass' : 'hinged';
            design.open = false;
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
