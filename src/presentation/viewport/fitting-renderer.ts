import { fittingsShowFronts } from '../../domain/furniture/furniture';
import { cornerDoorSides } from '../../domain/kitchen/fitting-fronts';
import { plinthOf } from '../../domain/wardrobe/carcass';
import { defaultMaterials, resolveMaterials } from '../../domain/materials/configured-materials';
import { getDecor } from '../../domain/materials/decor-catalog';
import { createDecorMaterial, createHandleMaterial } from './cabinet-materials';
import { packStorageBoxes,storageBoxSize } from '../../domain/planner/storage-boxes';
import { bookRun } from './book-run';
import { shelfPossession, unitsOnShelf } from '../../domain/wardrobe/possessions';
import * as THREE from 'three';
import type { EditorItem } from '../../domain/wardrobe/editor-design';
import type { EditorState } from '../../application/projects/editor-scene';
import { drawerBoxWallThickness } from '../../domain/make/board-values';
import { backFaceOf, baseDepthOf, besideInnerFrontDepth, innerFront, interiorFloorOf, wardrobePanelThickness, wardrobeShelfThickness } from '../../domain/wardrobe/carcass';
import type { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { pieceRunner } from '../../domain/hardware/piece-runner';
import { SET_SLIDES } from '../../domain/hardware/pullout-hardware';
import type { PullOutSlides } from '../../domain/hardware/runner-geometry';
import { drawerMechanism } from '../../domain/wardrobe/drawer-mechanism';
import { drawerExtension, drawerTravel } from '../../domain/wardrobe/drawer-runners';
import { drawerSlide, travelling } from './drawer-slide';
import { createDrawerInserts } from './drawer-insert-3d';
import { fittingDepthOf, frontInside } from '../../domain/wardrobe/door-layout';
import { railDropOf, railRadius } from '../../domain/wardrobe/interior-values';
import { slides } from '../../domain/wardrobe/sliding-doors';
import { COL } from '../editor/editor-format.js';
import { type GarmentKey } from './garment-types';
import { HANDBAG_COLOURS, type createHandbagRenderer } from './handbag-renderer';
import type { createTrouserRenderer } from './trouser-renderer';
import { handleMesh } from './hardware';
import { findHandleFinish, handlePlacement, resolveHandle, resolveLeafHandle } from '../../domain/wardrobe/handles';
import { GARMENT_COLOURS, SHOE_COLOURS, shoe, softBox } from './fabric';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import type { createViewportResources } from './viewport-resources.js';
import type { BoxBuilder } from './frame-geometry';
import { createKitchenFittingRenderer } from './kitchen-fitting-renderer';
import { cornerDoorSide } from '../../domain/kitchen/kitchen-fronts';
import { kitchenShelfSpan } from '../../domain/kitchen/kitchen-shelves';
import { frontRevealOf, handleHeightOf, innerFrontFit, innerFrontThickness } from '../../domain/wardrobe/front-values';

import { fitting, hasTrait } from '../../domain/wardrobe/fittings';
import type { FaceWidth } from '../../domain/kitchen/corner-widths';
import { frontMadeStyle } from '../../domain/wardrobe/made-fronts';
import { styleGrips, type LeafHandleOverride } from '../../domain/wardrobe/front-styles';
import { styledPanel } from './front-style-geometry';
import { createRunningFigure, type RunningFigure } from './running-figure';
import { frameMetal } from './front-surface';
import { drawerFronts } from '../../domain/drawings/drawer-fronts';
import { type Board, cabinetBoards, type MountedBoard } from '../../domain/drawings/cabinet-boards';
import { setIn } from '../../domain/wardrobe/fitting-sets';
import { isShoeTray, trayFrontHeight } from '../../domain/wardrobe/shoe-tray';
import { drawShoeTray } from './shoe-tray-3d';
import { depthBehindDoors, wireBasketBody } from '../../domain/fit/fitting-bodies';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
/** A shelf over or under a fitting, across its width; `y1`, its top, where it lies lower than the fitting's (ceiling.js boardUnder). */
interface FittingPanel { readonly x0: number; readonly x1: number; readonly y1?: number }
interface FittingRendererPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    faceWidths?: readonly FaceWidth[];
    boards?: readonly MountedBoard[];
    resources: Pick<ReturnType<typeof createViewportResources>, 'M' | 'wood' | 'shade'> & Partial<Pick<ReturnType<typeof createViewportResources>, 'fabric'>>;
    mp: THREE.Material;
    md: THREE.Material;
    /** The drawers' bottoms, where they are another board than their walls (`createCabinetMaterials`). */
    mb?: THREE.Material | undefined;
    mf?: THREE.Material;
    door?: THREE.Material;
    ma?: THREE.Material;
    mh: THREE.Material;
    h: number;
    d: number;
    box: BoxBuilder;
    geometry: Pick<ReturnType<typeof createWardrobeGeometry>, 'isBoxed'>;
    group: THREE.Group;
    getRenderDesign(): EditorState;
    garment(cx: number, top: number, z: number, height: number, depth: number, color: string, front?: boolean, kind?: GarmentKey): void;
    handbag?: ReturnType<typeof createHandbagRenderer>['handbag'];
    trouserPullOut?: ReturnType<typeof createTrouserRenderer>['trouserPullOut'];
}
/** A fitting meeting a sloped or stepped top. Coordinates are cabinet-centred x and floor-relative y. */
export interface FittingCut {
    /** Working core in the fitting's own x (0 at its left edge) and its height. */
    core: { x0: number; x1: number; h: number };
    /** Box builder that cuts the box's front outline to the top. */
    slab: BoxBuilder;
    /** Lowest clear height over an x span. */
    clearAt(x0: number, x1: number): number;
}
/** How much deeper a hung garment stands than its shoulders, turned on its hanger with its sleeves and hem: measured on
 * the drawn coats and shirts. */
