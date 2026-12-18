import { madeOutline } from './front-rounded-3d';
import { registerFront } from './front-animation';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { BufferGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Path, Shape, ShapeGeometry, Vector2, Vector3 } from 'three';
import type { Material, Object3D } from 'three';
import type { EditorState } from '../../application/projects/editor-scene';
import type { BoxBuilder, PrismBuilder } from './frame-geometry';
import { meshBoundsIn, panelBuilder } from './frame-geometry';
import { handleMesh } from './hardware';
import { findHandleFinish, handlePlacement, resolveLeafHandle } from '../../domain/wardrobe/handles';
import { doorHandleHeight, frontRevealOf } from '../../domain/wardrobe/front-values';
import { createDecorMaterial } from './cabinet-materials';
import { getDecor } from '../../domain/materials/decor-catalog';
import { cabinetDoorLeaves, doorBottom, doorFit, doorTop, hingeEdge, leafClamped, leafThickness } from '../../domain/wardrobe/door-layout';
import { dividerBoardRect, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { type SideRoom } from '../../domain/wardrobe/hinges';
import { solveDoorHinges } from '../../domain/wardrobe/door-hinges';
import { buildHingeConfig, hingeFixedBox } from '../../domain/wardrobe/hinge-kinematics';
import { createHingeAssembly3D, type HingeAssembly3D } from './hinge-3d';
import { hasTrait } from '../../domain/wardrobe/fittings';
import { drawerPull } from '../../domain/make/front-motions';
import { slidingPart } from './drawer-slide';
import { swingingFronts } from './front-swing';
import { frontMotionKind, kitchenFrontMotion, kitchenFrontSwings, piecefronts, type Front } from '../../domain/drawings/fronts';
import { hangsItsFront } from '../../domain/kitchen/fitting-fronts';
import { tiltAngle } from '../../domain/make/front-motions';
import { leafKey, madeStyle, parseLeafKey, styleGrips, type FrontStyle, type LeafHandleOverride } from '../../domain/wardrobe/front-styles';
import { frontLeafOf } from '../../domain/wardrobe/front-geometries';
import { styledPanel, styleLines } from './front-style-geometry';
import { boardSeed } from './board-geometry';
import { decorateFront, frameMetal } from './front-surface';
import { chosenLeaf, type createSelectionState } from '../editor/selection-state.js';
import { renderDoorSpaces, type DoorDraft } from './door-spaces';
import { renderSlidingDoors } from './sliding-door-renderer';
import { slides } from '../../domain/wardrobe/sliding-doors';
import { clipToFaceWidths } from '../../domain/kitchen/owned-fronts';
import type { FaceWidth } from '../../domain/kitchen/corner-widths';
import { FRONT_TYPES, frontHangsOn, type FrontTypeKey } from '../../domain/wardrobe/front-types';
import { APPLIANCE_KIT_ENTRY, HINGE_ENTRY } from '../../domain/hardware/hardware-registry';
import { cabinetBoards, type MountedBoard } from '../../domain/drawings/cabinet-boards';
import { hasHingeUpright } from '../../domain/drawings/hinge-posts';
import { applianceKit, liftStays } from './front-mechanism-3d';
/** Render door leaves and identify each moving front in its cabinet's closed frame. */
export function renderCabinetDoors(design: EditorState, widths: readonly number[], group: Object3D, box: BoxBuilder, prism: PrismBuilder, resources: Parameters<typeof createDecorMaterial>[0], panel: Material, hardware: Material,
    picked?: { selection: ReturnType<typeof createSelectionState>; wardrobe: number | undefined; placing?: false | { readonly draft: DoorDraft | null } },
    items: readonly { readonly it: { readonly k: string }; readonly group: Object3D; readonly hit?: Object3D }[] = [],
    /** A kitchen unit's widths along its face as it stands in a corner (corner-widths.ts): a door a return covers is a fixed panel there. */
    faceWidths: readonly FaceWidth[] = [],
    /** Room beside the piece as it stands (room-pieces.ts `sides`): a door at an end by a wall takes the wide hinge, as Make
     * and the door's Details choose it (resolveHinge). */
    sides?: SideRoom,
    /** The piece's boards as cut (cabinet-boards.ts): the uprights and hinge posts its doors hang from. */
    boards: readonly MountedBoard[] = cabinetBoards(design, faceWidths)): Object3D[] {
    const pivots: Object3D[] = [];
    // Only what travels slides: a drawer's front, box and runner members (drawer-slide.ts), never the boards round it; a
    // kitchen fitting whose own front slides out (kitchenFrontMotion: a hob's drawer too). A pull-out behind a door that
    // swings (a blind corner's trays) opens by its door.
    const slidesOut = (k: string) => (hasTrait(k, 'pullout') || kitchenFrontMotion(k) === 'slide') && !kitchenFrontSwings(k);
    for (const { group: fitting, hit, it } of items.filter(x => slidesOut(x.it.k))) {
        const { part, travel } = slidingPart(fitting, drawerPull(design));
        part.userData.item = it;
        registerFront(part, group, { kind: 'slide', by: travel }, undefined, hit);
        pivots.push(part);
    }
    // A kitchen fitting's own doors swing on their hinges and its flap or drop-down door tilts about its edge
    // (front-swing.ts), each on its own: a split fridge opens door by door.
    for (const { group: fitting, it } of items) for (const { pivot, swing } of swingingFronts(fitting)) {
        pivot.userData.item = it;
        pivot.userData.part = swing.part;
        registerFront(pivot, group, 'dir' in swing ? { kind: 'swing', dir: swing.dir, angle: swing.angle, pivot: [pivot.position.x, pivot.position.z] }
            : { kind: 'tilt', edge: swing.tilt, angle: swing.angle, pivot: [pivot.position.y, pivot.position.z] });
        pivots.push(pivot);
    }
    // Placing doors on the chosen piece: its open spaces and the drag (door-spaces.ts).
    if (picked?.placing) renderDoorSpaces(design, widths, group, picked.placing.draft);
    // The fronts its fittings hang on the carcass (a fridge's doors, a flap, a blind corner's door and blind panel, a cover):
    // leaves of the fronts model as a unit door is (drawings/fronts.ts), drawn, swung and chosen as one.
    const hung = hungFittingLeaves(design, faceWidths);
    if (design.doors === 'none' && !hung.length)
        return pivots;
    // Sliding doors run across the whole front on their tracks (sliding-door-renderer.ts).
    if (design.doors !== 'none' && slides(design)) return [...pivots, ...renderSlidingDoors(design, group, box, prism, resources, panel, hardware)];
    const build = panelBuilder(box, prism), fit = doorFit(design), chosen = picked ? chosenLeaf(picked.selection, picked.wardrobe, design) : null;
    const material = design.doors === 'glass' && !panel.userData.glassStyle ? resources.M('#a9d4f0', { transparent: true, opacity: .28, roughness: .1 }) : panel;
    // A leaf in its own decor (a glass or mirror leaf among wood ones): one material per decor, owned by the group.
    const own = new Map<string, Material>();
    // An aluminium front's frame, in the fittings' metal (front-surface.ts frameMetal): one material for the piece's leaves.
    let metal: Material | undefined;
    const frameOf = () => metal ??= (m => { ((group.userData.ownedMaterials ??= []) as Material[]).push(m); return m; })(frameMetal(panel));
    const leafMaterial = (id: string | undefined) => {
        if (!id) return material;
        let m = own.get(id);
        if (!m) {
            m = createDecorMaterial(resources, getDecor(id));
            if (panel.userData.frameColor) m.userData.frameColor = panel.userData.frameColor;
            own.set(id, m);
            ((group.userData.ownedMaterials ??= []) as Material[]).push(m);
        }
        return m;
    };
    // The reveal round each leaf as it reads: the leaf's banded front edge in shadow. A line is a pixel wide at any
    // distance, so the gap between leaves (2 to 4 mm, under a pixel at the default framing) shows as an unbroken dark
    // line by day and by night instead of flickering in and out between pixels.
    const reveal = new LineBasicMaterial({ color: 0x0c0907, transparent: true, opacity: .8 });
    const hingeSteel = resources.M('#b2b7be', { roughness: .35, metalness: .72 });
    const hingePin = resources.M('#6f747b', { roughness: .42, metalness: .65 });
    ((group.userData.ownedMaterials ??= []) as Material[]).push(reveal, hingeSteel, hingePin);
    // The leaves as they hang, clipped where a corner's return covers them (owned-fronts.ts clipToFaceWidths, as the drawings clip them).
    const stock = wardrobePanelThickness(design), leaves: HungLeaf[] = [...design.doors === 'none' ? [] : clipToFaceWidths(cabinetDoorLeaves(design, widths)
        .map(l => ({ ...l, key: leafKey(l.bay, l.row, l.leaf), opening: leafKey(l.bay, l.row), opens: unitOpens(l.type), hangsOn: frontHangsOn(l.type ?? 'hinged', false), name: 'Door' })), faceWidths), ...hung];
    // Upright inner faces in cabinet-local X (from left outer face): bay boundaries + vertical dividers.
    const bayBounds: { x0: number; x1: number }[] = [];
    let bayX = stock;
    for (const sw of widths) { bayBounds.push({ x0: bayX, x1: bayX + sw }); bayX += sw + stock; }
    const uprightFaces = (bay: number, left: boolean, edgeXFromLeft: number): number => {
        const b = bayBounds[bay] ?? { x0: stock, x1: design.w - stock };
        const candidates = [left ? b.x0 : b.x1, ...boards.filter(q => q.name === 'Hinge post').map(q => left ? q.x1 : q.x0)];
        for (const div of design.dividers) {
            if (div.i !== bay || div.orientation !== 'vertical') continue;
            const r = dividerBoardRect(design, div);
            candidates.push(b.x0 + (left ? r.x1 : r.x0));
        }
        return candidates.sort((p, q) => Math.abs(p - edgeXFromLeft) - Math.abs(q - edgeXFromLeft))[0]!;
    };
    // Extra viewport-only obstructions (e.g. unmodeled test props or baskets without fronts) merged with `boards` in `solveDoorHinges`.
    const extraBlockedByBay = new Map<number, [number, number][]>();
    const addExtra = (bay: number, y0: number, y1: number) => {
        if (bay < 0) return;
        (extraBlockedByBay.get(bay) ?? (extraBlockedByBay.set(bay, []), extraBlockedByBay.get(bay)!)).push([y0, y1]);
    };
    for (const { group: fg } of items.filter(x => hasTrait(x.it.k, 'pullout'))) {
        for (const box of meshBoundsIn(fg, group)) {
            const cx = (box.x0 + box.x1) / 2 + design.w / 2;
            const bay = bayBounds.findIndex(b => cx >= b.x0 - .1 && cx <= b.x1 + .1);
            addExtra(bay, box.y0, box.y1 + stock);
        }
    }
    for (const box of meshBoundsIn(group, group)) {
        const bh = box.y1 - box.y0;
        if (bh <= 0.1 || bh > 4.0 || box.z1 < design.d / 2 - 12 || box.y0 < 12 || box.y1 > design.h - 4) continue;
        const x0 = box.x0 + design.w / 2, x1 = box.x1 + design.w / 2;
        bayBounds.forEach((b, bay) => { if (x1 > b.x0 + 1 && x0 < b.x1 - 1) addExtra(bay, box.y0, box.y1); });
    }
    // Track plate heights per upright and per 2-door opening so pairs stay aligned and shared partitions stagger cleanly.
    const usedPlates = new Map<string, number[]>(), openingStations = new Map<string, readonly number[]>();
    const uprightKeyOf = (bay: number, left: boolean, edgeX: number) =>
        String(Math.round((uprightFaces(bay, left, edgeX) - (left ? stock / 2 : -stock / 2)) * 10));
    const boardForLeaf = (area: HungLeaf, leafTop: number, t: number): MountedBoard => {
        const match = boards.find(b => (b.stock === 'door' || b.stock === 'front')
            && Math.abs(b.x0 - area.x0) < .2 && Math.abs(b.x1 - area.x1) < .2 && Math.abs(b.y0 - area.y0) < .2);
        if (match) return match;
        const z = design.d + fit.standoff;
        return {
            name: 'Door', stock: 'door', role: 'door',
            x0: area.x0, x1: area.x1, y0: area.y0, y1: leafTop, z0: z - t / 2, z1: z + t / 2,
            cut: { length: leafTop - area.y0, width: area.x1 - area.x0, thickness: t }, edges: 'L2 W2',
            ...(area.decorId ? { decorId: area.decorId } : {}),
        };
    };
    /** The chosen front's look (cabinet-layout-renderer's for a fitting), laid over its face so it moves with it, and framed:
     * a border just inside its edge, so which front is chosen reads at a glance, on a phone too. */
    function chosenLook(outline: readonly { x: number; y: number }[], on: Object3D) {
        const look = new MeshBasicMaterial({ color: 0xfff3d9, transparent: true, opacity: .22, depthWrite: false });
        ((group.userData.ownedMaterials ??= []) as Material[]).push(look);
        const glow = build(outline, .15, .1, look, on);
        glow.castShadow = glow.receiveShadow = false;
        glow.renderOrder = 9;
        const xs = outline.map(p => p.x), ys = outline.map(p => p.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        const band = Math.min(2.4, (Math.max(...xs) - Math.min(...xs)) / 7), ring = new Shape(outline.map(p => new Vector2(p.x, p.y)));
        ring.holes.push(new Path(outline.map(p => new Vector2(p.x + (p.x < cx ? band : -band), p.y + (p.y < cy ? band : -band))).reverse()));
        const frameLook = new MeshBasicMaterial({ color: 0x2a2520, transparent: true, opacity: .72, depthWrite: false });
        ((group.userData.ownedMaterials ??= []) as Material[]).push(frameLook);
        const frame = new Mesh(new ShapeGeometry(ring), frameLook);
        frame.position.z = .25; frame.renderOrder = 10;
        on.add(frame);
    }
    /** The reveal round a flat leaf (a lift-up front, a fixed panel), drawn as a hinged door's is, so it reads as a front
     * and not as the carcass behind it. */
    function revealRound(outline: readonly { x: number; y: number }[], parent: Object3D) {
        const z = .02, points = outline.flatMap((p, k) => { const q = outline[(k + 1) % outline.length]!; return [new Vector3(p.x, p.y, z), new Vector3(q.x, q.y, z)]; });
        const edge = new LineSegments(new BufferGeometry().setFromPoints(points), reveal);
        edge.userData.reveal = true;
        parent.add(edge);
    }
    /** A lift-up front: hung by its top edge, it tilts up as far as its lift fitting opens (tiltAngle), its handle along its
     * bottom edge, the edge it is lifted by, where Make drills it (handlePlacement). */
    function liftUp(area: HungLeaf): Object3D {
        const t = leafThickness(design, area), face = leafMaterial(area.decorId), pivot = new Group(), left = -design.w / 2;
        pivot.position.set(0, area.y1, design.d / 2 + fit.standoff + t / 2);
        const outline = [{ x: area.x0, y: area.y0 }, { x: area.x1, y: area.y0 }, { x: area.x1, y: area.y1 }, { x: area.x0, y: area.y1 }]
            .map(p => ({ x: p.x + left, y: p.y - area.y1 }));
        const style = madeStyle({ ...design, materials: resolveMaterials(design) }, area.decorId, area.style, frontLeafOf(outline));
        if (!styledPanel(outline, t, -t / 2, style, { face, metal: frameOf, infill: leafMaterial }, pivot, { offsetCm: area.x0, seed: boardSeed(area.x0, area.y1, 0) })) {
            build(outline, t, -t / 2, face, pivot);
            decorateFront(outline, t, -t / 2, face, pivot);
        }
        revealRound(outline, pivot);
        const handle = resolveLeafHandle(resolveMaterials(design), area.handle), pull = styleGrips(style) ? null : handleMesh(handle, area.x1 - area.x0, hardware, false);
        if (pull) {
            const at = handlePlacement({ x0: area.x0, x1: area.x1, y0: area.y0, y1: area.y1, door: false, bottom: true }, handle, doorHandleHeight(design));
            pull.position.set(at.x + left, at.y - area.y1, 0);
            pivot.add(pull);
        }
        pivot.userData.leaf = area.key;
        pivot.userData.bay = area.bay;
        if (area.key === chosen) chosenLook(outline, pivot);
        group.add(pivot);
        registerFront(pivot, group, { kind: 'tilt', edge: 'top', angle: tiltAngle('top'), pivot: [pivot.position.y, pivot.position.z] });
        // It opens on its lift fitting: a stay on each upright beside it, its arm to the flap's back (front-mechanism-3d.ts).
        const faces = ([['left', area.x0], ['right', area.x1]] as const).map(([side, x]) => uprightFaces(area.bay, side === 'left', x) + left) as [number, number];
        pivot.userData.linkages = liftStays(group, faces, area.y1, design.d / 2, { y: pivot.position.y, z: pivot.position.z, back: -t, low: (area.y1 - area.y0) * .35 }, hardware);
        return pivot;
    }
    /** A door made a fixed panel (front-types.ts): screwed on, with no hinge, handle or motion, chosen as a door is. */
    function fixedPanel(area: HungLeaf) {
        const t = leafThickness(design, area), face = leafMaterial(area.decorId), panel = new Group(), left = -design.w / 2;
        panel.position.set(0, 0, design.d / 2 + fit.standoff + t / 2);
        const outline = [{ x: area.x0 + left, y: area.y0 }, { x: area.x1 + left, y: area.y0 }, { x: area.x1 + left, y: area.y1 }, { x: area.x0 + left, y: area.y1 }];
        const style = madeStyle({ ...design, materials: resolveMaterials(design) }, area.decorId, area.style, frontLeafOf(outline));
        if (!styledPanel(outline, t, -t / 2, style, { face, metal: frameOf, infill: leafMaterial }, panel, { offsetCm: area.x0, seed: boardSeed(area.x0, area.y0, 0) })) {
            build(outline, t, -t / 2, face, panel);
            decorateFront(outline, t, -t / 2, face, panel);
        }
        revealRound(outline, panel);
        panel.userData.leaf = area.key;
        panel.userData.bay = area.bay;
        if (area.key === chosen) chosenLook(outline, panel);
        group.add(panel);
    }
    const hang = (area: HungLeaf) => {
        if (area.opens === 'fixed') {
            // A corner return panel: the part of a door the perpendicular run covers, fixed, with no hinge or handle.
            const top = doorTop(design, area.x0, area.x1).map(p => ({ x: p.x - design.w / 2, y: Math.min(p.y, area.y1) }));
            const outline = [...doorBottom(design, area).map(p => ({ x: p.x - design.w / 2, y: p.y })), ...top.reverse()];
            build(outline, leafThickness(design, area), design.d / 2 + fit.standoff, leafMaterial(area.decorId), group).userData.fixedCornerReturn = true;
            return;
        }
        // A unit's leaf may run past the top in the layout (cabinetDoorLeaves): a flat front stops at the top as built.
        const flat = () => ({ ...area, y1: Math.min(area.y1, Math.max(...doorTop(design, area.x0, area.x1).map(p => p.y))) });
        if (area.opens === 'up') { pivots.push(liftUp(flat())); return; }
        if (area.opens === 'panel') { fixedPanel(flat()); return; }
        const w = area.x1 - area.x0, left = area.hinge === 'left', pivot = new Group();
        const ax = area.x0, top = doorTop(design, ax, area.x1).map(p => ({ x: p.x - ax, y: Math.min(p.y, area.y1) }));
        const hingeX = (left ? area.x0 : area.x1) - design.w / 2, base = area.y0;

        // Door outline in pivot space: x runs away from the hinge.
        // Its foot follows a rounded bottom corner (doorBottom), its hinges the straight stretch of its hinge edge (hingeEdge).
        const foot = doorBottom(design, area).map(p => ({ x: p.x - ax, y: p.y })), hingeRun = hingeEdge(design, area);
        const outline = [...foot, ...top.slice().reverse()].map(p => ({ x: left ? p.x : p.x - w, y: p.y }));
        const t = leafThickness(design, area), face = leafMaterial(area.decorId);
        pivot.position.set(hingeX, 0, design.d / 2 + fit.standoff + t / 2);
        // The leaf's made style (in a decor it is made in, fitting the leaf; else its fallback) as one mesh, drawn from its numbers.
        const style = madeStyle({ ...design, materials: resolveMaterials(design) }, area.decorId, area.style, frontLeafOf(outline));
        const drawAt = { offsetCm: area.x0, seed: boardSeed(hingeX, base, 0) };
        const shaped = styledPanel(outline, t, -t / 2, style, { face, metal: frameOf, infill: leafMaterial }, pivot, drawAt);
        if (!shaped) {
            build(outline, t, -t / 2, face, pivot);
            decorateFront(outline, t, -t / 2, face, pivot);
        }
        // The reveal round the leaf, and a styled leaf's own shadow lines (its frame, moulding or grip), as one line.
        const detail = shaped ? styleLines(outline, style, drawAt) : { loops: [], runs: [] }, z = .02;
        const loop = (pts: readonly { x: number; y: number }[]) => pts.flatMap((p, k) => { const q = pts[(k + 1) % pts.length]!; return [new Vector3(p.x, p.y, z), new Vector3(q.x, q.y, z)]; });
        const cut = madeOutline(outline, style), edge = new LineSegments(new BufferGeometry().setFromPoints([...loop(cut), ...detail.loops.flatMap(loop),
            ...detail.runs.flatMap(r => r.slice(1).flatMap((q, k) => [new Vector3(r[k]!.x, r[k]!.y, z), new Vector3(q.x, q.y, z)]))]), reveal);
        edge.userData.reveal = true;
        pivot.add(edge);
        pivot.userData.leaf = area.key;
        pivot.userData.bay = area.bay;
        if (area.key === chosen) chosenLook(cut, pivot);
        // The leaf's own handle (or cabinet default) where handlePlacement puts it (Make drills it there), in pivot space.
        const edgeTop = top[left ? top.length - 1 : 0]!.y, materials = resolveMaterials(design);
        const handle = resolveLeafHandle(materials, area.handle);
        const finishDef = area.handle?.finish ? findHandleFinish(area.handle.finish) : undefined;
        const handleMat = finishDef && area.handle!.finish !== materials.handleFinish ? (() => {
            const m = resources.M(finishDef.colour, { roughness: .35, metalness: .72 });
            ((group.userData.ownedMaterials ??= []) as Material[]).push(m);
            return m;
        })() : hardware;
        const pull = handleMesh(handle, edgeTop - base, handleMat, true), at = handlePlacement({ x0: area.x0, x1: area.x1, y0: base, y1: Math.max(...top.map(p => p.y)), outline: [...foot.map(p => ({ x: p.x + ax, y: p.y })), ...top.slice().reverse().map(p => ({ x: p.x + ax, y: p.y }))], door: true, hinge: area.hinge }, handle, doorHandleHeight(design));
        // A front that is its own grip (a handle rail) has no handle.
        const mounted = pull && !styleGrips(style) ? pull : null;
        if (mounted) {
            mounted.position.set(at.x - (left ? area.x0 : area.x1), at.y, 0);
            pivot.add(mounted);
        }
        // Single shared domain hinge solver (door-hinges.ts): 3D viewport uses Make's exact upright, weight-aware hinge count & stations.
        const dir: 1 | -1 = left ? 1 : -1;
        const edgeXFromLeft = left ? area.x0 : area.x1;
        const leafBoard = boardForLeaf(area, Math.max(...top.map(p => p.y)), t);
        const keys = area.of === 2
            ? [uprightKeyOf(area.bay, true, area.x0), uprightKeyOf(area.bay, false, bayBounds[area.bay]?.x1 ?? area.x1)]
            : [uprightKeyOf(area.bay, left, edgeXFromLeft)];
        const taken = keys.flatMap(k => usedPlates.get(k) ?? []);
        const solved = solveDoorHinges(design, boards, leafBoard, { ...area, leaf: area.key }, {
            sides, clamped: leafClamped(design, area),
            extraSpans: (extraBlockedByBay.get(area.bay) ?? []).map(([y0, y1]): [number, number] => [y0 - leafBoard.y0, y1 - leafBoard.y0]),
            isClear: (y, _post, pitch) => y >= hingeRun.y0 + 7 && y <= Math.min(edgeTop, hingeRun.y1) - 7 && taken.every(u => Math.abs(u - y) >= pitch - .1),
        });
        const kind = solved.kind, angle = kind.angle * Math.PI / 180;
        const uprightFaceFromLeft = solved.post ? solved.faceX : uprightFaces(area.bay, left, edgeXFromLeft);
        const onHinges = area.hangsOn === HINGE_ENTRY.key, hasUpright = onHinges && (!!solved.post || hasHingeUpright(boards, edgeXFromLeft, area.hinge, area.y0, area.y1));
        if (area.hangsOn === APPLIANCE_KIT_ENTRY.key) applianceKit(pivot, 0, base, edgeTop, -t, hardware, dir);
        const hingeCfg = hasUpright ? buildHingeConfig({
            kind: kind.role, doorThicknessCm: t, revealCm: fit.reveal,
            uprightFaceX: uprightFaceFromLeft - design.w / 2,
            carcassFrontZ: design.d / 2,
            hingeEdgeX: hingeX, doorBackZ: pivot.position.z - t, dir,
            cupFromEdgeMm: kind.cup?.fromEdge ?? null, cupDepthMm: kind.cup?.depth ?? null,
            plateSetbackMm: kind.plate.line, maxAngleRad: angle,
        }) : undefined;
        let stations: readonly number[] = [];
        if (hingeCfg) {
            const cached = area.of === 2 ? openingStations.get(area.opening) : undefined;
            stations = cached ?? solved.stations;
            if (!cached) {
                for (const k of keys) usedPlates.set(k, [...(usedPlates.get(k) ?? []), ...stations]);
                if (area.of === 2) openingStations.set(area.opening, stations);
            }
        }
        const hinges: HingeAssembly3D[] = hingeCfg ? stations.map(yCm => {
            const asm = createHingeAssembly3D(hingeCfg, dir, yCm, hingeSteel, hingePin);
            group.add(asm.group);
            return asm;
        }) : [];
        pivot.userData.hinges = hinges;
        pivot.userData.hingeBoxes = hingeCfg ? stations.map(yCm => hingeFixedBox(hingeCfg, dir, yCm)) : [];
        group.add(pivot);
        // Nothing to hang from: drawn shut, it does not open (no hinge holds it; Make's check says so).
        if (onHinges && !hasUpright) return;
        registerFront(pivot, group, { kind: 'swing', dir, angle, pivot: [hingeX, pivot.position.z], hinge: hingeCfg }, [{
            x0: area.x0 - design.w / 2, x1: area.x1 - design.w / 2, y0: base, y1: Math.max(...top.map(p => p.y)),
            z0: pivot.position.z - t, z1: pivot.position.z,
        }, ...(mounted ? meshBoundsIn(mounted, group) : [])]);
        pivots.push(pivot);
    };
    // A front a fitting hangs is that fitting's drawing too: a tap on it reaches the fitting (scene-picking.js drawnUnder).
    leaves.forEach(area => {
        const start = group.children.length;
        hang(area);
        if (area.item) for (const o of group.children.slice(start)) o.userData.fittingOf = { i: area.item[0], j: area.item[1] };
    });
    return pivots;
}

/** How a door of the piece is drawn opening, by its type (front-types.ts motion): swung, tilted up, or a fixed panel. */
const unitOpens = (type: FrontTypeKey | undefined): HungLeaf['opens'] => {
    const motion = type ? FRONT_TYPES[type].motion : 'swing';
    return motion === 'tilt-top' ? 'up' : motion === null ? 'panel' : 'side';
};
/** A front hung on the carcass as this renderer draws it: a unit door's leaf, or the front a fitting hangs (`fitting`). */
interface HungLeaf {
    /** Its key in the fronts model, and its opening's (the leaves of one opening share hinge stations). */
    readonly key: string; readonly opening: string; readonly bay: number; readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
    readonly hinge: 'left' | 'right'; readonly of: number; readonly opens: 'side' | 'fixed' | 'up' | 'panel';
    readonly decorId?: string | undefined; readonly style?: FrontStyle | undefined; readonly handle?: LeafHandleOverride | undefined;
    readonly hingeKind?: string | undefined; readonly corner?: boolean | undefined; readonly fitting?: boolean | undefined;
    /** The hardware it hangs on (front-types.ts frontHangsOn): cup hinges, an appliance's kit, a lift fitting, screws. */
    readonly hangsOn: string | null;
    /** The fitting that hangs it (its bay and index), for a fitting's front. */
    readonly item?: readonly [number, number] | undefined;
}
/** The fronts a piece's fittings hang on the carcass, as the drawings set them out (piecefronts: each with its key in the
 * fronts model), with how each opens (its type's motion: a door swings, a lift-up front tilts up, a fixed panel stays). */
function hungFittingLeaves(design: EditorState, faceWidths: readonly FaceWidth[]): HungLeaf[] {
    if (!design.secs?.length) return [];
    // Set out over the boards: the reveal comes off all round, as the cutting list cuts it.
    const gap = frontRevealOf(design) / 2;
    // A part of one a corner's return covers is a fixed panel there, with no key of its own.
    const hangs = (f: Front) => !!f.item && (!!f.leaf || f.type === 'fixed') && hangsItsFront(design.secs[f.item[0]]?.[f.item[1]]?.k);
    return piecefronts(design, faceWidths).fronts.filter(hangs).map(f => {
        const motion = frontMotionKind(f), parsed = f.leaf ? parseLeafKey(f.leaf)! : { bay: f.item![0], row: -1 };
        return { key: f.leaf ?? '', opening: leafKey(parsed.bay, parsed.row), bay: parsed.bay, x0: f.x0 + gap, x1: f.x1 - gap, y0: f.y0 + gap, y1: f.y1 - gap, hinge: f.hinge ?? 'left', of: 1, fitting: true, item: f.item, corner: f.corner,
            opens: motion === 'swing' ? 'side' : motion === 'tilt-top' ? 'up' : 'fixed', hangsOn: frontHangsOn(f.type, !!f.label), decorId: f.decorId, style: f.style, handle: f.handle };
    });
}
