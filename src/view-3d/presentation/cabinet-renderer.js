import { poseFronts } from './front-animation';
import { batchPiece, batched, followMoving, unbatchPiece } from './piece-batches';
import { createRoomBeside } from './room-beside';
import { drawingInputOf } from '../../layout/application/scene-input';
import { placedKey } from '../../editing/application/projects/scene-key';
import { loftGeometry } from './loft-geometry';
import { createRoomLayers } from './room-layers';
import { studioBounds } from '../../design/domain/studio/studio';
import { createStudioOverlay } from './studio-overlay';
import { roomOpen } from '../../editing/application/layer';
import { syncFurnitureTransparency } from './wardrobe-occlusion';
import { createViewCutaway } from './view-cutaway';
import { roomPieceKey } from '../../layout/domain/pieces/pieces';
import { roomSkirtingTakenOff } from '../../layout/domain/pieces/piece-skirting';
import { createWardrobeAssist, SIZE_SIDES } from './assist-overlay';
import { createSmartGuideOverlay } from './smart-guide-overlay';
import * as THREE from "three";
import { createBoardGeometryCache, boardSeed, boardUVs } from './board-geometry';
import { createCabinetLayoutRenderer } from './cabinet-layout-renderer.js';
import { createViewportHandles } from './viewport-handles.js';
import { createFrameRenderer } from './frame-renderer.js';
import { createMovementOverlays } from './movement-overlays.js';
import { createDimensionRenderer } from './dimension-renderer.js';
import { fittingDepthOf } from '../../furniture/domain/wardrobe/door-fit';
import { measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';
import { currentLengthUnit } from '../../kit/presentation/length-unit-state';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { createGarmentRenderer } from './garment-renderer';
import { createHandbagRenderer } from './handbag-renderer';
import { createTrouserRenderer } from './trouser-renderer';
import { createCabinetBuildCache, sceneGeometryFingerprint, wardrobeDesignFingerprint } from './cabinet-build-cache.js';
import { placeDrawn } from './cabinet-accents';
import { createLabelLayout } from './label-layout.js';
import { cornerCabinetWidths } from '../../furniture/domain/kitchen/corner-widths';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** Presentation behavior with explicit subsystem dependencies. */
/** @param {import('./cabinet-renderer.ports').CreateCabinetRendererPorts} ports */
export function createCabinetRenderer({ studioCtx, dom, camera, interactions, inspector, shell, picking, cameraState, interactionState, renderState, selectionState, shellState, resources, model, commands, settings, lifetime,
    shapeInspector, studioEditor, kitchenArray, tightInFront }) {
    requireStudioCtx(studioCtx, 'createCabinetRenderer');
    const { $, document } = dom;
    let renderPiece = model.activeCabinet();
    const geometry = createWardrobeGeometry(studioCtx, () => renderPiece.state, () => settings.budget);
    const { addRotationIndicator, addWardrobeActions, updateMoveIcons, addWardrobeMoveHandles, updateItemResizeHandles } = createViewportHandles({ studioCtx, dom, geometry, callbacks: { get dimensionStroke() {
                return dimensionStroke;
            }, get drawSnapGuides() {
                return drawSnapGuides;
            } }, model, renderState, interactionState, interactions, shell, inspector, resources, selectionState, getRenderDesign: () => renderPiece.state, getChosen: () => renderPiece.chosen });
    // The room around the wardrobes: rebuilt with them when it changes; its walls fade every frame.
    // Optional: renderer tests build this without a 3D scene.
    const { studio, kitchenRuns } = createRoomLayers({ studioCtx, scene: resources?.scene, resources, lifetime, renderState });
    // The view cut open towards the camera: walls lower, and what is in the way of the piece or room in view steps aside.
    const cutaway = resources?.scene ? createViewCutaway(studioCtx, { scene: resources.scene, studio, runs: kitchenRuns, groups: () => renderState.wardrobeGroups,
        room: () => ({ studio: model.scene.studio, cabinets: model.scene.wardrobes }), mark: ids => { const view = $('#view'); if (view) view.dataset.hiddenWardrobes = ids; },
        aim: () => ({ focus: cameraState.tgt, subject: roomPieceKey(selectionState.room)
            ?? (selectionState.focusOn && model.scene.wardrobes.length ? { family: 'cabinet', id: String(model.scene.activeWardrobe) } : null) }) }) : null;
    if (cutaway) lifetime.cleanup(() => cutaway.dispose());
    /** What the sun's shadows depend on; they are redrawn only when it changes, not as the camera moves. */
    const shadowKey = () => {
        let k = renderState.buildStamp + '|' + renderState.settling.length + '|' + (studio?.shadowKey() ?? '') + '|' + (cutaway?.hiddenKeys().join() ?? '');
        for (const g of renderState.wardrobeGroups) k += '|' + g.visible + g.position.x.toFixed(1) + ',' + g.position.y.toFixed(1) + ',' + g.position.z.toFixed(1) + ',' + g.rotation.y.toFixed(3);
        for (const p of renderState.pivots) k += '|' + p.userData.frontMotion.travel.toFixed(3);
        return k;
    };
    /** The furniture steps back while the room is worked on, and the other pieces do beside the one that is chosen. */
    const syncFading = () => {
        const room = roomOpen(selectionState), chosen = selectionState.focusOn ? model.scene.activeWardrobe : null;
        syncFurnitureTransparency(renderState.wardrobeGroups, group => room || chosen !== null && group.userData.wardrobe !== chosen, resources?.scene);
    };
    /** Draws the design with all of its furniture as it is, whatever is worked on: a picture of it to keep.
     * @template T @param {() => T} draw @returns {T} */
    const unfaded = draw => {
        syncFurnitureTransparency(renderState.wardrobeGroups, () => false, resources?.scene);
        try { return draw(); } finally { syncFading(); }
    };
    /** TRIAL: every piece that has stood still for a moment is drawn in batches; one a hand is on is drawn part by part. */
    let builtAt = 0, stampSeen = -1;
    const trial = globalThis.__trial ??= { batch: true, hits: true, step: true };
    const batchPieces = () => {
        resources.HM.visible = !trial.hits;
        if (stampSeen !== renderState.buildStamp) { stampSeen = renderState.buildStamp; builtAt = performance.now(); }
        const hand = interactionState.drag || interactionState.wardrobeGesture || renderState.settling.length || performance.now() - builtAt < 250;
        const moving = new Set([...renderState.pivots, ...renderState.itemGroups.map(g => g.group)]);
        const travels = renderState.pivots.map(p => p.userData.frontMotion.travel.toFixed(3)).join();
        for (const g of renderState.wardrobeGroups) {
            const wanted = trial.batch && !(hand && g === renderState.Gr);
            if (wanted === batched(g)) { if (wanted) followMoving(g, travels); continue; }
            const faded = g.userData.furnitureTransparent;
            if (faded) syncFurnitureTransparency([g], () => false);
            if (wanted) batchPiece(g, moving, new Set(renderState.garments.map(x => x.pivot))); else unbatchPiece(g);
        }
    };
    const sceneFrame = { shadowKey, frame: (cam, dt) => {
        kitchenRuns?.sync(model.scene.wardrobes); batchPieces(); syncFading(); smartGuides?.draw();
        if (cutaway) cutaway.frame(cam, dt); else studio?.frame(cam, dt);
    } };
    // Room editing: handles, rulers and guides for the selected wall or opening.
    const overlay = studio && studioEditor ? createStudioOverlay({ document, labels: () => $('#labels'), scene: resources.scene, camera: resources.cam, canvas: resources.cv, renderState,
        label: (p, t, c) => label(p, t, c), bindRuler: (e, a, b, x) => bindRuler(e, a, b, x), editor: studioEditor }) : null;
    if (overlay) lifetime.cleanup(() => overlay.dispose());
    // The measuring assistant: gaps to the walls, neighbours and ceiling while a wardrobe moves or is resized.
    const wardrobeAssist = resources?.scene ? createWardrobeAssist(studioCtx, { document, labels: () => $('#labels'), scene: resources.scene, renderState, tightInFront }) : null;
    if (wardrobeAssist) lifetime.cleanup(() => wardrobeAssist.dispose());
    const smartGuides = resources?.scene ? createSmartGuideOverlay({ studioCtx, dom, model, resources, interactionState, selectionState,
        shapeInspector, studioEditor }) : null;
    if (smartGuides) lifetime.cleanup(() => smartGuides.dispose());
    /** @param {import('../../room/domain/scene-gaps').GapSide[] | null} sides @param {'move' | 'size'} [mode] */
    const assist = (sides, mode = 'move') => wardrobeAssist?.show(model.scene, model.scene.wardrobes.length ? model.activeCabinet() : null, sides, mode, selectionState.editingSize);
    /** Where the wardrobes stand, so the room leaves out door and window trim hidden behind one. */
    const wardrobeFootprints = () => model.scene.wardrobes.map(c => ({ x: c.x, z: c.z, angle: c.angle, w: c.state.w, d: c.state.d }));
    const syncStudio = () => studio?.sync(model.scene.studio, wardrobeFootprints(), roomSkirtingTakenOff(studioCtx, model.scene.studio, model.scene.wardrobes));
    /** Redraws only the room and its handles: a wall drag never rebuilds the wardrobes. */
    function redrawStudio() {
        syncStudio();
        studio?.select(selectionState.room);
        syncFading();
        overlay?.draw();
        positionLabels();
    }
    const { frame } = createFrameRenderer({ studioCtx, dom, renderState, camera, resources, cameraState, interactionState, picking, interactions, shellState, studio: sceneFrame, callbacks: { get positionLabels() {
                return positionLabels;
            } } });
    const {
        holdOverlay, setPreviewLabel, dropPreviewLabels, drawClearances,
        updatePreviewOutlines, clearPreview, clearSettling, drawSnapGuides
    } = createMovementOverlays({ studioCtx, dom, geometry, callbacks: { get label() {
                return label;
            }, get dimensionStroke() {
                return dimensionStroke;
            }, get bindRuler() {
                return bindRuler;
            } }, renderState, resources, interactionState, getRenderDesign: () => renderPiece.state });
    const { rulerScreenPlacement, bindRuler, drawScreenRuler, finishScreenRuler, dimensionStroke, label } = createDimensionRenderer({ studioCtx, dom, renderState, resources });
    function theme() {
        const c = getComputedStyle(document.documentElement);
        resources.R.setClearColor(c.getPropertyValue('--scene').trim(), 0);
    }
    const boards = createBoardGeometryCache();
    function box(w, h, d, x, y, z, m, g, place) {
        // Wood boards: eased edges and veneer at true scale, grain along the board.
        const board = m?.userData?.board;
        const geo = board ? boards.get(w, h, d, boardSeed(x, y, z), m.userData.grainDirection, m.userData.boardMapping, place) : new THREE.BoxGeometry(w, h, d);
        const o = new THREE.Mesh(geo, m);
        o.position.set(x, y, z);
        o.castShadow = o.receiveShadow = true;
        (g || renderState.Gr).add(o);
        return o;
    }
    /** Extruded front-elevation outline for angled or notched panels. UVs span the
     * panel like a box face so wood grain keeps its scale. */
    function prism(points, depth, z, m, g, back, place) {
        const geo = loftGeometry(points, depth, z, back);
        if (m?.userData?.board) boardUVs(geo, boardSeed(points[0].x, points[0].y, z), m.userData.grainDirection, m.userData.boardMapping, place);
        else planarUVs(geo);
        const o = new THREE.Mesh(geo, m);
        o.castShadow = o.receiveShadow = true;
        (g || renderState.Gr).add(o);
        return o;
    }
    function planarUVs(geo) {
        geo.computeBoundingBox();
        const b = geo.boundingBox, pos = geo.attributes.position, uv = geo.attributes.uv, W = Math.max(1e-6, b.max.x - b.min.x), H = Math.max(1e-6, b.max.y - b.min.y);
        for (let k = 0; k < pos.count; k++) {
            uv.setXY(k, (pos.getX(k) - b.min.x) / W, (pos.getY(k) - b.min.y) / H);
        }
        uv.needsUpdate = true;
    }
    /** Flat translucent outline (highlights and AO) clipped to a polygon. */
    function flatShape(points, material) {
        const geo = new THREE.ShapeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(p.x, p.y))));
        planarUVs(geo);
        return new THREE.Mesh(geo, material);
    }
    const clothes = createGarmentRenderer({ resources, renderState });
    const { garment } = clothes;
    const bags = createHandbagRenderer();
    const { handbag } = bags;
    const trousers = createTrouserRenderer(studioCtx, resources?.cv?.ownerDocument);
    const { trouserPullOut } = trousers;
    lifetime?.cleanup(() => { clothes.dispose(); bags.dispose(); trousers.dispose(); });
    const sharedMaterials = () => new Set([resources.HM, ...clothes.sharedMaterials, ...bags.sharedMaterials, ...trousers.sharedMaterials]);
    const sharedGeometries = () => new Set([...boards.sharedGeometries, ...clothes.sharedGeometries, ...bags.sharedGeometries, ...trousers.sharedGeometries]);
    const buildCache = createCabinetBuildCache({ resources, boards, clothes, bags, trousers });
    lifetime?.cleanup(() => { buildCache.disposeAll(sharedMaterials(), sharedGeometries()); boards.dispose(); });
    let lastSceneFingerprint = '';
    /** Keeps the sun's shadows sharp: its shadow camera covers the room and the wardrobes, no more. */
    function fitLight() {
        const room = model.scene.studio && studioBounds(model.scene.studio), xs = [], zs = [];
        let h = 230;
        for (const w of model.scene.wardrobes) {
            const r = Math.hypot(w.state.w, w.state.d) / 2;
            xs.push(w.x - r, w.x + r); zs.push(w.z - r, w.z + r); h = Math.max(h, w.state.h + (w.y || 0));
        }
        if (room) { xs.push(room.x0, room.x1); zs.push(room.z0, room.z1); h = Math.max(h, room.height); }
        if (!xs.length) xs.push(-100, 100), zs.push(-100, 100);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
        resources.lighting?.fit({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h });
        // In a room its own floor takes the shadows; the open ground outside it would show the walls' shadows.
        if (resources.ground) resources.ground.visible = !room;
        resources.stage?.fit((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0), model.scene.wardrobes);
    }
    /** @returns {[import('three').Vector3,import('three').Vector3,number][]} */
    function dividerClearancePoints(index, baseX) {
        const m = geometry.dividerMeasurements(index), V = THREE.Vector3, front = fittingDepthOf(studioCtx, renderPiece.state).z1 - renderPiece.state.d / 2;
        const midX = baseX + (m.x0 + m.x1) / 2, midY = geometry.interiorFloor() + (m.y0 + m.y1) / 2;
        return m.hor ? [[new V(midX, geometry.interiorFloor() + m.low, front), new V(midX, geometry.interiorFloor() + m.y0, front), m.before],
            [new V(midX, geometry.interiorFloor() + m.y1, front), new V(midX, geometry.interiorFloor() + m.high, front), m.after]]
            : [[new V(baseX + m.low, midY, front), new V(baseX + m.x0, midY, front), m.before],
            [new V(baseX + m.x1, midY, front), new V(baseX + m.high, midY, front), m.after]];
    }
    function clearanceSegments(a, b) {
        const tick = Math.abs(b.y - a.y) > Math.abs(b.x - a.x) ? new THREE.Vector3(2, 0, 0) : new THREE.Vector3(0, 2, 0);
        return [a, b, a.clone().sub(tick), a.clone().add(tick), b.clone().sub(tick), b.clone().add(tick)];
    }
    function createDividerClearances(index, baseX) {
        return dividerClearancePoints(index, baseX).map(([a, b, value], j) => {
            const el = label(a.clone().add(b).multiplyScalar(.5), measureNumber(value) + unitSuffix(), 'lbl dim clearance divider-clearance');
            const entry = renderState.labs[renderState.labs.length - 1];
            bindRuler(el, a, b, Math.abs(b.y - a.y) > Math.abs(b.x - a.x) ? 'height-left' : 'width');
            entry.visible = value > .1;
            inspector.editableDividerClearance(el, index, j === 0 ? 'before' : 'after');
            return { entry };
        });
    }
    function refreshDividerVisual(index) {
        const d = renderPiece.state.dividers?.[index], v = renderState.dividerVisuals[index];
        if (!d || !v) return;
        if (!v.panel || renderPiece.state.shape || renderPiece.state.doors !== 'none') { build(); return; }
        const r = geometry.dividerRect(d), pos = new THREE.Vector3(v.baseX + (r.x0 + r.x1) / 2, geometry.interiorFloor() + (r.y0 + r.y1) / 2, -.5);
        const delta = pos.clone().sub(v.panel.position);
        v.panel.position.copy(pos); v.hit.position.x = pos.x; v.hit.position.y = pos.y; v.outline.position.add(delta);
        for (const entry of [v.sizeEntry, v.depthEntry]) {
            entry.p.add(delta);
            if (entry.ruler) { entry.ruler.a.add(delta); entry.ruler.b.add(delta); }
        }
        dividerClearancePoints(index, v.baseX).forEach(([a, b, value], j) => {
            const q = v.clearances[j];
            q.entry.ruler.a.copy(a); q.entry.ruler.b.copy(b);
            q.entry.visible = value > .1;
            q.entry.p.copy(a).add(b).multiplyScalar(.5);
            q.entry.el.textContent = measureNumber(value) + unitSuffix();
            inspector.editableDividerClearance(q.entry.el, index, j === 0 ? 'before' : 'after');
        });
        positionLabels();
        inspector.dividerUI();
    }
    const widthSegments = () => cornerCabinetWidths(studioCtx, renderState.renderCabinet ?? model.activeCabinet(), model.scene.wardrobes);
    // What stands beside the piece being built, which its doors hang and open by (as Make's do): read when the scene changes.
    const beside = createRoomBeside({ studioCtx }), sideRoom = () => beside.sidesOf((renderState.renderCabinet ?? model.activeCabinet()).id);
    /** @type {ReadonlyMap<number, string>} */
    let doorsBeside = new Map();
    const { buildCabinet, moveSplitHandles } = createCabinetLayoutRenderer({ studioCtx, maxReach: () => model.scene.maxReach, getWidthSegments: widthSegments, getSideRoom: sideRoom, dom, createDividerClearances, renderState,
        geometry, resources, getRenderDesign: () => renderPiece.state, getChosen: () => renderPiece.chosen, box, prism, flatShape, shapeInspector, picking, label, garment, handbag,
        trouserPullOut, bindRuler, dimensionStroke, inspector, selectionState, interactions, commands, interactionState });

    let frontSceneKey, designsKey, cornerWidths = new Map();
    /** What a piece's picture shows besides its design and what is chosen in it: the unit its sizes are written in, the widths its
     * fronts take in a corner, the doors beside it and, on the piece being worked on, the highest reach over where it hangs. */
    const surroundings = ({ id, y }) => [currentLengthUnit(), cornerWidths.get(id), doorsBeside.get(id),
        model.scene.maxReach !== undefined && selectionState.focusOn && id === model.scene.activeWardrobe && [model.scene.maxReach, y || 0]];
    /** Reads what stands around each piece, anew only when a piece or the room changed; returns everything the pieces are drawn from as one key. */
    function readScene() {
        const { scene } = model, { wardrobes } = scene, poseKey = JSON.stringify(scene.studio) + placedKey(wardrobes);
        const designs = sceneGeometryFingerprint(scene, selectionState, interactionState) + scene.maxReach;
        if (poseKey !== frontSceneKey || designs !== designsKey) {
            frontSceneKey = poseKey; designsKey = designs;
            cornerWidths = new Map(wardrobes.map(w => [w.id, cornerCabinetWidths(studioCtx, w, wardrobes)]));
            renderState.frontScene = { ...drawingInputOf(scene), poseKey };
            doorsBeside = beside.read(scene);
        }
        return designs + JSON.stringify(wardrobes.map(surroundings));
    }
    /** Puts a kept or new piece where its cabinet stands, and tells its parts whose they are. */
    function place(cached, cabinet) {
        placeDrawn(cached.Gr, cabinet);
        for (const o of [cached.Gr, ...cached.hits, ...cached.ihits]) o.userData.wardrobe = cabinet.id;
        for (const pivot of cached.pivots) Object.assign(pivot.userData, { state: cabinet.state, wardrobe: cabinet.id });
    }
    /** The piece as it is drawn now: the one kept, or a new one in its place where anything it shows has changed. */
    function drawPiece(cabinet) {
        const { activeWardrobe } = model.scene, active = cabinet.id === activeWardrobe, kept = buildCache.get(cabinet.id);
        const key = wardrobeDesignFingerprint(cabinet, activeWardrobe, selectionState, interactionState) + JSON.stringify(surroundings(cabinet));
        if (kept?.key === key) {
            buildCache.retainAssets(cabinet.id, active);
            renderState.garments.push(...kept.garments);
            for (const { el } of kept.labs) if (el && !el.isConnected) $('#labels').appendChild(el);
            return kept;
        }
        buildCache.disposeWardrobe(cabinet.id, sharedMaterials(), sharedGeometries());
        renderPiece = cabinet;
        renderState.renderCabinet = cabinet;
        renderState.renderActive = active;
        renderState.dividerVisuals = [];
        // The rail renderer appends directly to the scene list. Cache only this piece's contribution.
        const garmentStart = renderState.garments.length;
        buildCabinet();
        const { Gr, hits, outs, ihits, itemGroups, pivots, dividerVisuals, labs } = renderState;
        buildCache.set(cabinet.id, { key, Gr, hits, outs, ihits, itemGroups, pivots, dividerVisuals, garments: renderState.garments.slice(garmentStart), labs: [...labs] });
        return buildCache.get(cabinet.id);
    }
    /** Every piece of the scene, each drawn again only where it changed. */
    function drawPieces() {
        const { wardrobes } = model.scene, handles = renderState.labs.filter(l => l.el.classList.contains('shape-handle') && !l.el.classList.contains('room-handle'));
        renderState.labs.forEach(l => {
            if (!l.el.classList.contains('shape-handle') && !l.el.classList.contains('array-grip')) l.el.remove();
            l.rulerNode?.remove();
        });
        kitchenArray?.beginBuild();
        buildCache.pruneExcept(wardrobes.map(w => w.id), sharedMaterials(), sharedGeometries());
        renderState.garments = [];
        const caches = [boards, clothes, bags, trousers];
        caches.forEach(c => c.beginBuild());
        const drawn = wardrobes.map(cabinet => { const piece = drawPiece(cabinet); place(piece, cabinet); return piece; });
        caches.forEach(c => c.endBuild());
        renderState.wardrobeGroups = drawn.map(p => p.Gr);
        renderState.allHits = drawn.flatMap(p => p.hits); renderState.allItemHits = drawn.flatMap(p => p.ihits);
        renderState.labs = drawn.flatMap(p => p.labs); renderState.pivots = drawn.flatMap(p => p.pivots);
        // A handle under the pointer stays the same element, or the browser would let its drag go.
        const used = new Set(renderState.labs.map(l => l.el));
        handles.forEach(l => { if (!used.has(l.el)) l.el.remove(); });
        // Rebuilt fronts stand where they are open now, before the next frame: a tap in between meets them as drawn.
        poseFronts(renderState.pivots, renderState.frontMotion);
        renderState.renderActive = true;
        renderState.moveIcons = [];
    }
    /** Puts the kept pieces where they stand now. One that could not be drawn is not kept, and waits for the next change. */
    function placeKept() {
        for (const cabinet of model.scene.wardrobes) {
            const piece = buildCache.get(cabinet.id);
            if (piece) place(piece, cabinet);
        }
    }
    /** Marks what is chosen in the active piece, on a picture that is kept. */
    function markChosen() {
        const { bay, item, divider } = renderPiece.chosen, active = model.scene.activeWardrobe;
        for (const { userData } of renderState.allItemHits) {
            if (userData.o) userData.o.visible = userData.s = userData.wardrobe === active && userData.i === bay && userData.j === item;
        }
        renderState.outs.forEach((outline, i) => { outline.visible = i === bay && !selectionState.focusOn; });
        renderState.dividerVisuals.forEach((v, i) => {
            if (!v) return;
            v.outline.visible = divider === i;
            for (const { entry } of v.clearances) entry.visible = divider === i && entry.ruler.a.distanceTo(entry.ruler.b) > .1;
        });
    }
    /** Names what is worked on on the editor's page: whether there is a piece at all, and the chosen door leaf (bay.row.leaf), for checks and the leaf's own tools. */
    function nameChosen() {
        const app = dom.$('#app'), { leaf } = selectionState;
        app.toggleAttribute('data-no-wardrobe', !model.scene.wardrobes.length);
        if (leaf) app.dataset.leaf = leaf.key; else delete app.dataset.leaf;
    }
    /** Brings the picture up to date with the scene and with what is chosen in it. */
    function build() {
        syncStudio();
        fitLight();
        studio?.select(selectionState.room);
        const drawn = readScene(), selected = model.activeCabinet(), same = drawn === lastSceneFingerprint && !!buildCache.get(selected.id);
        lastSceneFingerprint = drawn;
        if (same) placeKept(); else drawPieces();
        kitchenRuns?.sync(model.scene.wardrobes);
        renderPiece = selected;
        ({ Gr: renderState.Gr, hits: renderState.hits, outs: renderState.outs, ihits: renderState.ihits, itemGroups: renderState.itemGroups, dividerVisuals: renderState.dividerVisuals } =
            buildCache.get(selected.id) ?? { Gr: new THREE.Group(), hits: [], outs: [], ihits: [], itemGroups: [], dividerVisuals: [] });
        if (same) markChosen(); else { nameChosen(); WardrobePlanner.configure(geometry.plannerConfig()); resources.contact.visible = false; }
        renderState.labs = renderState.labs.filter(l => { const tool = l.el.matches('.ground-rotate,.wardrobe-actions'); if (tool) l.el.remove(); return !tool; });
        if (selectionState.focusOn && model.scene.wardrobes.length && !selectionState.shapeEditing && !inspector.inside()) {
            addRotationIndicator(); addWardrobeActions(); addWardrobeMoveHandles(); kitchenArray?.place();
        }
        inspector.crumbUI();
        syncFading();
        overlay?.draw();
        if (!interactionState.wardrobeGesture) assist(selectionState.editingSize ? SIZE_SIDES[selectionState.editingSize] : null, 'size');
        if (same) moveSplitHandles();
        positionLabels();
    }
    const positionLabels = createLabelLayout({
        dom, renderState, resources, shapeInspector,
        drawScreenRuler, finishScreenRuler, overlay, inspector, updateItemResizeHandles,
        updateMoveIcons
    });
    return {
        assist, redrawStudio, unfaded, studioPickables: () => studio?.pickables() ?? [], wallGuide: segment => studio?.guide(segment),
        theme, box, prism, flatShape, label, rulerScreenPlacement, bindRuler, drawScreenRuler, dimensionStroke,
        garment, build, buildCabinet, dividerClearancePoints, clearanceSegments, createDividerClearances,
        refreshDividerVisual, holdOverlay, setPreviewLabel, dropPreviewLabels, drawClearances, updatePreviewOutlines,
        clearPreview, clearSettling, positionLabels, frame, addRotationIndicator, updateMoveIcons,
        addWardrobeMoveHandles, drawSnapGuides, updateItemResizeHandles
    };
}