const GARMENT_SPREAD = 1.45;
export function createFittingRenderer({ resources, mp, md, mb = md, mf = mp, door = mf, h, box, d, mh, ma = mh, group, getRenderDesign, garment, handbag, trouserPullOut, faceWidths = [], boards, studioCtx }: FittingRendererPorts) {
    /** Woven cloth for folded clothes, or a plain material where no cloth is provided (renderer tests). */
    requireStudioCtx(studioCtx, 'createFittingRenderer');
    const cloth = (color: string) => resources.fabric ? resources.fabric(color) : resources.M(color);
    /** Reuse the same matte colours across shoes and book bindings. */
    const colours = new Map<string, THREE.Material>(), matte = (color: string) => colours.get(color) ?? colours.set(color, resources.M(color, { roughness: .6 })).get(color)!;
    // A front style's aluminium frame and its infill (glass, mirror, cane), made once per build and owned by the group.
    const owned = (m: THREE.Material) => { ((group.userData.ownedMaterials ??= []) as THREE.Material[]).push(m); return m; };
    const infills = new Map<string, THREE.Material>();
    let metal: THREE.Material | undefined;
    const styleMaterials = { metal: () => metal ??= owned(frameMetal(mf)),
        infill: (id: string) => infills.get(id) ?? infills.set(id, owned(createDecorMaterial(resources, getDecor(studioCtx, id)))).get(id)! };
    // A drawer's front as Make cuts it, reused from compiled `boards` when supplied (zero redundant cabinetBoards pass).
    let cut: readonly Board[] | undefined, cutDrawerFronts: ReturnType<typeof drawerFronts> | undefined;
    const cutBoards = () => cut ??= boards ?? (getRenderDesign().secs ? cabinetBoards(studioCtx, getRenderDesign()) : []);
    const resolveDrawerFronts = () => cutDrawerFronts ??= drawerFronts(studioCtx, cutBoards());
    const drawerFrontAt = (x0: number, x1: number, y0: number) => resolveDrawerFronts()
        .find(b => b.x0 < x1 && b.x1 > x0 && Math.abs(b.y0 - y0) < .05);
    /** Where the figure runs on from front to front, worked out when the first front is drawn. */
    let running: RunningFigure | undefined;
    const figure: RunningFigure = front => (running ??= createRunningFigure({ studioCtx }).runningFigure(getRenderDesign(), cutBoards()))(front);
    /** A drawer's overlay front as Make cuts it (drawer-fronts.ts), found by the drawer's span: its middle is in it. */
    const overlayFrontOver = (x0: number, x1: number, y0: number, y1: number) => resolveDrawerFronts()
        .find(b => b.overlay && b.x0 < x1 && b.x1 > x0 && (b.y0 + b.y1) / 2 > y0 && (b.y0 + b.y1) / 2 < y1);
    /** The strips a drawer or shoe tray stands clear of a door's hinges by (hinge-spacers.ts), drawn from the boards Make cuts:
     * how far each takes from its side. */
    const hingeSpacers = (cx: number, sw: number, y0: number, y1: number, material: THREE.Material) => {
        const { w } = getRenderDesign(), x0 = cx - sw / 2 + w / 2, x1 = x0 + sw, taken = { left: 0, right: 0 };
        if (getRenderDesign().doors === 'none') return taken;
        for (const b of cutBoards()) {
            if (b.name !== 'Hinge spacer' || b.x0 < x0 - .05 || b.x1 > x1 + .05 || b.y0 >= y1 - .05 || b.y1 <= y0 + .05) continue;
            taken[b.x0 < (x0 + x1) / 2 ? 'left' : 'right'] = b.x1 - b.x0;
            box(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, (b.x0 + b.x1 - w) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1 - d) / 2, material);
        }
        return taken;
    };
    // A kitchen fitting's front in its own decor, cut at the unit's front thickness as the cutting list cuts it (cabinet-boards.ts):
    // one material per decor, made once per build.
    const ownFronts = new Map<string, THREE.Material | undefined>();
    const kitchenOwnFront = (id: string) => ownFronts.has(id) ? ownFronts.get(id) : ownFronts.set(id, (() => {
        let decor; try { decor = getDecor(studioCtx, id); } catch { return undefined; }
        const m = owned(createDecorMaterial(resources, decor));
        m.userData.panelThickness = mf.userData.panelThickness;
        return m;
    })()).get(id);
    // A front's own handle, else the piece's, and the metal it is in: one material per colour, made once per build.
    const pullMetals = new Map<string, THREE.Material>();
    const pullOf = (own: LeafHandleOverride | undefined) => {
        const materials = resolveMaterials(getRenderDesign()), handle = resolveLeafHandle(studioCtx, materials, own), finish = handle.finish === materials.handleFinish ? undefined : findHandleFinish(studioCtx, handle.finish);
        return { handle, metal: finish ? pullMetals.get(finish.key) ?? pullMetals.set(finish.key, owned(createHandleMaterial(resources, finish))).get(finish.key)! : mh };
    };
    // Kitchen cabinets draw the fronts their fittings carry (drawers, appliances, pull-outs); the fronts hung on the carcass
    // (doors, a fridge's doors, a flap, a blind corner's) are door-renderer.ts's.
    let corners: ReturnType<typeof cornerDoorSides> | undefined;
    const design = getRenderDesign(), runner = pieceRunner(studioCtx, design);
    const insert = createDrawerInserts({ studioCtx, resources, own: owned });
    /** What travels of a pull-out in a piece this deep, on the slides it comes on: the piece's drawer runners or a set's own. */
    const sliding = (slides: PullOutSlides, depth: number) => travelling(group, drawerTravel(slides, drawerExtension(slides, depth, backFaceOf(studioCtx, design))));
    const kitchen = fittingsShowFronts(design)
        ? createKitchenFittingRenderer({ studioCtx, runner, box, group, d, rearFace: backFaceOf(studioCtx, design), unit: design.unit, doorHang: design.doorHang, faceWidths, cabinetWidth: design.w, cabinetHeight: design.h,
            plinthHeight: plinthOf(design),
            materials: { front: mf, inside: mp, drawer: md, drawerBottom: mb, door, hardware: mh, M: resources.M },
            handleless: resolveHandle(studioCtx, resolveMaterials(design)).none,
            shelfThickness: wardrobeShelfThickness(studioCtx, design), panelThickness: wardrobePanelThickness(studioCtx, design), drawerThickness: drawerBoxWallThickness(studioCtx, design),
            handle: resolveHandle(studioCtx, resolveMaterials(design)), reveal: frontRevealOf(design),
            shelfSpan: (x0: number, x1: number) => kitchenShelfSpan(studioCtx, design, x0, x1), seatSpan: { z0: backFaceOf(studioCtx, design), z1: baseDepthOf(studioCtx, design).z1 }, frontStyle: f => frontMadeStyle(studioCtx,
                design, f), styleMaterials,
            figure, ownFront: kitchenOwnFront, ownHandle: it => pullOf(it.handle), opens: true, cornerSide: it => (corners ??= cornerDoorSides(studioCtx, design)).get(it) ?? cornerDoorSide(it),
            insert, setAt: (it, w) => setIn(studioCtx, design, it, w, it.h) }) : null;
    if (kitchen) ((group.userData.ownedMaterials ??= []) as THREE.Material[]).push(...kitchen.owned);
    /** `cut` is present when the fitting meets a sloped or stepped top: boards and
     * fronts go through `slab`, which cuts them to the angle; working parts use
     * the core rectangle; shelf contents that would touch the top are left out. */
    function mod(it: EditorItem, cx: number, y: number, sw: number, _supported = true, _capped = false, topSpans: readonly FittingPanel[] = [{x0:0,x1:sw}], bottomSpans: readonly FittingPanel[] = [{x0:0,x1:sw}], support = [{x0:0,x1:sw,rise:y>interiorFloorOf(studioCtx, getRenderDesign())+.05?wardrobeShelfThickness(studioCtx,design, it):0}], ceiling = h - wardrobePanelThickness(studioCtx, design), cut?: FittingCut, sides: readonly {x0:number;x1:number}[] = [], frontSpan = {y0:y,y1:y+it.h}) {
        // One fittings list (D4): a kitchen unit draws the fittings that suit it with their fronts over its carcass; a rail, a
        // folded shelf or a trouser pull-out in it is drawn as in a wardrobe.
        if (kitchen && fitting(it.k)?.kitchen) {
            const stock = wardrobePanelThickness(studioCtx, getRenderDesign());
            // The fixed boards cut in its space: its seat, and what a pull-out's runners are screwed to (kitchen-seats.ts).
            const x = cx + getRenderDesign().w / 2, own = cutBoards().filter(b => b.name === 'Shelf' && b.note === 'fixed' && b.x0 < x && b.x1 > x && b.y0 > y - .01 && b.y1 < y + it.h + .01);
            kitchen.kitchenFitting(it, cx, y, sw, { bottom: interiorFloorOf(studioCtx, getRenderDesign()), top: ceiling }, { left: -getRenderDesign().w / 2 + stock, right: getRenderDesign().w / 2 - stock }, own);
            return;
        }
        // A kitchen fitting in a wardrobe or storage piece (a cargo pull-out in a sideboard, an oven in a tall cupboard) stands
        // behind the piece's doors: its body, a mechanism's frame or an appliance's casing, in the space it takes.
        if (!kitchen && fitting(it.k)?.kitchen && !fitting(it.k)!.kitchen!.inWardrobes) {
            box(Math.max(2, sw - 1), Math.max(2, it.h - 1), Math.max(2, d - 8), cx, y + it.h / 2, -1, hasTrait(it.k, 'appliance') ? mh : mp);
            return;
        }
        const k = it.k, hh = it.h, shelf = wardrobeShelfThickness(studioCtx, design, it), frontStock = innerFrontThickness(studioCtx, design, it), fit = innerFrontFit(design);
        const override = it.decor ? (() => { try { return getDecor(studioCtx, it.decor); } catch { return null; } })() : it.f ? getDecor(studioCtx, defaultMaterials(it.f).carcassDecorId) : null;
        // A drawer's own finish is its front's: its box stays plywood where the piece's boxes are.
        const ownBox = override && !md.userData.boardMapping?.plies ? createDecorMaterial(resources, override) : undefined;
        const P = override ? createDecorMaterial(resources, override) : mp, D = ownBox ?? md;
        if (override) ((group.userData.ownedMaterials ??= []) as THREE.Material[]).push(P, ...(ownBox ? [ownBox] : []));
        // A drawer's own front, and the boards over and under it stopping behind that front (carcass.ts).
        // A drawer's front covers its share of its stack (shared-board-spans.ts): fronts stand at one even reveal.
        // A drawer with no door over it on a piece set to overlay shows its front over the carcass, as Make cuts it
        // (drawer-fronts.ts): drawn from that board; the boards over and under it run to the front edge.
        const overlay = fitting(k)?.innerFront ? overlayFrontOver(cx - sw / 2 + getRenderDesign().w / 2, cx + sw / 2 + getRenderDesign().w / 2, frontSpan.y0, frontSpan.y1) : undefined;
        const inside = frontInside(studioCtx, getRenderDesign()), front = overlay ? { y0: overlay.y0, y1: overlay.y1, z0: overlay.z0, z1: overlay.z1, centre: (overlay.z0 + overlay.z1) / 2 - d / 2 }
            : fitting(k)?.innerFront ? innerFront(d, frontSpan.y0, frontSpan.y1 - frontSpan.y0, fit, inside, frontStock) : null;
        const slab: BoxBuilder = cut ? cut.slab : box, board = front && !overlay ? besideInnerFrontDepth(d, inside, backFaceOf(studioCtx, design), fit, frontStock) : fittingDepthOf(studioCtx, design);
        // Working core: the full fitting unless the top cuts into it.
        const coreX = cut ? cx - sw / 2 + (cut.core.x0 + cut.core.x1) / 2 : cx, coreW = cut ? cut.core.x1 - cut.core.x0 : sw, coreH = cut ? cut.core.h : hh;
        const clears = (x0: number, x1: number, top: number) => !cut || top <= cut.clearAt(x0, x1) + .01;
        const deck = () => {
            if (y + hh >= ceiling - .05) {
                return;
            }
            for (const span of topSpans) slab(span.x1-span.x0, shelf, board.depth, cx-sw/2+(span.x0+span.x1)/2, (span.y1 ?? y + hh) - shelf / 2, board.centre, P);
        };
        deck();
        if(!hasTrait(k,'hanging')&&y>interiorFloorOf(studioCtx, getRenderDesign())+.05)for(const span of bottomSpans)slab(span.x1-span.x0,shelf,board.depth,cx-sw/2+(span.x0+span.x1)/2,(span.y1??y+shelf)-shelf/2,board.centre,P);
        const riseAt=(x0=0,x1=sw)=>Math.max(0,...support.filter(span=>span.x1>x0+.01&&span.x0<x1-.01).map(span=>span.rise));
        const base=y+riseAt();
        if (k === 'drawer' || k === 'sdrawer') {
            // The drawer as it is built and hung (drawer-mechanism.ts): its front, handle, open box and the drawer member
            // of each runner travel; the boards over and under it and the runners' cabinet members stay with the carcass.
            // A drawer stack's own side within the drawer's width (shared-board-spans.ts) takes its room from the box.
            const inL0 = Math.max(0, ...sides.filter(s => s.x0 < sw / 2).map(s => s.x1 - s.x0));
            const inR0 = Math.max(0, ...sides.filter(s => s.x0 >= sw / 2).map(s => s.x1 - s.x0));
            const rd = getRenderDesign();
            const sp = overlay ? { left: 0, right: 0 } : hingeSpacers(cx, sw, front!.y0, front!.y1, P);
            const inL = inL0 + sp.left, inR = inR0 + sp.right;
            const capped = y + hh < ceiling - .05 && topSpans.length > 0, floor = base;
            const mechanism = drawerMechanism(runner, { x0: coreX - coreW / 2 + inL, x1: coreX + coreW / 2 - inR, floor, ceiling: y + coreH - (capped ? shelf : 0),
                frontY1: front!.y1, frontBack: front!.centre - frontStock / 2, edge: d / 2, rear: backFaceOf(studioCtx, design) - d / 2, applied: !!overlay, thickness: drawerBoxWallThickness(studioCtx, design, frontStock) });
            const slide = drawerSlide(group, box, mechanism, { box: D, bottom: ownBox ?? mb, metal: mh });
            insert(it, mechanism, slide);
            const frontW = overlay ? overlay.x1 - overlay.x0 : sw - sp.left - sp.right - 2 * fit.side, frontCx = overlay ? (overlay.x0 + overlay.x1) / 2 - rd.w / 2 : cx + (sp.left - sp.right) / 2;
            // A drawer's front on show is made in the piece's front style (made-fronts.ts); behind a door that covers it, it is a
            // plain board with a finger grip: a handle would reach through the door (D4). Decided drawer by drawer.
            const rect = { x0: frontCx - frontW / 2, x1: frontCx + frontW / 2, y0: front!.y0, y1: front!.y1 };
            // Its style is decided on the front as Make cuts it (drawer-fronts.ts), the one every reader uses.
            const asCut = overlay ?? drawerFrontAt(rect.x0 + rd.w / 2, rect.x1 + rd.w / 2, rect.y0), behind = asCut ? asCut.behindDoor : rd.doors !== 'none';
            const cutFront = behind || cut ? undefined : asCut;
            const made = cutFront ? frontMadeStyle(studioCtx, rd, cutFront) : undefined;
            const outline = [{ x: rect.x0, y: rect.y0 }, { x: rect.x1, y: rect.y0 }, { x: rect.x1, y: rect.y1 }, { x: rect.x0, y: rect.y1 }];
            const place = cutFront && figure(cutFront);
            if (!(made && styledPanel(outline, frontStock, front!.centre, made, { ...styleMaterials, face: override ? P : mf }, slide, { offsetCm: rect.x0 + rd.w / 2, place })))
                slab(frontW, front!.y1 - front!.y0, frontStock, frontCx, (front!.y0 + front!.y1) / 2, front!.centre, override ? P : mf, slide, place);
            const { handle, metal: pullMetal } = pullOf(it.handle), pull = behind || (made && styleGrips(made)) ? null : handleMesh(handle, frontW, pullMetal, false, false, made);
            if (pull) {
                // Across its middle, as Make drills it: the same place on every drawer (handles.ts `centred`).
                const at = handlePlacement({ x0: frontCx - frontW / 2, x1: frontCx + frontW / 2, y0: front!.y0, y1: front!.y1, door: false, centred: !!overlay }, handle, handleHeightOf(design));
                pull.position.set(at.x, at.y, front!.centre + frontStock / 2);
                slide.add(pull);
            }
        }
        else if (isShoeTray(k)) {
            // A shoe pull-out: its low tray box behind its board upstand, set where a drawer's inner front is (shoe-tray.ts).
            const stock = wardrobePanelThickness(studioCtx, design), up = innerFront(d, base, trayFrontHeight(runner), fit, inside, stock);
            const sp = hingeSpacers(cx, sw, up.y0, up.y1, P);
            drawShoeTray({ box, still: group, slide: sliding(runner, d), it, runner, cx: coreX + (sp.left - sp.right) / 2, width: coreW - sp.left - sp.right,
                gap: fit.side, floor: base,
                frontZ0: up.z0 - d / 2, frontZ1: up.z1 - d / 2, rearZ: backFaceOf(studioCtx, design) - d / 2 + 1, room: coreH - riseAt(), wall: drawerBoxWallThickness(studioCtx, design),
                materials: { panel: P, box: D, metal: mh, leather: matte }, pairs: Math.max(1, WardrobePlanner.geo.shoePairs(coreW)), pitch: WardrobePlanner.geo.shoeW() });
        }
        else if (['shelf', 'folded', 'seasonal', 'shoe', 'basket'].includes(k)) {
            if (k === 'shoe') {
                const pairs = Math.max(1, WardrobePlanner.geo.shoePairs(sw)), sh = Math.min(9, hh - shelf - 1);
                for (let j = 0; j < pairs; j++) {
                    for (let q = 0; q < 2; q++) {
                        const px = cx - (pairs - 1) * WardrobePlanner.geo.shoeW() / 2 + j * WardrobePlanner.geo.shoeW() + (q ? 5 : -5);
                        if (!clears(px - 4, px + 4, base + sh)) continue;
                        const pair = shoe(7.6, sh, Math.min(27, d - 5), matte(SHOE_COLOURS[j % 6]!), matte('#2b2724'));
                        pair.position.set(px, base, 1);
                        group.add(pair);
                    }
                }
            }
            else if (k === 'shelf' && shelfPossession(it.purpose ?? '')) {
                // A possession that stands upright on the shelf, drawn at the size its registry entry gives.
                const held = shelfPossession(it.purpose ?? '')!, { unit, pitch } = { unit: held.holder.unit, pitch: held.holder.pitch };
                const unitD = Math.min(unit.depth, d - 6), count = unitsOnShelf(held.holder, sw);
                const fits = hh >= unit.height + 2;
                for (let j = 0; j < count && fits; j++) {
                    const bx = cx - (count - 1) * pitch / 2 + j * pitch;
                    if (!clears(bx - unit.width / 2, bx + unit.width / 2, base + unit.height)) continue;
                    if (held.key === 'handbags' && handbag) {
                        handbag(group, bx, base, 0, unit.width, unit.height, unitD, HANDBAG_COLOURS[j % HANDBAG_COLOURS.length]!);
                    } else if (held.key === 'books') {
                        bookRun(unit.width, unit.height, unitD, j, (colour, w, h, depth, x, y, z) =>
                            box(w, h, depth, bx + x, base + y, z, matte(colour)));
                    } else {
                        box(unit.width, unit.height, unitD, bx, base + unit.height / 2, 0, resources.M(COL[(j * 2) % 8]!));
                        if (unit.handle) box(unit.width * .45, 1, 1.2, bx, base + unit.height + .5, 0, mh);
                    }
                }
            }
            else if (k === 'folded' || (k === 'shelf' && ['folded', 'pants'].includes(it.purpose ?? ''))) {
                const stacks = WardrobePlanner.geo.foldStacks(sw, false), layers = Math.min(5, Math.floor((hh - 5) / 4)), fw = Math.min(23, sw - 4);
                for (let j = 0; j < stacks; j++) {
                    const px = cx - (stacks - 1) * WardrobePlanner.geo.foldW() / 2 + j * WardrobePlanner.geo.foldW();
                    for (let q = 0; q < layers; q++) {
                        if (!clears(px - fw / 2, px + fw / 2, base + 3.2 + q * 3.5)) break;
                        // Each folded garment a little different in width and set, as a real stack is.
                        const lay = ((j * 7 + q * 3) % 5) / 4 - .5, fold = softBox(fw - 1 + lay, 3.4, Math.min(30, d - 5), cloth(GARMENT_COLOURS[(j * 2 + q) % GARMENT_COLOURS.length]!), 1.5);
                        fold.position.set(px + lay * 1.2, base + 1.7 + q * 3.5, 2 + lay);
                        group.add(fold);
                    }
                }
            }
            else if (k === 'seasonal' || ['seasonal', 'linen', 'luggage'].includes(it.purpose ?? '')) {
                const size=storageBoxSize(getRenderDesign().profile);
                const count=it.boxes??packStorageBoxes(sw,d,0,size).capacity;
                const packing=packStorageBoxes(sw,d,count,size);
                for(const position of packing.positions){
                    const bx=cx+position.x,bz=position.z;
                    const rise=riseAt(sw/2+position.x-size.width/2,sw/2+position.x+size.width/2);
                    if(size.height>hh-shelf-rise+.01)continue;
                    if(!clears(bx-size.width/2,bx+size.width/2,y+rise+size.height))continue;
                    // A linen storage box with a cut-out handle in its front.
                    box(size.width,size.height,size.depth,bx,y+rise+size.height/2,bz,cloth('#b7aa91'));
                    box(Math.min(9,size.width-4),2.4,.3,bx,y+rise+size.height*.7,bz+size.depth/2+.2,resources.M('#4f463b'));
                }
            }
            else if (k === 'basket') {
                // The basket and its pull travel on their runners; the shelf over it stays.
                const depth = depthBehindDoors(studioCtx, { ...design, d }), slide = sliding(SET_SLIDES, depth);
                // As the fit proof checks it (domain/fit/fitting-bodies.ts): its cage, and the pull on its front edge.
                for (const [n, b] of wireBasketBody({ x0: coreX - coreW / 2, x1: coreX + coreW / 2, y0: base, y1: y + coreH, depth }).entries())
                    box(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1 - d) / 2, n ? mh : resources.M('#8d99ae', { wireframe: true }), slide);
            }
        }
        else if (k === 'void') {
        }
        else if (k === 'pants') {
            const count = Math.max(1, WardrobePlanner.geo.pantsCount(coreW));
            if (trouserPullOut) {
                const drop = Math.max(5, Math.min(60, coreH - riseAt() - 12));
                const depth = depthBehindDoors(studioCtx, { ...design, d });
                trouserPullOut(sliding(SET_SLIDES, depth), coreX, y + coreH - 7, (depth - d) / 2, coreW, Math.min(depth - 10, 44), drop, count, resolveMaterials(design).internalAccessoryFinish);
            } else {
                box(Math.max(4, coreW - 5), 1.5, d - 8, coreX, y + coreH - 7, -1, ma);
                for (let j = 0; j < count; j++) {
                    const px = coreX - (count - 1) * 3 + j * 6;
                    box(1, 1, Math.min(d - 10, 40), px, y + coreH - 9, 0, ma);
                    box(2, Math.min(coreH - 14, 60), Math.min(d - 15, 28), px, y + (coreH - 14) / 2 + 2, 0, cloth(GARMENT_COLOURS[j % GARMENT_COLOURS.length]!));
                }
            }
        }
        else {
            // Rails hang only across the part of the fitting where garments clear the top.
            // A rail run front to back is as long as the depth fittings have (behind sliding doors' tracks, less than the
            // piece's): 2 cm short of the piece's depth otherwise, as before.
            const behindTracks = slides(getRenderDesign()), room = behindTracks ? fittingDepthOf(studioCtx, getRenderDesign()) : null, reach = room ? room.depth + 2 : d;
            const ry = y + coreH - railDropOf(getRenderDesign()), radius = railRadius(), front = !!it.front, len = front ? reach - 8 : Math.max(4, coreW - 3), r = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 12), ma);
            r.rotation[front ? 'x' : 'z'] = Math.PI / 2;
            // Behind sliding doors the leaves run inside the piece: rail and garments are centred in the depth left behind
            // the tracks, and a garment (its turn on the hanger, sleeves and hem standing out about 1.45 times its shoulders)
            // drawn no deeper than that depth. Otherwise centred in the piece, as before.
            const gz = room ? Math.min(42, (room.depth - 2) / GARMENT_SPREAD) : Math.min(reach - 14, 42);
            const shift = room ? (room.z0 + room.z1) / 2 - d / 2 : 0;
            r.position.set(coreX, ry, shift);
            r.castShadow = true;
            group.add(r);
            const maxHang = WardrobePlanner.geo.hangCount(coreW, front, reach, k);
            const c = Math.min(12, Math.max(1, maxHang));
            const defaultSp = WardrobePlanner.geo.spacing(k);
            const sp = front ? defaultSp : Math.min(14, Math.max(defaultSp, (len - 24) / Math.max(1, c - 1)));
            const gh = Math.min(k === 'long' ? getRenderDesign().profile.longDrop : coreH - 12, coreH - 10, coreH - riseAt() - 9);
            for (let j = 0; j < c; j++) {
                const g = gh; // Drape Lab variation amount: 0%.
                const kind: GarmentKey = k === 'long' ? 'coat' : 'shirt';
                const color = GARMENT_COLOURS[j % GARMENT_COLOURS.length]!;
                if (front) {
                    garment(coreX, ry - 3, shift - (c - 1) * sp / 2 + j * sp, g, Math.min(coreW - 8, 42), color, true, kind);
                }
                else {
                    garment(coreX - (c - 1) * sp / 2 + j * sp, ry - 3, shift, g, gz, color, false, kind);
                }
            }
            if (k === 'lift') {
                [-1, 1].forEach(side => box(1.8, Math.min(45, coreH / 2), 2, coreX + side * (coreW / 2 - 4), ry - 20, 1, mh));
                // The pull rod and handle stand at the front of the space: behind sliding doors' tracks, not through the leaves.
                const rodZ = room ? Math.min(d / 2 - 7, room.z1 - d / 2 - 2) : d / 2 - 7;
                box(1.2, Math.min(65, coreH - 12), 1.2, coreX, ry - Math.min(65, coreH - 12) / 2, rodZ, mh);
                box(12, 2, 2, coreX, ry - Math.min(65, coreH - 12), rodZ, mh);
            }
        }
    }
    return { mod };
}
