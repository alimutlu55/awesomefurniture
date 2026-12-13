import * as THREE from 'three';
import { createFrontMotionState } from './front-motion-state';
export function createRenderState() {
    return {
        wardrobeGroups: [],
        /** Parts several pieces share, drawn outside each piece's group: a kitchen run's worktop, sinks and hobs. */
        sharedGroups: [],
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
        frontMotion: createFrontMotionState(),
    };
}
