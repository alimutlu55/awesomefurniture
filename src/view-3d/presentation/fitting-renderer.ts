import type { LeafHandleOverride } from '../../design/domain/wardrobe/front-settings';
import { fittingsShowFronts } from '../../design/domain/furniture/furniture-traits';
import { cornerDoorSides } from '../../furniture/domain/kitchen/fitting-fronts';
import { plinthOf } from '../../furniture/domain/wardrobe/carcass';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { createDecorMaterial, createHandleMaterial } from './cabinet-materials';
import type * as THREE from 'three';
import type { EditorDesign, EditorItem } from '../../design/domain/wardrobe/editor-design';
import { drawerBoxWallThickness } from '../../catalogue/domain/make/board-values';
import { backFaceOf, baseDepthOf, interiorFloorOf, wardrobePanelThickness, wardrobeShelfThickness } from '../../furniture/domain/wardrobe/carcass';
import type { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { pieceRunner } from '../../catalogue/domain/hardware/piece-runner';
import type { PullOutSlides } from '../../catalogue/domain/hardware/runner-geometry';
import { drawerExtension, drawerTravel } from '../../furniture/domain/wardrobe/drawer-runners';
import { travelling } from './drawer-slide';
import type { GarmentKey } from './garment-types';
import type { createHandbagRenderer } from './handbag-renderer';
import type { createTrouserRenderer } from './trouser-renderer';
import { findHandleFinish, resolveHandle, resolveLeafHandle } from '../../catalogue/domain/wardrobe/handles';
import type { createViewportResources } from './viewport-resources.js';
import type { BoxBuilder } from './frame-geometry';
import { type FittingCut, type FittingFinish, type FittingPanel, fittingPlace, type FittingPlace, type FittingSpot, type FittingTools } from './fitting-place';
import { drawDrawer, type DrawerTools, drawShoePullOut } from './drawer-fitting-renderer';
import { drawShelfContents, type ShelfTools } from './shelf-contents-renderer';
import { drawHanging, drawTrouserPullOut, type HangingTools } from './hanging-fitting-renderer';
import { createKitchenFittingRenderer } from './kitchen-fitting-renderer';
import { cornerDoorSide } from '../../furniture/domain/kitchen/kitchen-fronts';
import { kitchenShelfSpan } from '../../furniture/domain/kitchen/kitchen-shelves';
import { frontRevealOf } from '../../furniture/domain/wardrobe/front-values';

import { fitting, hasTrait } from '../../design/domain/wardrobe/fittings';
import type { FaceWidth } from '../../furniture/domain/kitchen/corner-widths';
import { frontMadeStyle } from '../../furniture/domain/wardrobe/made-fronts';
import { createRunningFigure, type RunningFigure } from './running-figure';
import { frameMetal } from './front-surface';
import { drawerFronts } from '../../furniture/domain/drawings/drawer-fronts';
import { piecefronts } from '../../furniture/domain/drawings/fronts';
import { type Board, cabinetBoards, type MountedBoard } from '../../furniture/domain/boards/cabinet-boards';
import { setIn } from '../../furniture/domain/wardrobe/fitting-sets';
import { isShoeTray } from '../../furniture/domain/wardrobe/shoe-tray';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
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
    getRenderDesign(): EditorDesign;
    garment(cx: number, top: number, z: number, height: number, depth: number, color: string, front?: boolean, kind?: GarmentKey): void;
    handbag?: ReturnType<typeof createHandbagRenderer>['handbag'];
    trouserPullOut?: ReturnType<typeof createTrouserRenderer>['trouserPullOut'];
}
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
    /** What travels of a pull-out in a piece this deep, on the slides it comes on: the piece's drawer runners or a set's own. */
    const sliding = (slides: PullOutSlides, depth: number) => travelling(group, drawerTravel(slides, drawerExtension(slides, depth, backFaceOf(studioCtx, design))));
    const kitchen = fittingsShowFronts(design)
        ? createKitchenFittingRenderer({ studioCtx, runner, box, group, d, rearFace: backFaceOf(studioCtx, design), unit: design.unit, doorHang: design.doorHang, faceWidths, cabinetWidth: design.w, cabinetHeight: design.h,
            plinthHeight: plinthOf(design), falseFronts: piecefronts(studioCtx, design, faceWidths).fronts.filter(f => f.fixedTop !== undefined),
            materials: { front: mf, inside: mp, drawer: md, drawerBottom: mb, door, hardware: mh, M: resources.M },
            handleless: resolveHandle(studioCtx, resolveMaterials(design)).none,
            shelfThickness: wardrobeShelfThickness(studioCtx, design), panelThickness: wardrobePanelThickness(studioCtx, design), drawerThickness: drawerBoxWallThickness(studioCtx, design),
            handle: resolveHandle(studioCtx, resolveMaterials(design)), reveal: frontRevealOf(design),
            shelfSpan: (x0: number, x1: number) => kitchenShelfSpan(studioCtx, design, x0, x1), seatSpan: { z0: backFaceOf(studioCtx, design), z1: baseDepthOf(studioCtx, design).z1 }, frontStyle: f => frontMadeStyle(studioCtx,
                design, f), styleMaterials,
            figure, ownFront: kitchenOwnFront, ownHandle: it => pullOf(it.handle), opens: true, cornerSide: it => (corners ??= cornerDoorSides(studioCtx, design)).get(it) ?? cornerDoorSide(it),
            setAt: (it, w) => setIn(studioCtx, design, it, w, it.h) }) : null;
    if (kitchen) ((group.userData.ownedMaterials ??= []) as THREE.Material[]).push(...kitchen.owned);
    const pieceFinish: FittingFinish = { panel: mp, front: mf, box: md, boxBottom: mb };
    const tools = { studioCtx, design, getRenderDesign, resources, box, group, d, metal: mh, cloth, matte, sliding,
        runner, hingeSpacers, drawerFrontAt, figure, styleMaterials, pullOf, handbag, rail: ma, garment, trouserPullOut } satisfies DrawerTools & ShelfTools & HangingTools;
    /** `cut` is present when the fitting meets a sloped or stepped top (fitting-place.ts). */
    function mod(it: EditorItem, cx: number, y: number, sw: number, _supported = true, _capped = false, topSpans: readonly FittingPanel[] = [{ x0: 0, x1: sw }], bottomSpans: readonly FittingPanel[] = [{ x0: 0, x1: sw }],
        support = [{ x0: 0, x1: sw, rise: y > interiorFloorOf(studioCtx, getRenderDesign()) + .05 ? wardrobeShelfThickness(studioCtx, design, it) : 0 }],
        ceiling = h - wardrobePanelThickness(studioCtx, design), cut?: FittingCut, sides: readonly { x0: number; x1: number }[] = [], frontSpan = { y0: y, y1: y + it.h }) {
        const spot: FittingSpot = { it, cx, y, sw, topSpans, bottomSpans, support, ceiling, cut, sides, frontSpan }, ofKitchen = fitting(it.k)?.kitchen;
        // One fittings list (D4): a kitchen unit draws the fittings that suit it with their fronts over its carcass; a rail, a
        // folded shelf or a trouser pull-out in it is drawn as in a wardrobe.
        if (kitchen && ofKitchen) {
            drawInUnit(kitchen.kitchenFitting, tools, spot, cutBoards());
            return;
        }
        // A kitchen fitting in a wardrobe or storage piece (a cargo pull-out in a sideboard, an oven in a tall cupboard) stands
        // behind the piece's doors: its body, a mechanism's frame or an appliance's casing, in the space it takes.
        if (!kitchen && ofKitchen && !ofKitchen.inWardrobes) {
            box(Math.max(2, sw - 1), Math.max(2, it.h - 1), Math.max(2, d - 8), cx, y + it.h / 2, -1, hasTrait(it.k, 'appliance') ? mh : mp);
            return;
        }
        const place = fittingPlace(tools, pieceFinish, spot, overlayFrontOver);
        drawBoards(place, interiorFloorOf(studioCtx, getRenderDesign()));
        drawContents(tools, place);
    }
    return { mod };
}

