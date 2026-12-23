import { productContact } from './product-contact';
import { shadeSection } from './section-shade';
import { createCabinetAccents, addCabinetVentilation } from './cabinet-accents';
import { createRoofDividerMesh } from './roof-divider-mesh';
import { MIN_CABINET_DEPTH } from '../../design/domain/wardrobe/cabinet-limits';
import * as THREE from "three";
import { sceneMeasurementBadge } from './scene-measurement-badge';
import { createShapeHandleButtons } from './shape-handle-buttons';
import { createCabinetMaterials } from './cabinet-materials';
import { cabinetBoards } from '../../furniture/domain/boards/cabinet-boards';
import { createFrameGeometry, panelBuilder } from './frame-geometry';
import { createMethodModels } from './method-models';
import { createWallStripModels } from './wall-strips-3d';
import { resolveShape, isRegularShape } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { hasRoundedCorner } from '../../design/domain/wardrobe/shape/piece-corners';
import { createDoorRenderer } from './door-renderer';
import { createFittingRenderer } from './fitting-renderer.js';
import { FOOT_ROOM_CM, openFloorsOf } from '../../furniture/domain/wardrobe/open-floor';
import { backFaceOf, besideInnerFrontDepth, fittingDepth, fittingSetbackOf, interiorFloorOf, partitionDepthOf, wardrobePanelThickness, wardrobeShelfThickness } from '../../furniture/domain/wardrobe/carcass';
import { innerFrontFit, innerFrontThickness } from '../../furniture/domain/wardrobe/front-values';
import { doorFit, fittingDepthOf, frontInside, partitionInside } from '../../furniture/domain/wardrobe/door-fit';
import { fixedTopFronts } from '../../furniture/domain/kitchen/owned-fronts';
import { measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { fittingPanels, sectionDividerBoards, sectionUprights } from '../../furniture/domain/geometry/shared-board-spans';
import { createItemDimensions } from './item-dimensions.js';
import { createDoorDimensions } from './door-dimensions';
import { createBoardFocus } from '../../furniture/presentation/board-focus';
import { isKitchen } from '../../design/domain/furniture/furniture-traits';
import { isSingleBoardUnit } from '../../design/domain/kitchen/kitchen-units';
import { drawKitchenFixture } from './kitchen-fixture-renderer';
import { placeSpaceAddButton } from './space-add-button.js';
import { decorateMeasurementBadge } from '../../kit/presentation/components/measurement-badge';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
export function createCabinetLayoutRenderer({ studioCtx, maxReach = () => undefined, getWidthSegments = () => [], getSideRoom = () => undefined, dom, createDividerClearances, renderState, geometry, resources, getRenderDesign, getChosen, chooseSpace, box, prism, flatShape, shapeInspector, picking, label, garment, handbag, trouserPullOut, bindRuler, dimensionStroke, inspector, selectionState, interactions, commands, interactionState }) {
    requireStudioCtx(studioCtx, 'createCabinetLayoutRenderer');
    const { roofDividerMesh } = createRoofDividerMesh({ studioCtx });
    const { renderPieceMethods } = createMethodModels({ studioCtx, resources }), { renderWallStrips } = createWallStripModels({ studioCtx });
    const { renderCabinetFrame, renderUpright } = createFrameGeometry({ studioCtx });
    const { renderCabinetDoors } = createDoorRenderer({ studioCtx });
    const { addCabinetLighting, addFloorShadow } = createCabinetAccents({ studioCtx });
    const { chosenBoard } = createBoardFocus({ studioCtx });
    const minFittingDepth = () => fittingDepth(MIN_CABINET_DEPTH, 0, backFaceOf(studioCtx, getRenderDesign()), fittingSetbackOf(getRenderDesign())).depth; // in the shallowest cabinet
    const boardFocus = () => chosenBoard(selectionState, renderState.renderCabinet?.id, { state: getRenderDesign(), chosen: getChosen() }, renderState.buildStamp);
    const drawItemDims = createItemDimensions({ geometry, renderState, interactionState, inspector, label, bindRuler, dimensionStroke, minFittingDepth, boardFocus });
    const { $, document } = dom;
    const { shapeHandle, splitHandle, shapeHandlePool, splitPool } = createShapeHandleButtons({ document, shapeInspector });
    /** Takes a handle off the model. A focused one is blurred first: its blur handler rebuilds the model, which may
     * already have removed it. */
    const dropHandle = el => {
        if (el.getRootNode?.().activeElement === el) el.blur();
        if (el.isConnected !== false) el.remove();
    };
    /** Handles belong to an explicit shape session. */
    const shapeSheetOpen = () => !!selectionState.shapeEditing;
    function placeShapeHandles() {
        if (!renderState.renderActive) {
            return;
        }
        const editing = getChosen().item < 0 && !(getChosen().divider >= 0) && shapeSheetOpen(), handles = editing ? shapeInspector.handles() : [], splits = editing ? shapeInspector.splitMarkers() : [], d = getRenderDesign().d;
        splits.forEach((q, n) => {
            const el = splitHandle(n);
            el.dataset.index = String(q.index);
            el.dataset.side = q.side;
            el.title = 'Drag along the top to choose where; tap to add a point';
            el.setAttribute('aria-label', 'Add a wardrobe shape point here. Drag along the edge to choose where; tap to divide');
            if (!el.isConnected) $('#labels').appendChild(el);
            renderState.labs.push({ p: new THREE.Vector3(q.x, q.y, q.z ?? d / 2 + 2), el, owner: renderState.Gr });
        });
        splitPool.slice(splits.length).forEach(dropHandle);
        if (editing) {
            // Tolerance is in screen pixels: convert with the current zoom.
            const near = renderState.Gr.localToWorld(new THREE.Vector3(0, 100, d / 2 + 3)), far = renderState.Gr.localToWorld(new THREE.Vector3(10, 100, d / 2 + 3));
            const A = picking.screenPoint(near), B = picking.screenPoint(far);
            shapeInspector.setScale(Math.hypot(B.x - A.x, B.y - A.y) / 10);
            const w = getRenderDesign().w, h = getRenderDesign().h, z = (shapeInspector.profileSide() === 'rear' ? -1 : 1) * (d / 2);
            const pv = shapeInspector.pivot();
            if (pv) {
                label(new THREE.Vector3(pv.x, pv.y, z), '', 'lbl pivot-dot');
            }
            const why = shapeInspector.dragReason();
            if (why) {
                // Say why the point stopped short of the pointer, beside the point.
                label(new THREE.Vector3(why.x, why.y + 12, z), why.text, 'lbl shape-reason');
            }
            for (const q of shapeInspector.dragRulers()) {
                const a = new THREE.Vector3(q.a.x, q.a.y, z), b = new THREE.Vector3(q.b.x, q.b.y, z);
                const el = label(a.clone().add(b).multiplyScalar(.5), q.text, 'lbl dim space-ruler item-dimension shape-coord');
                bindRuler(el, a, b, q.axis);
            }
            for (const g of shapeInspector.guides()) {
                // A guide across the model: horizontal for a shared height, vertical for a shared position.
                const pts = g.orient === 'h'
                    ? [new THREE.Vector3(-w / 2, g.pos, z), new THREE.Vector3(w / 2, g.pos, z)]
                    : [new THREE.Vector3(g.pos - w / 2, 0, z), new THREE.Vector3(g.pos - w / 2, h, z)];
                const material = new THREE.LineDashedMaterial({ color: new THREE.Color('#5f9f78').convertSRGBToLinear(),
                    toneMapped: false, dashSize: 3, gapSize: 5, transparent: true, opacity: .4, depthTest: false });
                const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), material);
                line.computeLineDistances();
                line.renderOrder = 16;
                renderState.Gr.add(line);
            }
            // While a point is dragged, its own panels show live length and angle; otherwise every panel shows.
            for (const q of shapeInspector.dragging() ? shapeInspector.dragMeasures() : shapeInspector.focusMeasures(true)) {
                const a = new THREE.Vector3(q.a.x, q.a.y, z), b = new THREE.Vector3(q.b.x, q.b.y, z);
                const el = label(a.clone().add(b).multiplyScalar(.5), q.text, 'lbl dim space-ruler item-dimension shape-measure');
                bindRuler(el, a, b, q.axis);
            }
        }
        handles.forEach((q, n) => {
            const el = shapeHandle(n);
            el.dataset.index = String(q.index);
            el.dataset.side = q.side;
            el.classList.toggle('rear', q.side === 'rear');
            // The handle is a plain dot; its position is read from the live rulers while dragging.
            el.textContent = '';
            el.classList.toggle('fixed-x', !q.movesX);
            el.setAttribute('aria-label', (q.side === 'rear' ? 'Rear break point ' : 'Break point ') + (q.index + 1) + ', ' + q.label + unitSuffix() + ' high. Drag or use arrow keys to move it');
            el.title = 'Drag up/down for height; left/right to ' + (q.index === 0 || q.index === handles.length / 2 - 1 ? 'change width' : 'move the break point');
            if (!el.isConnected) $('#labels').appendChild(el);
            renderState.labs.push({ p: new THREE.Vector3(q.x, q.y, q.z ?? d / 2 + 2), el, owner: renderState.Gr });
        });
        shapeHandlePool.slice(handles.length).forEach(dropHandle);
    }
    function buildCabinet() {
        renderState.buildStamp++;
        WardrobePlanner.configure(geometry.plannerConfig());
        $('#pill-menu').hidden = true;
        renderState.labs = [];
        renderState.hits = [];
        renderState.pivots = [];
        renderState.outs = [];
        renderState.ihits = [];
        renderState.itemGroups = [];
        renderState.settling = [];
        renderState.Gr = new THREE.Group();
        resources.scene.add(renderState.Gr);
        // The piece built: what its labels ask of it later, frame by frame (the Add pill: whether a shut front covers it).
        const cabinet = renderState.renderCabinet;
        // A sink or hob placed on its own is just the fixture: no carcass, sections or shadow.
        const owned = [], focused = renderState.renderActive && selectionState.focusOn;
        const own = isSingleBoardUnit(getRenderDesign()) ? createCabinetMaterials(studioCtx, resources, getRenderDesign()) : null;
        if (own) owned.push(...own.owned);
        const measure = focused ? { format: v => measureNumber(v) + unitSuffix(), label: (p, text, cls) => label(p, text, cls), bindRuler } : null;
        if (drawKitchenFixture({ studioCtx, group: renderState.Gr, design: getRenderDesign(), hitMaterial: resources.HM, panel: own?.panel, front: own?.front, M: resources.M, owned, hits: renderState.hits, measure })) {
            addCabinetLighting(getRenderDesign(), renderState.Gr);
            renderState.Gr.userData.ownedMaterials = [...owned, ...(renderState.Gr.userData.ownedMaterials ?? [])];
            renderState.Gr.updateMatrixWorld(true);
            return;
        }
        addFloorShadow(getRenderDesign(), renderState.Gr, resources.contact.material.clone());
        const rd = getRenderDesign(), { w, h, d, n } = rd, fd = fittingDepthOf(studioCtx, rd), pd = partitionDepthOf(studioCtx, rd, partitionInside(studioCtx, rd)), materials = createCabinetMaterials(studioCtx, resources, rd), { panel: mp, back: md, hardware: mh } = materials, ws = geometry.widths(), iy = interiorFloorOf(studioCtx, rd), V = THREE.Vector3, panel = panelBuilder(box, prism), shaped = !isRegularShape(rd.shape) || hasRoundedCorner(rd);
        const mf = materials.front, ma = materials.accessory;
        addCabinetLighting(getRenderDesign(), renderState.Gr);
        renderState.Gr.userData.ownedMaterials = materials.owned;
        // The carcass, then the base its methods build (a plinth frame; legs and their board, a kitchen unit's board the run's).
        // Cut as Make cuts it, with the fronts a corner's return clips (its hinge posts are where those fronts hang).
        const boards = cabinetBoards(studioCtx, getRenderDesign(), getWidthSegments());
        renderCabinetFrame(rd, box, prism, materials, boards); addCabinetVentilation(rd, box, mh);
        renderPieceMethods(rd, renderState.Gr, { box, prism, materials, boards }); renderWallStrips(rd, renderState.Gr, { box, prism, materials, boards, resources });
        /** Section-local outline of a span between the floor and the top (each following a rounded corner's curve), in
         * cabinet-centred coordinates. */
        const sectionOutline = (i, sx, x0, x1, y0 = 0) => [...geometry.floorOutline(i, x0, x1).map(p => ({ x: sx + p.x, y: iy + p.y + y0 })), ...geometry.ceilingOutline(i, x0, x1).reverse().map(p => ({ x: sx + p.x, y: iy + p.y }))];
        const dimLine = (a, b, txt, cls = 'lbl dim', axis = 'width') => {
            const el = label(a.clone().add(b).multiplyScalar(.5), txt, cls);
            bindRuler(el, a, b, axis);
            return el;
        };
        const { mod } = createFittingRenderer({ studioCtx, resources, mp, md: materials.drawer, mb: materials.drawerBottom, mf, ma, door: materials.door, geometry, h, box, d, mh,
            group: renderState.Gr, getRenderDesign, garment, handbag, trouserPullOut, faceWidths: getWidthSegments(), boards });
        const itemDims = (i, j) => drawItemDims(i, j, w, d, h, maxReach());
        const stock = wardrobePanelThickness(studioCtx, getRenderDesign()), open = openFloorsOf(getRenderDesign());
        let x = -w / 2 + stock, noFreeSpace = false;
        const fixedFronts = fixedTopFronts(studioCtx, rd);
        ws.forEach((sw, i) => {
            // While the skeleton is edited on a phone, the model shows only the panels and their handles.
            const shapeFocus = shapeSheetOpen();
            const selected = !shapeFocus && renderState.renderActive && selectionState.focusOn && i === getChosen().bay;
            const cx = x + sw / 2, sel = selected && inspector.inside(), H = geometry.ih(i), foot = open.has(i) ? iy : 0; // open to the room's floor, it runs down to it
            const shade = foot ? Math.max(0, FOOT_ROOM_CM - iy) : 0, outline = sectionOutline(i, x, 0, sw, -foot); // its back, and the shade on it, start over the feet
            const aoMaterial = new THREE.MeshBasicMaterial({ map: resources.aoTexture, opacity: .48, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
            const ao = shaped ? flatShape(sectionOutline(i, x, 0, sw, shade), aoMaterial) : new THREE.Mesh(new THREE.PlaneGeometry(sw, H - shade), aoMaterial);
            if (shaped) ao.position.z = -d / 2 + .9;
            else ao.position.set(cx, iy + (H + shade) / 2, -d / 2 + .9);
            renderState.Gr.add(ao);
            let hb;
            if (shaped) {
                hb = prism(outline, d, 0, resources.HM);
                hb.castShadow = hb.receiveShadow = false;
            }
            else {
                hb = new THREE.Mesh(new THREE.BoxGeometry(sw, H + foot, d), resources.HM);
                hb.position.set(cx, iy + (H - foot) / 2, 0);
                renderState.Gr.add(hb);
            }
            hb.userData.i = i;
            renderState.hits.push(hb);
            const ho = shaped ? flatShape(sectionOutline(i, x, .25, sw - .25, .25 - foot), new THREE.MeshBasicMaterial({ color: 0xfff3d9, transparent: true, opacity: .045, depthWrite: false })) : resources.softArea(sw - .5, H + foot - .5, .15, .045);
            if (shaped) ho.position.z = d / 2 + .1;
            else ho.position.set(cx, iy + (H - foot) / 2, d / 2 + .1);
            ho.visible = false;
            ho.renderOrder = 9;
            ho.userData.highlight = true; // drawn over what is there, never what a tap meets (scene-picking.js drawnUnder)
            renderState.Gr.add(ho);
            renderState.outs[i] = ho;
            const lay = geometry.computeLayout(i), thickness = wardrobeShelfThickness(studioCtx, getRenderDesign());
            const rects = geometry.sectionDividers(i).map(q => ({ ...geometry.dividerRect(q), orientation: q.orientation }));
            const panels = fittingPanels(lay.map((q, j) => ({ ...q, k: getRenderDesign().secs[i][j].k, thickness: wardrobeShelfThickness(getRenderDesign().secs[i][j], getRenderDesign()) })), iy,
                (x0, x1) => iy + geometry.ceilingTop(i, x0, x1), sectionDividerBoards(rects, iy), sectionUprights(sw, rects, iy), thickness, b => geometry.boardUnder(i, b));
            if (!shaped) shadeSection(aoMaterial, sw, H - shade, [...rects,
                ...panels.flatMap(p => [...p.top, ...p.bottom, ...p.side].map(b => ({ ...b, y0: b.y0 - iy, y1: b.y1 - iy })))].map(b => ({ ...b, y0: b.y0 - shade, y1: b.y1 - shade })));
            const slabIn = (bx, w0, h0, dep, cx0, cy0, z, m, g) => {
                let last = null;
                for (const poly of geometry.cutOutline(i, cx0 - w0 / 2 - bx, cx0 + w0 / 2 - bx, cy0 - h0 / 2, cy0 + h0 / 2)) {
                    last = panel(poly.map(p => ({ x: p.x + bx, y: p.y })), dep, z, m, g);
                }
                return last;
            };
            const cutFor = (fit, ix0) => fit?.cut ? {
                core: { x0: fit.core.x0 - ix0, x1: fit.core.x1 - ix0, h: fit.core.y1 - fit.core.y0 },
                slab: (w0, h0, dep, cx0, cy0, z, m, g) => slabIn(x, w0, h0, dep, cx0, cy0, z, m, g),
                clearAt: (a, b) => iy + geometry.ceilingIn(i, a - x, b - x),
            } : undefined;
            /** Flat or extruded outline of a fitting as cut by the top (highlight and picking). */
            const cutShape = (x0, x1, y0, y1) => geometry.cutOutline(i, x0, x1, y0, y1).map(poly => poly.map(p => ({ x: p.x + x, y: p.y })));
            getRenderDesign().secs[i].forEach((it, j) => {
                const hh = it.h, isel = sel && getChosen().item === j, pos = lay[j] || { y0: iy, w: WardrobePlanner.itemWidth(it, sw), off: undefined };
                const iwd = pos.w, iy0 = pos.y0, ix = cx - sw / 2 + (pos.off !== undefined ? pos.off : (sw - iwd) / 2) + iwd / 2, start = renderState.Gr.children.length;
                const localX = ix - x - iwd / 2;
                const local = span => ({...span,x0:span.x0-localX,x1:span.x1-localX});
                const fit = lay[j] ? geometry.itemFit(i, lay[j], it) : null, cut = cutFor(fit, pos.x0);
                mod(it, ix, iy0, iwd, geometry.boxSupported(i, j, lay, iy), geometry.boxCapped(i, j, lay), panels[j].top.map(local), panels[j].bottom.map(local), panels[j].support.map(local), pos.x0 === undefined ? undefined : iy + geometry.ceilingTop(i, pos.x0, pos.x1), cut,
                    panels.flatMap(p => p.side).filter(s => s.y0 < iy0 + hh && s.y1 > iy0 && s.x1 > pos.x0 && s.x0 < pos.x1).map(local), panels[j].front);
                const group = Object.assign(new THREE.Group(), { userData: { fittingOf: { i, j } } }), parts = renderState.Gr.children.slice(start);
                parts.forEach(o => group.add(o));
                renderState.Gr.add(group);
                const outline = cut ? cutShape(pos.x0, pos.x1, iy0, iy0 + hh)[0] : null;
                let im;
                if (outline) {
                    im = prism(outline, d, 0, resources.HM);
                    im.castShadow = im.receiveShadow = false;
                }
                else {
                    im = new THREE.Mesh(new THREE.BoxGeometry(iwd, hh, d), resources.HM);
                    im.position.set(ix, iy0 + hh / 2, 0);
                    renderState.Gr.add(im);
                }
                im.userData = { i, j, parts: group }; // taken only where its drawing is seen (scene-picking.js drawnUnder)
                renderState.ihits.push(im);
                const io = outline ? flatShape(cutShape(pos.x0 + .2, pos.x1 - .2, iy0 + .2, iy0 + hh - .2)[0] ?? outline, new THREE.MeshBasicMaterial({ color: 0xfff3d9, transparent: true, opacity: isel ? .22 : .04, depthWrite: false })) : resources.softArea(iwd - .4, hh - .4, .15, isel ? .22 : .04);
                if (outline) io.position.z = d / 2 + .2;
                else io.position.set(ix, iy0 + hh / 2, d / 2 + .2);
                io.visible = isel;
                io.userData = { s: isel, highlight: true };
                io.renderOrder = 13;
                renderState.Gr.add(io);
                im.userData.o = io;
                renderState.itemGroups.push({ it, i, j, group, x: ix, y: iy0, hit: im });
                if (isel) itemDims(i, j);
            });
            panels.forEach((p, j) => {
                const now = getRenderDesign(), sd = besideInnerFrontDepth(d, frontInside(studioCtx, now), backFaceOf(studioCtx, now), innerFrontFit(now), innerFrontThickness(studioCtx, now, now.secs[i][j]));
                for (const s of p.side) box(s.x1 - s.x0, s.y1 - s.y0, sd.depth, x + (s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, sd.centre, mp);
            });
            geometry.sectionDividers(i).forEach(q => {
                const j = getRenderDesign().dividers.indexOf(q), r = geometry.dividerRect(geometry.clampDivider(q));
                const cx = x + (r.x0 + r.x1) / 2, cy = iy + (r.y0 + r.y1) / 2, boardCut = geometry.boardFit(i, r, q.orientation)?.cut;
                const roofFit = q.orientation === 'vertical' && (q.roofFit ?? (q.want !== undefined
                    && q.want >= geometry.ceilingTop(i, 0, sw) - .5 && r.y1 >= geometry.ceilingIn(i, r.x0, r.x1) - .05));
                const roof = roofFit ? roofDividerMesh(getRenderDesign(), x + w / 2 + r.x0, x + w / 2 + r.x1, iy + r.y0, mp) : null;
                if (roof) renderState.Gr.add(roof);
                // Drawn as it is cut: a loose shelf clear of the boards beside it, one between drawers behind their fronts.
                const cutBoard = !roof && !boardCut && q.orientation === 'horizontal'
                    ? boards.find(b => b.name === 'Shelf' && Math.abs(b.y0 - (iy + r.y0)) < .05 && b.x0 >= x + w / 2 + r.x0 - .5 && b.x1 <= x + w / 2 + r.x1 + .5)
                    : null;
                const panel = roof ? null
                    : cutBoard ? box(cutBoard.x1 - cutBoard.x0, cutBoard.y1 - cutBoard.y0, cutBoard.z1 - cutBoard.z0,
                        (cutBoard.x0 + cutBoard.x1 - w) / 2, (cutBoard.y0 + cutBoard.y1) / 2, (cutBoard.z0 + cutBoard.z1 - d) / 2, mp)
                    : boardCut ? (slabIn(x, r.x1 - r.x0, r.y1 - r.y0, fd.depth, cx, cy, fd.centre, mp), null)
                    : box(r.x1 - r.x0, r.y1 - r.y0, fd.depth, cx, cy, fd.centre, mp);
                // Picking follows the cut roof, including the taller front/rear area.
                const vr = geometry.visibleRect(q), vcx = x + (vr.x0 + vr.x1) / 2, vcy = iy + (vr.y0 + vr.y1) / 2;
                const hit = new THREE.Mesh(roof ? roof.geometry.clone() : new THREE.BoxGeometry(Math.max(5, vr.x1 - vr.x0), Math.max(5, vr.y1 - vr.y0), d), resources.HM);
                if (!roof) hit.position.set(vcx, vcy, 0);
                hit.userData = { i, divider: j };
                renderState.Gr.add(hit);
                renderState.ihits.push(hit);
                if (renderState.renderActive && selectionState.focusOn && getChosen().divider === j) {
                    const front = fd.z1 - d / 2, a = new V(x + vr.x0, iy + vr.y0, front), b = new V(x + vr.x1, iy + vr.y1, front), outline = dimensionStroke([a, new V(b.x, a.y, front), new V(b.x, a.y, front), b, b, new V(a.x, b.y, front), new V(a.x, b.y, front), a]);
                    const hor = q.orientation === 'horizontal', ra = hor ? new V(x + vr.x0, iy + vr.y0, front) : new V(x + vr.x1, iy + vr.y0, front), rb = hor ? new V(x + vr.x1, iy + vr.y0, front) : new V(x + vr.x1, iy + vr.y1, front);
                    const el = label(ra.clone().add(rb).multiplyScalar(.5), (hor ? 'W ' : 'H ') + measureNumber(hor ? vr.x1 - vr.x0 : vr.y1 - vr.y0) + unitSuffix(), 'lbl dim space-ruler item-dimension');
                    sceneMeasurementBadge(el, { kind: 'board-size', index: j, axis: hor ? 'w' : 'h' }, hor ? 'Shelf width' : 'Divider height',
                        hor ? vr.x1 - vr.x0 : vr.y1 - vr.y0, hor ? 'horizontal' : 'vertical');
                    bindRuler(el, ra, rb, hor ? 'under' : 'height');
                    const sizeEntry = renderState.labs[renderState.labs.length - 1], da = new V(x + vr.x0, iy + vr.y0, fd.z0 - d / 2), db = new V(x + vr.x0, iy + vr.y0, fd.z1 - d / 2), depthLabel = label(da.clone().add(db).multiplyScalar(.5), 'D ' + measureNumber(fd.depth) + unitSuffix(), 'lbl dim space-ruler item-dimension');
                    sceneMeasurementBadge(depthLabel, { kind: 'board-size', index: j, axis: 'd' }, 'Board depth', fd.depth, 'horizontal', minFittingDepth(), 78);
                    bindRuler(depthLabel, da, db, 'depth');
                    const depthEntry = renderState.labs[renderState.labs.length - 1], clearances = createDividerClearances(j, x);
                    renderState.dividerVisuals[j] = { panel, hit, outline, sizeEntry, depthEntry, clearances, baseX: x };
                }
            });
            // A chosen door is measured itself (door-dimensions.ts), never the room behind it.
            const onDoor = sel && createDoorDimensions({ studioCtx, dimLine, renderState, selectionState })(cabinet);
            const chosenSpace = sel && !onDoor && getChosen().item < 0 && !(getChosen().divider >= 0) && !selectionState.placingDoors ? geometry.sectionSpaceMeasurements(i, getChosen().space) : null;
            // A section its fittings fill has no opening to measure: the piece's own sizes show instead, never a 0.
            if (chosenSpace && (chosenSpace.w <= .1 || chosenSpace.h <= .1)) noFreeSpace = true;
            else if (chosenSpace) {
                // Net clear opening of the selected space. Under a slope the height runs from lowest to tallest, and its
                // ruler stands where the space is tallest so it never pokes through the top.
                const space = chosenSpace, sx = x + space.x0, ex = x + space.x1, zf = d / 2, under = space.foot, from = space.y0 - under, cls = 'lbl dim space-ruler net';
                const tall = space.sloped ? geometry.spaceTallest(i, space) : { x: space.x1, h: space.h }, hx = x + tall.x, f = measureNumber;
                dimLine(new V(sx, from, zf), new V(ex, from, zf), 'W ' + f(space.w) + unitSuffix(), cls, 'width');
                dimLine(new V(hx, from, zf), new V(hx, space.y0 + tall.h, zf), 'H ' + (space.sloped ? f(space.hMin + under) + '–' : '') + f(tall.h + under) + unitSuffix(), cls, 'height');
                dimLine(new V(sx, from, fd.z0 - d / 2), new V(sx, from, fd.z1 - d / 2), 'D ' + f(space.dep) + unitSuffix(), cls, 'depth');
            }
            else if (!sel && getChosen().item < 0) {
                ho.userData.label = label(new V(cx, iy + H + stock + 8, d / 2), 'W ' + measureNumber(sw) + unitSuffix(), 'lbl dim hover-dim net');
            }
            if (selected && getChosen().item < 0 && !(getChosen().divider >= 0) && !interactionState.moveMode && !selectionState.placingDoors)
                placeSpaceAddButton({ dom, geometry, space: getChosen().space, chooseSpace, inspector, renderState, V, i, x, d, iy,
                    covered: (px, py) => !!cabinet && (picking.frontBlocks(cabinet, px, py) || picking.slidingCovers(cabinet, px, py))
                        || fixedFronts.some(f => px + rd.w / 2 > f.x0 && px + rd.w / 2 < f.x1 && py > f.y0 && py < f.y1), seam: doorFit(studioCtx, getRenderDesign()).reveal });
            if (chosenSpace) {
                const from = chosenSpace.y0 - chosenSpace.foot; let glow;
                if (chosenSpace.sloped) {
                    // A space under a slope glows only where it is actually clear.
                    const y0 = from - iy + .4, top = geometry.ceilingOutline(i, chosenSpace.x0 + .4, chosenSpace.x1 - .4).map(p => ({ x: x + p.x, y: iy + Math.min(p.y, chosenSpace.y1 - iy) - .4 })).reverse();
                    glow = flatShape([{ x: x + chosenSpace.x0 + .4, y: iy + y0 }, { x: x + chosenSpace.x1 - .4, y: iy + y0 }, ...top], new THREE.MeshBasicMaterial({ color: 0xfff3d9, transparent: true, opacity: .075, depthWrite: false }));
                    glow.position.z = d / 2 + .15;
                }
                else {
                    glow = resources.softArea(Math.max(.1, chosenSpace.w - .8), Math.max(.1, chosenSpace.y1 - from - .8), .1, .075);
                    glow.position.set(x + (chosenSpace.x0 + chosenSpace.x1) / 2, (from + chosenSpace.y1) / 2, d / 2 + .15);
                }
                glow.userData.highlight = true;
                renderState.Gr.add(glow);
            }
            x += sw;
            if (i < n - 1) {
                // Partitions render directly from compiled `boards` when not rear-sloped so stock-sheet split seams match Make.
                const standing = boards.find(b => b.name === 'Partition' && Math.abs(b.x0 - (x + w / 2)) < .05), cutPart = !resolveShape(studioCtx, rd).back ? standing : null, along = standing ?? pd;
                if (cutPart?.outline) panel(cutPart.outline.map(p => ({ x: p.x - w / 2, y: p.y })), cutPart.z1 - cutPart.z0, (cutPart.z0 + cutPart.z1 - d) / 2, mp);
                else if (cutPart) box(cutPart.x1 - cutPart.x0, cutPart.y1 - cutPart.y0, cutPart.z1 - cutPart.z0, (cutPart.x0 + cutPart.x1 - w) / 2, (cutPart.y0 + cutPart.y1) / 2, (cutPart.z0 + cutPart.z1 - d) / 2, mp);
                else renderUpright(getRenderDesign(), x + w / 2, x + w / 2 + stock, standing?.y0 ?? iy, along.z1 - along.z0, mp, box, prism, (along.z0 + along.z1 - d) / 2);
                x += stock;
            }
        });
        if (renderState.renderActive && ((selectionState.showDimensions && !selectionState.placingDoors && selectionState.focusOn && getChosen().item < 0 && (!inspector.inside() || noFreeSpace)) || selectionState.editingSize)) {
            const segments = getWidthSegments(), split = segments.length > 1;
            if (split) for (const s of segments) {
                // Round the shared stops once, as the technical drawings do, so displayed mm add to the total.
                const value = (Math.round(s.to * 10) - Math.round(s.from * 10)) / 10;
                const text = s.strip ? 'Strip ' : s.covered ? (s.from === 0 || s.to === w ? 'To edge ' : 'Return W ') : 'W ';
                if (value <= 0) continue;
                const el = dimLine(new V(s.from - w / 2, 0, d / 2), new V(s.to - w / 2, 0, d / 2), text + measureNumber(value) + unitSuffix(), 'lbl dim corner-width', 'under');
                decorateMeasurementBadge(el, { id: 'corner-width-' + s.from, value, orientation: 'horizontal', readOnly: true,
                    label: s.strip ? 'Fixed installation strip width' : s.covered ? 'Covered cabinet width at return' : 'Exposed cabinet surface width' });
            }
            // The Size tool still edits the whole carcass. A surface segment must never resize it as if it were the total.
            if (!split || selectionState.editingSize) {
                const z = split ? -d / 2 : d / 2;
                dimLine(new V(-w / 2, 0, z), new V(w / 2, 0, z), (split ? 'Overall W ' : 'W ') + measureNumber(w) + unitSuffix(), 'lbl dim dimension-scrubber scrub-w', 'under');
            }
            const top = resolveShape(studioCtx, getRenderDesign()).top, left = top[0].y, right = top[top.length - 1].y, f = measureNumber;
            dimLine(new V(-w / 2, 0, d / 2), new V(-w / 2, left, d / 2), 'H ' + f(left) + unitSuffix(),
                'lbl dim dimension-scrubber ' + (Math.abs(right - left) > .05 ? 'scrub-h-left' : 'scrub-h'), 'height-left');
            if (Math.abs(right - left) > .05) {
                dimLine(new V(w / 2, 0, d / 2), new V(w / 2, right, d / 2), 'H ' + f(right) + unitSuffix(), 'lbl dim dimension-scrubber scrub-h-right', 'height');
            }
            // The wardrobe depth remains available on the model alongside width and height.
            dimLine(new V(w / 2, 0, -d / 2), new V(w / 2, 0, d / 2), 'D ' + measureNumber(d) + unitSuffix(), 'lbl dim dimension-scrubber scrub-d', 'depth');
        }
        // The project's max reach, or its own user's (nothing to type), on the selected piece when it rises to that height.
        const reach = maxReach(), cabinetY = renderState.renderCabinet?.y || 0;
        if (renderState.renderActive && selectionState.focusOn && reach !== undefined && cabinetY + h >= reach - 25) {
            const ry = reach - cabinetY, reachGeo = new THREE.BufferGeometry().setFromPoints([new V(-w / 2 - 5, ry, d / 2 + 5), new V(w / 2 + 5, ry, d / 2 + 5)]), reachLine = new THREE.Line(reachGeo, new THREE.LineDashedMaterial({ color: new THREE.Color('#75664f').convertSRGBToLinear(), toneMapped: false, dashSize: 3, gapSize: 2, transparent: true, opacity: .9, depthTest: false }));
            reachLine.computeLineDistances();
            reachLine.renderOrder = 15; renderState.Gr.add(reachLine);
            const reachLabel = label(new V(w / 2 + 5, ry, d / 2 + 5), 'Max reach ' + measureNumber(reach) + unitSuffix(), 'lbl dim reach-dimension');
            sceneMeasurementBadge(reachLabel, { kind: 'reach' }, 'Max reach height', reach, 'vertical', 100, 250);
            renderState.labs[renderState.labs.length - 1].reachFrom = new V(-w / 2 - 5, ry, d / 2 + 5);
        }
        renderState.pivots = renderCabinetDoors(getRenderDesign(), ws, renderState.Gr, box, prism, resources, materials.door, mh, { selection: selectionState, piece: renderState.renderCabinet }, renderState.itemGroups, getWidthSegments(), getSideRoom(), boards);
        placeShapeHandles();
        const design = getRenderDesign();
        productContact(renderState.Gr, null, new THREE.Vector3(0, design.h/2, 0), Math.max(100, design.w, design.h, design.d));
    }
    /** The insertion cursors are editor state, not the design: when only they moved, the build is skipped, so
     * their markers are moved here to where the shape inspector now puts them. */
    function moveSplitHandles() {
        if (!renderState.renderActive || getChosen().item >= 0 || getChosen().divider >= 0 || !shapeSheetOpen()) return;
        const d = getRenderDesign().d;
        shapeInspector.splitMarkers().forEach((q, n) => {
            const entry = splitPool[n] && renderState.labs.find(l => l.el === splitPool[n]);
            if (entry) entry.p.set(q.x, q.y, q.z ?? d / 2 + 2);
        });
    }
    return { buildCabinet, moveSplitHandles };
}
