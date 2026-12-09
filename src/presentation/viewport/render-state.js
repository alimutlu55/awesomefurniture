import * as THREE from 'three';
export function createRenderState() {
    return {
        wardrobeGroups: [],
        allHits: [],
        allItemHits: [],
        renderActive: true,
        renderCabinet: null,
        selMarks: [],
        overlayHeld: false,
        Gr: null,
        hits: [],
        pivots: [],
        /** @type {import('./front-animation').FrontScene | null} */
        frontScene: null,
        labs: [],
        outs: [],
        ihits: [],
        itemGroups: [],
        settling: [],
        dividerVisuals: [],
        buildStamp: 0,
        previewGroup: null,
        prevLab: {},
        pv: new THREE.Vector3(),
        pv2: new THREE.Vector3(),
        moveIcons: [],
        itemEdgeHandles: [],
        lastFrameTime: null,
        garments: [],
        /** The cabinet state of the piece shown open (Open doors): its drawers slide out too. Not saved.
         * @type {object | null} */
        showOpen: null,
        openItems: new WeakSet(),
        closedItems: new WeakSet()
    };
}