/** A kitchen unit's own fitting, with the fixed boards cut in its space: its seat, and what a pull-out's runners are screwed
 * to (kitchen-seats.ts). */
function drawInUnit(kitchenFitting: ReturnType<typeof createKitchenFittingRenderer>['kitchenFitting'], tools: Pick<FittingTools, 'studioCtx' | 'getRenderDesign'>,
    { it, cx, y, sw, ceiling }: FittingSpot, boards: readonly Board[]) {
    const { studioCtx } = tools, unit = tools.getRenderDesign(), half = unit.w / 2, stock = wardrobePanelThickness(studioCtx, unit), x = cx + half;
    const fixed = boards.filter(b => b.name === 'Shelf' && b.note === 'fixed' && b.x0 < x && b.x1 > x && b.y0 > y - .01 && b.y1 < y + it.h + .01);
    kitchenFitting(it, cx, y, sw, { bottom: interiorFloorOf(studioCtx, unit), top: ceiling }, { left: -half + stock, right: half - stock }, fixed);
}
/** The boards over and under a fitting: none over it against the ceiling, none under it on the interior floor or where it
 * hangs. */
function drawBoards({ it, cx, y, sw, ceiling, topSpans, bottomSpans, slab, shelf, board, finish }: FittingPlace, floor: number) {
    const lay = (spans: readonly FittingPanel[], top: number) => {
        for (const span of spans) slab(span.x1 - span.x0, shelf, board.depth, cx - sw / 2 + (span.x0 + span.x1) / 2, (span.y1 ?? top) - shelf / 2, board.centre, finish.panel);
    };
    if (!(y + it.h >= ceiling - .05)) lay(topSpans, y + it.h);
    if (!hasTrait(it.k, 'hanging') && y > floor + .05) lay(bottomSpans, y + shelf);
}
/** What is in a fitting, by its kind: a kind on no list here hangs from a rail, and free space is empty. */
function drawContents(tools: DrawerTools & ShelfTools & HangingTools, place: FittingPlace) {
    const { k } = place.it;
    if (k === 'drawer' || k === 'sdrawer') drawDrawer(tools, place);
    else if (isShoeTray(k)) drawShoePullOut(tools, place);
    else if (['shelf', 'folded', 'seasonal', 'shoe', 'basket'].includes(k)) drawShelfContents(tools, place);
    else if (k === 'pants') drawTrouserPullOut(tools, place);
    else if (k !== 'void') drawHanging(tools, place);
}
