import type { ShapeTemplateId, WardrobeShape } from '../../../design/domain/wardrobe/shape/outline';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { ShapeFrame } from '../../../furniture/application/shape-edits';
import { noopAnalytics, type TrackEvent } from '../../../usage/application/analytics-port';
import { createKitchenConstructionCommands } from './kitchen-construction';
import { createPieceStandCommands } from '../../../furniture/application/commands/piece-stand-commands';
import { createTopCommands } from '../../../furniture/application/commands/top-commands';
import { createCornerCommands } from '../../../furniture/application/commands/corner-commands';
import { createWallStripCommands } from './wall-strip-commands';
import { hangingHeight } from '../../../furniture/domain/catalog/starting-values';
import { growRearWithFront } from '../../../furniture/application/commands/front-growth';
import { ceilingClearance, CEILING_CLEARANCE_TOLERANCE } from '../../domain/studio/studio-clearance';
import { chooseInside, nothingChosen, type EditorCabinet, type EditorScene, startingScene } from '../../../editing/application/projects/editor-scene';
import { createEditorState, emptyCabinet, createCabinetStates } from '../../../furniture/application/projects/editor-state';
import type { CreationSize } from './place-created-cabinet';
import { studioBounds } from '../../../design/domain/studio/studio';
import { roomOfWall } from '../../../room/domain/room-polygons';
import { createStudioCommands } from './studio-commands';
import { createPieceCommands } from './piece-commands';
import { createCeilingCommands } from './ceiling-commands';
import { createAlignCommands } from './align-commands';
import { createFillCommands } from './fill-commands';
import { createReachCommands } from '../../../furniture/application/commands/reach-commands';
import { createPaintCommands } from './paint-commands';
import { createKitchenCommands } from './kitchen-commands';
import { studioObstacles } from '../../../room/domain/studio-obstacles';
import { createStudioRoomEdits } from './studio-room-edits';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { createPieceDesignCommands, createPieceWorkbench } from '../../../furniture/application/commands/piece-design-commands.js';
import { createKeepFronts } from '../../../furniture/application/commands/keep-fronts';
import { createFromTemplate } from '../../../furniture/domain/wardrobe/shape/shape-templates';
import { plinthOf, wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { savedShape, toppedShape } from '../../../furniture/domain/wardrobe/shape/own-top';
import { hangOnBays } from '../../../furniture/domain/wardrobe/bay-fronts';
import { friendlyProblem, resolveShape, maxHeight, shapeProblems } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { keepDoorsEqual } from '../../../furniture/domain/wardrobe/equal-doors';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { pieceOf, roomOf } from '../../domain/pieces/pieces';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { RoomUnder } from '../projects/room-under';
import type { PresetAsk } from '../../../furniture/domain/new-storage-piece';
import { furnitureOffer } from '../../../furniture/domain/furniture-offer';
import { kitchenPreset } from '../../../furniture/domain/kitchen/kitchen-design';
import type { BuiltInStudioId } from '../../../design/domain/studio/studio-templates';
interface SceneCommandOptions {
    initialDesign?: (preset?: string, empty?: boolean, asked?: PresetAsk) => EditorDesign;
    checkpoint?: () => void;
    discardCheckpoint?: () => void;
    report?: (message: string) => void;
    /** What a person has to know of it (`CommandEffects.announce`): what came with a sink or hob, or why it has
     * no place; a finish not listed in a thickness the piece has; why a top was not set. Not given: `report` says it. */
    announce?: (message: string) => void;
    track?: TrackEvent;
    /** Asked of every place a sink or hob is put at. Not given: worktop all round is all a place is asked for, and a new one
     * keeps its width (a trial in memory, or a design given before that is opened as it was given). */
    roomUnder?: RoomUnder | undefined;
    /** What the studio offers (materials for stock-backed fronts, the kitchen presets `addKitchenUnit` adds) and what a
     * new piece is stamped with: the business's, always given (B78). */
    studioCtx: StudioContext;
    /** The room Reset starts in: the business's starting room (B81), else the bedroom. */
    startingRoom?: BuiltInStudioId | undefined;
}
export function createSceneCommands(getScene: () => EditorScene, { studioCtx, initialDesign = (preset, empty, asked) => createEditorState(studioCtx, preset, empty, asked), checkpoint = () => { },
    discardCheckpoint = () => { }, report = () => { }, announce = report, track = noopAnalytics.track, roomUnder, startingRoom }: SceneCommandOptions) {
    const { resetCabinetState } = createCabinetStates({ studioCtx });
    let spare: EditorCabinet | null = null;
    const active = (): EditorCabinet => { if (!getScene().wardrobes.length) return spare ??= emptyCabinet(createEditorState(studioCtx));
        const cabinet = getScene().wardrobes.find(w => w.id === getScene().activeWardrobe); if (!cabinet)
        throw new Error('Active wardrobe is missing.'); return cabinet; };
    const offer = furnitureOffer(studioCtx), fittings = offer.fittingLimit;
    const collision = createCabinetGeometry(studioCtx, () => getScene().wardrobes, () => studioObstacles(getScene().studio));
    const geometry = createWardrobeGeometry(studioCtx, () => active().state, undefined, { fittings });
    const keepFronts = createKeepFronts({ studioCtx, getDesign: () => active().state });
    const design = createPieceDesignCommands(createPieceWorkbench(studioCtx, active, { report, announce }, { fittings, items: studioCtx, limits: studioCtx.limits }));
    const studio = createStudioCommands(studioCtx, getScene, { checkpoint, discardCheckpoint, report });
    const ceilings = createCeilingCommands(studioCtx, getScene, report, { fittings, items: studioCtx, limits: studioCtx.limits });
    /** A kitchen unit with no row to join, or no place at its ends, goes into the middle of the room (the room in view), inside its walls (the piece's
     * `inRoomMiddle`: the middle of an L-shaped room can lie outside it), or beside the others when there is no room. Only
     * the walls are asked, never the other pieces: the person moves it where they want it. Searching every wall for room
     * worked out every board of every piece for each place tried, which froze a full kitchen for many seconds. */
    const placeAlone = (cabinet: EditorCabinet, placement: CreationSize = {}) => {
        createPieceDesignCommands(createPieceWorkbench(studioCtx, () => cabinet, { report }, { fittings, items: studioCtx, limits: studioCtx.limits })).fitToShape();
        const scene = getScene(), bounds = scene.studio ? studioBounds(scene.studio) : null;
        // Inside the room's walls, as near its middle as they allow (the piece's own rule); only the walls are asked. In a
        // plan of several rooms, the room of the wall in view.
        const inView = scene.studio ? roomOfWall(scene.studio, placement.placementWall) : undefined;
        const spot = bounds && pieceOf(studioCtx, cabinet).inRoomMiddle(roomOf(studioCtx, scene.studio), inView?.floor);
        if (spot) Object.assign(cabinet, { x: Math.round(spot.x), z: Math.round(spot.z), angle: spot.angle });
        else if (bounds) Object.assign(cabinet, { x: Math.round((bounds.x0 + bounds.x1) / 2), z: Math.round((bounds.z0 + bounds.z1) / 2), angle: 0 });
        else if (scene.wardrobes.length) {
            const box = collision.sceneBounds();
            cabinet.x = Math.round((box.x + box.w / 2 + collision.cabinetBounds(cabinet).hw + 15) * 10) / 10;
        }
        return cabinet;
    };
    /** A platform preset, else a card of a business's own unit type it offers (B73); an own one it does not offer is none. */
    const presetOf = (key: string) => kitchenPreset(key) ?? offer.kitchenPresets.find(entry => entry.id === key)?.item;
    const kitchen = createKitchenCommands(getScene, { checkpoint, report, announce, placeAlone, presetOf, offered: () => offer.kitchenPresets.map(entry => entry.item), roomUnder, studioCtx });
    /** Adds a unit of a kitchen preset the business offers (B23); one it does not offer is refused, with a message. */
    const addKitchenUnit: typeof kitchen.addKitchenUnit = (presetKey, placement) => {
        const preset = presetOf(presetKey);
        if (preset && !offer.offersKitchenPreset(preset.key)) { report(preset.name + ' is not offered here'); return null; }
        return kitchen.addKitchenUnit(presetKey, placement);
    };
    /** Why an edit of a cabinet was refused: the piece names what it would run into. */
    const blockedMessage = (change: string, candidate: EditorCabinet) => {
        const scene = getScene(), piece = pieceOf(studioCtx, candidate);
        const hit = piece.obstruction(roomOf(studioCtx, scene.studio, scene.wardrobes.map(c => c.id === candidate.id ? candidate : c)));
        return piece.sayRefused(change, hit ?? { what: 'piece', other: null });
    };
    const shapeEditProblem = (shape: WardrobeShape, frame?: ShapeFrame): string | null => {
        const cabinet = active(), w = frame?.w ?? cabinet.state.w;
        const [minW, maxW] = furnitureModule(cabinet.state).sizes(studioCtx, cabinet.state).w;
        if (!Number.isFinite(w) || (w !== cabinet.state.w && (w < Math.max(minW, geometry.minTotal()) - .01 || w > maxW))) return 'Keep the wardrobe within its allowed width.';
        if (frame && (!Number.isFinite(frame.x) || !Number.isFinite(frame.z))) return 'Wardrobe position must be a number.';
        const problem = shapeProblems(toppedShape({ ...cabinet.state, shape }, shape), w, wardrobePanelThickness(studioCtx, cabinet.state), plinthOf(cabinet.state))[0];
        if (problem) return friendlyProblem(problem);
        const candidate = { ...cabinet, ...(frame ? { x: frame.x, z: frame.z } : {}), state: { ...cabinet.state, w, shape, h: maxHeight(shape) } };
        const underCeiling = ceilings.shapeBlocked(candidate, shape);
        if (underCeiling) return underCeiling;
        return collision.cabinetCollides(candidate) ? blockedMessage('That shape', candidate) : null;
    };
    const growCabinetFront = (c: EditorCabinet, shape: WardrobeShape, original: WardrobeShape, frame?: ShapeFrame): WardrobeShape => {
        const w = frame?.w ?? c.state.w;
        const blocked = ceilingClearance(getScene().studio, { ...c, ...(frame ?? {}), w, d: c.state.d }, 0);
        return growRearWithFront(original, shape, next => shapeProblems(toppedShape({ ...c.state, shape: next }, next), w, wardrobePanelThickness(studioCtx, c.state), plinthOf(c.state)).length > 0 || blocked({ ...next,
            top: next.top.map(p => ({ ...p, y: p.y - CEILING_CLEARANCE_TOLERANCE })) }));
    };
    const pieces = createPieceCommands(studioCtx, getScene, { checkpoint, report, track, cabinet: {
        active, initialDesign, collision, ceilings, geometry, design, blockedMessage, growFrontShape: growCabinetFront, discardCheckpoint,
        duplicateKitchenUnit: kitchen.duplicateKitchenUnit, fittings, items: studioCtx, limits: studioCtx.limits,
        hangingHeight: design => hangingHeight(studioCtx, design, studioCtx.stamp.parameters),
    }, addKitchenUnit, studioCtx });
    const align = createAlignCommands(studioCtx, getScene, collision);
    const late = { size: (_axis: 'w' | 'h', _value: number) => false };
    // Pressed in the Size panel, which hides a passing message: what they say has to be read there.
    const fill = createFillCommands({ studioCtx, getScene, active, checkpoint, discardCheckpoint, report: announce, resize: (axis, value) => late.size(axis, value) });
    /** The active piece under a new outline, its inside refitted unless it is a live preview. */
    function reshape(asked: WardrobeShape, recordHistory: boolean, refit: boolean, frame?: ShapeFrame): boolean {
        const shape = savedShape(asked), cabinet = active(), state = cabinet.state, problem = shapeEditProblem(shape, frame);
        if (problem) {
            // Room boundaries silently stop the edit. Keep feedback for
            // malformed skeletons, such as a panel that is too narrow.
            const geometryProblem = shapeProblems(toppedShape({ ...state, shape }, shape), frame?.w ?? state.w, wardrobePanelThickness(studioCtx, state), plinthOf(state))[0];
            if (geometryProblem) report(friendlyProblem(geometryProblem));
            return false;
        }
        const h = maxHeight(shape), widthChanged = frame && frame.w !== state.w;
        if (JSON.stringify(shape) === JSON.stringify(state.shape) && (!frame || (frame.w === state.w && frame.x === cabinet.x && frame.z === cabinet.z))) return false;
        const previous = { ...state };
        if (recordHistory) checkpoint();
        const widthsBefore = geometry.widths();
        if (frame) { state.w = frame.w; cabinet.x = frame.x; cabinet.z = frame.z; }
        state.shape = shape;
        if (state.shape.template === 'room') state.shape.template = 'custom';
        state.h = h;
        state.proposal = null;
        // Live previews skip refitting so a drag never destroys fittings; the
        // final commit refits once.
        if (refit) {
            const equal = widthChanged ? keepDoorsEqual(studioCtx, previous, state) : null;
            if (equal) Object.assign(state, equal);
            design.fitToShape(widthChanged ? design.refitAfterSize(0, equal ? undefined : widthsBefore) : []);
        }
        return true;
    }
    const commands = {
        ...createKitchenConstructionCommands(studioCtx, getScene, checkpoint, report),
        ...createPieceStandCommands(studioCtx, getScene, { checkpoint, discardCheckpoint, report, refused: announce, active, blocked: c => collision.cabinetCollides(c) ? blockedMessage('Standing it there', c) : null,
            hangingHeight: design => hangingHeight(studioCtx, design, studioCtx.stamp.parameters) }),
        ...createCornerCommands(studioCtx, { checkpoint, report, active }),
        ...createWallStripCommands(studioCtx, getScene, { checkpoint, discardCheckpoint, report: announce, active, resize: (axis, value) => late.size(axis, value) }),
        ...createTopCommands(studioCtx, { checkpoint, refused: announce, active, blocked: c => collision.cabinetCollides(c) ? blockedMessage('That top', c) : null }),
        /** A new default design, replacing every wardrobe and the entire room in one undo step. */
        resetScene() {
            checkpoint();
            const scene = getScene();
            delete scene.studio;
            Object.assign(scene, startingScene(startingRoom));
        },
        shapeEditProblem,
        growFrontShape: (shape: WardrobeShape, original = resolveShape(studioCtx, active().state), frame?: ShapeFrame) => growCabinetFront(active(), shape, original, frame),
        /** A front handle can use its clearance while the rear stays at its previous height. */
        frontShape(shape: WardrobeShape, original = resolveShape(studioCtx, active().state)): WardrobeShape {
            if (shape.back || !original || !ceilings.shapeBlocked(active(), shape)) return shape;
            return { ...shape, back: original.back ?? original.top.map(p => p.y) };
        },
        ...studio,
        ...kitchen,
        ...pieces,
        ...align,
        ...fill,
        ...createReachCommands(getScene, { checkpoint, report }),
        ...createPaintCommands(studioCtx, getScene, { checkpoint, discardCheckpoint, report, announce, fittings, items: studioCtx, limits: studioCtx.limits }),
        /** Room edits reshape the wardrobes under any ceiling they move. */
        placeStudio(id: Parameters<typeof studio.placeStudio>[0]) {
            const ok = studio.placeStudio(id);
            if (ok) ceilings.followAll();
            return ok;
        },
        ...createStudioRoomEdits(getScene, studio, ceilings),
        addStudioCeiling(shape: string, wall?: string) {
            const id = studio.addStudioCeiling(shape, wall);
            if (id) ceilings.followAll();
            return id;
        },
        /** After a live room drag (`refit` false) and when it is committed. True when a wardrobe changed. */
        followCeilings: (refit = true) => ceilings.followAll(refit),
        /** Replace the skeleton with a template's starting geometry. An empty
         * wardrobe also takes the template's sections; fittings are refitted. */
        applyShapeTemplate(template: ShapeTemplateId) {
            const cabinet = active(), state = cabinet.state, empty = !state.secs.some(items => items.length) && !state.dividers.length;
            const stock = wardrobePanelThickness(studioCtx, state);
            const start = createFromTemplate(template, { studioCtx, w: state.w, h: state.h, maxN: geometry.maxN(), thickness: stock, plinth: plinthOf(state) });
            const next = structuredClone(state);
            if (empty) {
                Object.assign(next, { n: start.n, wt: start.wt });
                delete next.openFloors;
                hangOnBays(studioCtx, state, next, 'anew');
            }
            const shape = structuredClone(start.shape);
            // Anchored steps follow existing partitions only when those partitions exist.
            if (!empty) shape.top.forEach(p => { if (p.partition !== undefined && p.partition >= next.n - 1) delete p.partition; });
            if (shapeProblems(toppedShape({ ...state, shape }, shape), state.w, stock, plinthOf(state)).length) {
                report('This shape does not fit a ' + state.w + ' cm wide wardrobe.');
                return false;
            }
            const underCeiling = ceilings.shapeBlocked(cabinet, template === 'regular' ? { template, top: [{ x: 0, y: state.h }, { x: state.w, y: state.h }] } : shape);
            if (underCeiling) {
                return false;
            }
            if (template === 'regular') delete next.shape;
            else next.shape = shape;
            next.h = maxHeight(shape);
            if (collision.cabinetCollides({ ...cabinet, state: next })) {
                report('Something stands in the way of this shape.');
                return false;
            }
            checkpoint();
            keepFronts(() => {
                Object.assign(state, next);
                if (empty) chooseInside(cabinet, { bay: Math.min(cabinet.chosen.bay, start.n - 1) });
                if (!next.openFloors) delete state.openFloors;
                if (template === 'regular') delete state.shape;
                state.proposal = null;
                design.fitToShape();
            });
            return true;
        },
        /** Commit an edited skeleton. Invalid geometry is rejected with its reason;
         * fittings and shelf boards that no longer fit are compacted or removed. */
        setShape(shape: WardrobeShape, recordHistory = true, refit = true, frame?: ShapeFrame): boolean {
            const edit = () => reshape(shape, recordHistory, refit, frame);
            return refit ? keepFronts(edit) : edit(); // A live preview changes the outline alone: the doors wait for the commit.
        },
        resetCabinet() {
            const cabinet = active(), state = resetCabinetState(cabinet.state, initialDesign);
            if ('refused' in state) { report(state.refused); return false; }
            if (collision.cabinetCollides({ ...cabinet, state })) {
                report('Move this ' + furnitureTraits(cabinet.state).noun + ' before resetting it.');
                return false;
            }
            checkpoint();
            Object.assign(cabinet.state, state);
            cabinet.chosen = nothingChosen();
            // Whoever it was said uses it still does.
            return true;
        },
    };
    late.size = (axis, value) => commands.setCabinetSize(axis, value, false);
    return commands;
}
