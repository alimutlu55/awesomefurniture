import { registerFront } from './front-animation';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { BufferGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Path, Shape, ShapeGeometry, Vector2, Vector3 } from 'three';
import type { Material, Object3D } from 'three';
import type { EditorState } from '../../application/projects/editor-scene';
import type { BoxBuilder, PrismBuilder } from './frame-geometry';
import { meshBoundsIn, panelBuilder } from './frame-geometry';
import { handleMesh } from './hardware';
import { findHandleFinish, handlePlacement, resolveLeafHandle } from '../../domain/wardrobe/handles';
import { doorHandleHeight } from '../../domain/wardrobe/front-values';
import { createDecorMaterial } from './cabinet-materials';
import { getDecor } from '../../domain/materials/decor-catalog';
import { cabinetDoorLeaves, doorFit, doorTop, leafClamped, leafHingeCount, leafThickness } from '../../domain/wardrobe/door-layout';
import { dividerBoardRect, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { resolveHinge, staggerHingeStations, type SideRoom } from '../../domain/wardrobe/hinges';
import { buildHingeConfig, hingeFixedBox } from '../../domain/wardrobe/hinge-kinematics';
import { createHingeAssembly3D, type HingeAssembly3D } from './hinge-3d';
import { hasTrait } from '../../domain/wardrobe/fittings';
import { drawerPull } from '../../domain/make/front-motions';
import { slidingPart } from './drawer-slide';
import { swingingFronts } from './front-swing';
import { kitchenFrontMotion, kitchenFrontSwings } from '../../domain/drawings/fronts';
import { leafKey, madeStyle, styleGrips } from '../../domain/wardrobe/front-styles';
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
/** Render door leaves and identify each moving front in its cabinet's closed frame. */
export function renderCabinetDoors(design: EditorState, widths: readonly number[], group: Object3D, box: BoxBuilder, prism: PrismBuilder, resources: Parameters<typeof createDecorMaterial>[0], panel: Material, hardware: Material,
    picked?: { selection: ReturnType<typeof createSelectionState>; wardrobe: number | undefined; placing?: false | { readonly draft: DoorDraft | null } },
    items: readonly { readonly it: { readonly k: string }; readonly group: Object3D; readonly hit?: Object3D }[] = [],
    /** A kitchen unit's widths along its face as it stands in a corner (corner-widths.ts): a door a return covers is a fixed panel there. */
    faceWidths: readonly FaceWidth[] = [],
    /** Room beside the piece as it stands (room-pieces.ts `sides`): a door at an end by a wall takes the wide hinge, as Make
     * and the door's Details choose it (resolveHinge). */
    sides?: SideRoom): Object3D[] {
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
    if (design.doors === 'none')
        return pivots;
    // Sliding doors run across the whole front on their tracks (sliding-door-renderer.ts).
    if (slides(design)) return [...pivots, ...renderSlidingDoors(design, group, box, prism, resources, panel, hardware)];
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
    const stock = wardrobePanelThickness(design), leaves = clipToFaceWidths(cabinetDoorLeaves(design, widths).map(l => ({ ...l, opens: 'side' as 'side' | 'fixed', name: 'Door' })), faceWidths);
    // Upright inner faces in cabinet-local X (from left outer face): bay boundaries + vertical dividers.
    const bayBounds: { x0: number; x1: number }[] = [];
    let bayX = stock;
    for (const sw of widths) { bayBounds.push({ x0: bayX, x1: bayX + sw }); bayX += sw + stock; }
    const uprightFaces = (bay: number, left: boolean, edgeXFromLeft: number): number => {
        const b = bayBounds[bay] ?? { x0: stock, x1: design.w - stock };
        const candidates = [left ? b.x0 : b.x1];
        for (const div of design.dividers) {
            if (div.i !== bay || div.orientation !== 'vertical') continue;
            const r = dividerBoardRect(design, div);
            candidates.push(b.x0 + (left ? r.x1 : r.x0));
        }
        return candidates.sort((p, q) => Math.abs(p - edgeXFromLeft) - Math.abs(q - edgeXFromLeft))[0]!;
    };
    // Collect every interior obstruction per bay that a hinge plate/arm must clear:
    // 1. All pull-out drawers/baskets (full Y span + cover deck thickness above).
    // 2. Every horizontal shelf, drawer cover deck, or horizontal divider reaching the front of the bay.
    const blockedSpansByBay = new Map<number, [number, number][]>();
    const addBlocked = (bay: number, y0: number, y1: number) => {
        if (bay < 0) return;
        (blockedSpansByBay.get(bay) ?? (blockedSpansByBay.set(bay, []), blockedSpansByBay.get(bay)!)).push([y0, y1]);
    };
    for (const { group: fg } of items.filter(x => hasTrait(x.it.k, 'pullout'))) {
        for (const box of meshBoundsIn(fg, group)) {
            const cx = (box.x0 + box.x1) / 2 + design.w / 2;
            const bay = bayBounds.findIndex(b => cx >= b.x0 - .1 && cx <= b.x1 + .1);
            addBlocked(bay, box.y0, box.y1 + stock);
        }
    }
    // Scan horizontal interior boards (shelves, drawer cover decks, horizontal dividers) near the cabinet front.
    for (const box of meshBoundsIn(group, group)) {
        const h = box.y1 - box.y0;
        if (h <= 0.1 || h > 4.0 || box.z1 < design.d / 2 - 12 || box.y0 < 12 || box.y1 > design.h - 4) continue;
        const x0 = box.x0 + design.w / 2, x1 = box.x1 + design.w / 2;
        bayBounds.forEach((b, bay) => {
            if (x1 > b.x0 + 1 && x0 < b.x1 - 1) addBlocked(bay, box.y0, box.y1);
        });
    }
    // Pre-compute aligned hinge stations per opening so left & right doors of a 2-door pair stay horizontally symmetric.
    const usedPlates = new Map<string, number[]>(), openingStations = new Map<string, number[]>();
    const uprightKeyOf = (bay: number, left: boolean, edgeX: number) =>
        String(Math.round((uprightFaces(bay, left, edgeX) - (left ? stock / 2 : -stock / 2)) * 10));
    const pickStations = (openingKey: string, area: typeof leaves[number], edgeTop: number, pitch: number, hasPair: boolean, count: number): number[] => {
        const cached = openingStations.get(openingKey);
        if (cached) return cached;
        const base = area.y0;
        const rawSpans = (blockedSpansByBay.get(area.bay) ?? []).map(([y0, y1]): [number, number] => [y0 - base, y1 - base]);
        const keys = hasPair
            ? [uprightKeyOf(area.bay, true, area.x0), uprightKeyOf(area.bay, false, bayBounds[area.bay]?.x1 ?? area.x1)]
            : [uprightKeyOf(area.bay, area.hinge === 'left', area.hinge === 'left' ? area.x0 : area.x1)];
        const taken = keys.flatMap(k => usedPlates.get(k) ?? []);
        const stations = staggerHingeStations(base, edgeTop, rawSpans, pitch,
            y => y >= base + 7 && y <= edgeTop - 7 && taken.every(t => Math.abs(t - y) >= pitch - .1), count);
        for (const k of keys) usedPlates.set(k, [...(usedPlates.get(k) ?? []), ...stations]);
        openingStations.set(openingKey, stations);
        return stations;
    };
    leaves.forEach(area => {
        if (area.opens === 'fixed') {
            // A corner return panel: the part of a door the perpendicular run covers, fixed, with no hinge or handle.
            const top = doorTop(design, area.x0, area.x1).map(p => ({ x: p.x - design.w / 2, y: Math.min(p.y, area.y1) }));
            const outline = [{ x: area.x0 - design.w / 2, y: area.y0 }, { x: area.x1 - design.w / 2, y: area.y0 }, ...top.reverse()];
            build(outline, leafThickness(design, area), design.d / 2 + fit.standoff, leafMaterial(area.decorId), group).userData.fixedCornerReturn = true;
            return;
        }
        const w = area.x1 - area.x0, left = area.hinge === 'left', pivot = new Group();
        const ax = area.x0, top = doorTop(design, ax, area.x1).map(p => ({ x: p.x - ax, y: Math.min(p.y, area.y1) }));
        const hingeX = (left ? area.x0 : area.x1) - design.w / 2, base = area.y0;

        // Door outline in pivot space: x runs away from the hinge.
        const outline = [{ x: 0, y: base }, { x: w, y: base }, ...top.slice().reverse()].map(p => ({ x: left ? p.x : p.x - w, y: p.y }));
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
        const edge = new LineSegments(new BufferGeometry().setFromPoints([...loop(outline), ...detail.loops.flatMap(loop),
            ...detail.runs.flatMap(r => r.slice(1).flatMap((q, k) => [new Vector3(r[k]!.x, r[k]!.y, z), new Vector3(q.x, q.y, z)]))]), reveal);
        edge.userData.reveal = true;
        pivot.add(edge);
        pivot.userData.leaf = leafKey(area.bay, area.row, area.leaf);
        pivot.userData.bay = area.bay;
        if (pivot.userData.leaf === chosen) {
            // The chosen fitting's look (cabinet-layout-renderer), laid over the door's face so it swings with it.
            const look = new MeshBasicMaterial({ color: 0xfff3d9, transparent: true, opacity: .22, depthWrite: false });
            ((group.userData.ownedMaterials ??= []) as Material[]).push(look);
            const glow = build(outline, .15, .1, look, pivot);
            glow.castShadow = glow.receiveShadow = false;
            glow.renderOrder = 9;
            // And framed: a border just inside its edge, so which door is chosen reads at a glance, on a phone too.
            const xs = outline.map(p => p.x), ys = outline.map(p => p.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
            const band = Math.min(2.4, (Math.max(...xs) - Math.min(...xs)) / 7), ring = new Shape(outline.map(p => new Vector2(p.x, p.y)));
            ring.holes.push(new Path(outline.map(p => new Vector2(p.x + (p.x < cx ? band : -band), p.y + (p.y < cy ? band : -band))).reverse()));
            const frameLook = new MeshBasicMaterial({ color: 0x2a2520, transparent: true, opacity: .72, depthWrite: false });
            ((group.userData.ownedMaterials ??= []) as Material[]).push(frameLook);
            const frame = new Mesh(new ShapeGeometry(ring), frameLook);
            frame.position.z = .25; frame.renderOrder = 10;
            pivot.add(frame);
        }
        // The leaf's own handle (or cabinet default) where handlePlacement puts it (Make drills it there), in pivot space.
        const edgeTop = top[left ? top.length - 1 : 0]!.y, materials = resolveMaterials(design);
        const handle = resolveLeafHandle(materials, area.handle);
        const finishDef = area.handle?.finish ? findHandleFinish(area.handle.finish) : undefined;
        const handleMat = finishDef && area.handle!.finish !== materials.handleFinish ? (() => {
            const m = resources.M(finishDef.colour, { roughness: .35, metalness: .72 });
            ((group.userData.ownedMaterials ??= []) as Material[]).push(m);
            return m;
        })() : hardware;
        const pull = handleMesh(handle, edgeTop - base, handleMat, true), at = handlePlacement({ x0: area.x0, x1: area.x1, y0: base, y1: Math.max(...top.map(p => p.y)), outline: [{ x: area.x0, y: base }, { x: area.x1, y: base }, ...top.slice().reverse().map(p => ({ x: p.x + ax, y: p.y }))], door: true, hinge: area.hinge }, handle, doorHandleHeight(design));
        // A front that is its own grip (a handle rail) has no handle.
        const mounted = pull && !styleGrips(style) ? pull : null;
        if (mounted) {
            mounted.position.set(at.x - (left ? area.x0 : area.x1), at.y, 0);
            pivot.add(mounted);
        }
        const kind = resolveHinge(area, design, leafClamped(design, area), sides), angle = kind.angle * Math.PI / 180;
        const dir: 1 | -1 = left ? 1 : -1;
        const edgeXFromLeft = left ? area.x0 : area.x1;
        const uprightFaceFromLeft = uprightFaces(area.bay, left, edgeXFromLeft);
        const hasUpright = Math.abs(uprightFaceFromLeft - edgeXFromLeft) <= stock + 2;
        const hingeCfg = hasUpright ? buildHingeConfig({
            kind: kind.role, doorThicknessCm: t, revealCm: fit.reveal,
            uprightFaceX: uprightFaceFromLeft - design.w / 2,
            carcassFrontZ: design.d / 2,
            hingeEdgeX: hingeX, doorBackZ: pivot.position.z - t, dir,
            cupFromEdgeMm: kind.cup?.fromEdge ?? null,
            plateSetbackMm: kind.plate.line, maxAngleRad: angle,
        }) : undefined;
        // Place visible hinges at pullout- & shelf-cleared stations, aligned across 2-door pairs and staggered on shared partitions.
        const stations = hingeCfg ? pickStations(leafKey(area.bay, area.row), area, edgeTop, kind.plate.pitch / 10, area.of === 2, leafHingeCount(design, area, kind, edgeTop - base)) : [];
        const hinges: HingeAssembly3D[] = hingeCfg ? stations.map(yCm => {
            const asm = createHingeAssembly3D(hingeCfg, dir, yCm, hingeSteel, hingePin);
            group.add(asm.group);
            return asm;
        }) : [];
        pivot.userData.hinges = hinges;
        pivot.userData.hingeBoxes = hingeCfg ? stations.map(yCm => hingeFixedBox(hingeCfg, dir, yCm)) : [];
        group.add(pivot);
        registerFront(pivot, group, { kind: 'swing', dir, angle, pivot: [hingeX, pivot.position.z], hinge: hingeCfg }, [{
            x0: area.x0 - design.w / 2, x1: area.x1 - design.w / 2, y0: base, y1: Math.max(...top.map(p => p.y)),
            z0: pivot.position.z - t, z1: pivot.position.z,
        }, ...(mounted ? meshBoundsIn(mounted, group) : [])]);
        pivots.push(pivot);
    });
    return pivots;
}
