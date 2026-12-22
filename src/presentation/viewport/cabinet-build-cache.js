import * as THREE from "three";
import { collectRenderAssets, disposeCabinetGroup } from './render-disposal';

/** Structural fingerprint of all wardrobes in the scene including active selection scope. Excludes floor pose. */
export function sceneGeometryFingerprint(scene, selectionState, interactionState) {
    if (!scene || !scene.wardrobes) return '';
    const active = scene.activeWardrobe;
    const focus = selectionState?.focusOn ?? false;
    const shape = selectionState?.shapeEditing ?? false;
    const dims = selectionState?.showDimensions ?? false;
    const move = interactionState?.moveMode ? 'm' : '';
    return JSON.stringify([
        active, focus, shape, dims, move,
        scene.wardrobes.map(w => {
            const s = w.state, isAct = w.id === active;
            return [
                w.id, s.w, s.h, s.d, s.n, s.wt, s.openFloors, s.cableHoles,
                s.shape, s.fin, s.materials, s.plinthHeight, s.plinthSetback, s.stands, s.drawerFronts, s.wallStrips, s.stripsWider, s.skirtingCut, s.cornerStrip, s.construction,
                s.leftPanelThickness, s.rightPanelThickness, s.endPanelThickness, s.endPanelSides,
                s.fridgeSplit, s.frontThickness, s.worktopThickness, s.hobKind, s.ventilationWidth, s.ventilationHeight, s.doors, s.doorHang, s.unit, s.product, s.fronts,
                isAct ? [focus, shape, dims, move, selectionState?.deep, selectionState?.pillOn, s.sel, s.item, s.divider, s.space, selectionState?.leaf?.key, selectionState?.board,
                    selectionState?.placingDoors, selectionState?.doorDraft] : null,
                s.dividers,
                s.secs
            ];
        })
    ]);
}

/** Per-wardrobe design fingerprint including active selection scope. */
export function wardrobeDesignFingerprint(w, activeId, selectionState, interactionState) {
    // Without focus the former active piece already has the plain, unselected layout.
    const s = w.state, isAct = w.id === activeId && (selectionState?.focusOn || selectionState?.shapeEditing ||
        selectionState?.editingSize || selectionState?.placingDoors || selectionState?.leaf || selectionState?.board || interactionState?.moveMode);
    return JSON.stringify([
        w.id,
        isAct ? [
            selectionState?.focusOn ?? false,
            selectionState?.shapeEditing ?? false,
            selectionState?.showDimensions ?? false,
            interactionState?.moveMode ? 'm' : '',
            selectionState?.deep, selectionState?.pillOn, s.sel, s.item, s.divider, s.space, selectionState?.leaf?.key, selectionState?.board, selectionState?.placingDoors, selectionState?.doorDraft
        ] : null,
        s.w, s.h, s.d, s.n, s.wt, s.openFloors, s.cableHoles,
        s.shape, s.fin, s.materials, s.plinthHeight, s.plinthSetback, s.stands, s.drawerFronts, s.wallStrips, s.stripsWider, s.skirtingCut, s.cornerStrip, s.construction,
        s.leftPanelThickness, s.rightPanelThickness, s.endPanelThickness, s.endPanelSides,
        s.fridgeSplit, s.frontThickness, s.worktopThickness, s.hobKind, s.ventilationWidth, s.ventilationHeight, s.doors, s.doorHang, s.unit, s.product, s.fronts,
        s.dividers,
        s.secs
    ]);
}

export function createCvRectCache(cv) {
    return function getCvRect() {
        return cv?.getBoundingClientRect?.() ?? { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    };
}

export function createLabelDimMeasurer() {
    return function labelDim(l) {
        const scale = l.canvasScale ?? 1;
        // CSS can change with viewport, focus and inline editing without changing the text.
        return { w: (l.el.offsetWidth || 30) * scale, h: (l.el.offsetHeight || 18) * scale };
    };
}

export function createCabinetBuildCache({ resources, boards, clothes, bags, trousers }) {
    /** @type {Map<number, { key: string; Gr: THREE.Group; hits: any[]; outs: any[]; ihits: any[]; itemGroups: any[]; pivots: any[]; garments: any[]; dividerVisuals: any[]; labs: any[]; assets?: any }>} */
    const cache = new Map();

    function get(id) {
        return cache.get(id);
    }

    function set(id, entry) {
        entry.assets = collectRenderAssets(entry.Gr);
        cache.set(id, entry);
    }

    function retainAssets(id, active) {
        const entry = cache.get(id);
        if (entry?.assets) {
            // The unfocused group can survive a change of active piece. Its hover state cannot.
            if (!active) {
                for (const outline of entry.outs) {
                    outline.visible = false;
                    if (outline.userData.label) outline.userData.label.dataset.active = 'false';
                }
                for (const hit of entry.ihits) if (hit.userData.o) hit.userData.o.visible = false;
            }
            boards.retain(entry.assets.geometries);
            clothes?.retain?.(entry.assets.geometries, entry.assets.materials);
            bags?.retain?.(entry.assets.geometries, entry.assets.materials);
            trousers?.retain?.(entry.assets.geometries, entry.assets.materials);
        }
    }

    function disposeWardrobe(id, sharedMaterials, sharedGeometries) {
        const entry = cache.get(id);
        if (entry) {
            resources.scene.remove(entry.Gr);
            disposeCabinetGroup(entry.Gr, sharedMaterials, sharedGeometries);
            entry.labs?.forEach(l => {
                if (!l.el?.classList?.contains('shape-handle') && !l.el?.classList?.contains('array-grip')) {
                    l.el?.remove();
                }
                l.rulerNode?.remove();
            });
            cache.delete(id);
        }
    }

    function pruneExcept(activeIds, sharedMaterials, sharedGeometries) {
        const active = new Set(activeIds);
        for (const [id, entry] of cache) {
            if (!active.has(id)) {
                resources.scene.remove(entry.Gr);
                disposeCabinetGroup(entry.Gr, sharedMaterials, sharedGeometries);
                entry.labs?.forEach(l => {
                    if (!l.el?.classList?.contains('shape-handle') && !l.el?.classList?.contains('array-grip')) {
                        l.el?.remove();
                    }
                    l.rulerNode?.remove();
                });
                cache.delete(id);
            }
        }
    }

    function disposeAll(sharedMaterials, sharedGeometries) {
        for (const [, entry] of cache) {
            resources.scene.remove(entry.Gr);
            disposeCabinetGroup(entry.Gr, sharedMaterials, sharedGeometries);
            entry.labs?.forEach(l => {
                if (!l.el?.classList?.contains('shape-handle') && !l.el?.classList?.contains('array-grip')) {
                    l.el?.remove();
                }
                l.rulerNode?.remove();
            });
        }
        cache.clear();
    }

    return {
        get,
        set,
        retainAssets,
        disposeWardrobe,
        pruneExcept,
        disposeAll
    };
}
