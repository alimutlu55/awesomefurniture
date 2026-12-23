import * as THREE from "three";
import { collectRenderAssets, disposeCabinetGroup } from './render-disposal';
import { drawnSettings } from '../../domain/design/design-settings';

/** What the selection adds to the drawing of the piece it is in. */
const selectionKey = (state, selection, interaction) => [
    !!selection?.focusOn, !!selection?.shapeEditing, !!selection?.showDimensions, !!interaction?.moveMode, !!selection?.placingDoors,
    selection?.deep, selection?.pillOn, selection?.leaf?.key, selection?.board, state.sel, state.item, state.divider, state.space
];

/** All pieces of a scene as drawn, and what is selected in the active one. A piece's place on the floor is left out. */
export function sceneGeometryFingerprint(scene, selectionState, interactionState) {
    if (!scene?.wardrobes) return '';
    const { activeWardrobe: active, wardrobes } = scene;
    return JSON.stringify([active, wardrobes.map(({ id, state }) =>
        [id, drawnSettings(state), id === active ? selectionKey(state, selectionState, interactionState) : null])]);
}

/** One piece as drawn, and what is selected in it. */
export function wardrobeDesignFingerprint({ id, state }, activeId, selectionState, interactionState) {
    // Without focus the former active piece already has the plain, unselected layout.
    const selected = id === activeId && (selectionState?.focusOn || selectionState?.shapeEditing || selectionState?.editingSize
        || selectionState?.placingDoors || selectionState?.leaf || selectionState?.board || interactionState?.moveMode);
    return JSON.stringify([id, drawnSettings(state), selected ? selectionKey(state, selectionState, interactionState) : null]);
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
        for (const id of [...cache.keys()]) if (!active.has(id)) disposeWardrobe(id, sharedMaterials, sharedGeometries);
    }

    const disposeAll = (sharedMaterials, sharedGeometries) => pruneExcept([], sharedMaterials, sharedGeometries);

    return {
        get,
        set,
        retainAssets,
        disposeWardrobe,
        pruneExcept,
        disposeAll
    };
}
