import type { ShapeTemplateId, WardrobeShape } from '../../../design/domain/wardrobe/shape/outline';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { createInstallationReconciliation } from '../projects/installation-reconciliation';
import { bayAlone, nothingChosen, type EditorCabinet, type EditorScene } from '../../../editing/application/projects/editor-scene';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry';
import { standsInRuns } from '../../../design/domain/furniture/furniture-traits';
import type { PresetAsk } from '../../../furniture/domain/new-storage-piece';
import type { Pose } from '../../domain/pieces/piece-model';
import { carriesWorktop, isWorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import { setCabinetWidths } from '../../../furniture/domain/kitchen/kitchen-fit';
import { pieceMobility } from '../../domain/pieces/piece-kinds';
import { pieceOf, roomOf } from '../../domain/pieces/pieces';
import { studioObstacles } from '../../../room/domain/studio-obstacles';
import { applyMaxReach } from '../../../furniture/domain/wardrobe/max-reach';
import { friendlyProblem } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { createPiecePresetCommands } from '../../../furniture/application/commands/piece-preset-commands';
import { createBoardFinishes } from '../../../furniture/application/commands/board-finish-command';
import type { ItemOffer } from '../../../catalogue/domain/offered-item';
import type { ParameterLimits } from '../../../catalogue/domain/parameter-limits-port';
import { askedSize, createCabinetResize, slopeNote, takeBackSize } from './cabinet-resize';
import { createCreatedCabinets, creationAsked, startingHeight } from './created-cabinet';
import { createCabinetPlacement, type CreationSize } from './place-created-cabinet';
import type { createCeilingCommands } from './ceiling-commands';
import { createPieceDesignCommands, createPieceWorkbench, type PieceDesignCommands } from '../../../furniture/application/commands/piece-design-commands';
import { createKeepFronts } from '../../../furniture/application/commands/keep-fronts';
import { IN_THE_WAY } from '../../../furniture/application/commands/sizing-commands';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

interface CabinetCommandOptions {
  checkpoint(): void;
  discardCheckpoint(): void;
  report(message: string): void;
  active(): EditorCabinet;
  initialDesign(preset?: string, empty?: boolean, asked?: PresetAsk): EditorDesign;
  collision: ReturnType<typeof createCabinetGeometry>;
  ceilings: ReturnType<typeof createCeilingCommands>;
  geometry: ReturnType<typeof createWardrobeGeometry>;
  design: PieceDesignCommands;
  blockedMessage(change: string, candidate: EditorCabinet): string;
  growFrontShape(cabinet: EditorCabinet, shape: WardrobeShape, original: WardrobeShape, frame: { w: number; x: number; z: number }): WardrobeShape;
  duplicateKitchenUnit(id?: number): EditorCabinet | null;
  /** What the studio offers: a piece's finish and every design command keep to it (B68). */
  items: ItemOffer;
  /** The fittings the studio offers (`FurnitureOffer.fittingLimit`, B23): the design commands keep to them (B78). */
  fittings: readonly import('../../../design/domain/wardrobe/fittings').FittingKind[] | undefined;
  /** What the studio allows each setting to be: every design command keeps to it (B69). */
  limits: ParameterLimits;
  /** How high a piece hangs when hung, to its underside (cm; the business's, catalog/starting-values.ts hangingHeight): a
   * new piece whose preset hangs it first (wall shelves, a mirror cabinet) is hung there, as Legs & top hangs one. */
  hangingHeight?(design: EditorDesign): number | undefined;
}

/** Cabinet construction and installation adapters for the shared piece commands. */
export function createCabinetPieceCommands(studioCtx: StudioContext, getScene: () => EditorScene, options: CabinetCommandOptions) {
  const { reconcileInstallation } = createInstallationReconciliation({ studioCtx });
  const { placeCreatedCabinet } = createCabinetPlacement({ studioCtx });
  const { namePiece } = createPiecePresetCommands({ studioCtx });
  const { resolveCabinetBoardDecor } = createBoardFinishes({ studioCtx });
  const { active, initialDesign, collision, ceilings, blockedMessage, growFrontShape, duplicateKitchenUnit,
    checkpoint, discardCheckpoint, report, items, limits, fittings } = options;
  const { topAtSize, topProblem, applySize, refitInside } = createCabinetResize({ studioCtx, report, ceilings, growFrontShape });
  const { startDesign, noPlaceMessage, settleBays, fitInside } = createCreatedCabinets({ studioCtx });
  const room = (cabinets = getScene().wardrobes) => roomOf(studioCtx, getScene().studio, cabinets);

  /** An edit of the whole piece, round which its doors stay as they are hung. */
  const keepingFronts = <T>(cabinet: EditorCabinet, edit: () => T): T => createKeepFronts({ studioCtx, getDesign: () => cabinet.state })(edit);

  function commitPose(cabinet: EditorCabinet, pose: Pose) {
    const before = { x: cabinet.x, y: cabinet.y, z: cabinet.z, angle: cabinet.angle };
    const next = { ...pose, y: pose.y ?? cabinet.y };
    if ((['x', 'y', 'z', 'angle'] as const).every(key => Math.abs(next[key] - before[key]) < 1e-5)) return false;
    checkpoint();
    Object.assign(cabinet, next);
    const problem = ceilings.follow(cabinet);
    if (!problem) return true;
    Object.assign(cabinet, before);
    discardCheckpoint();
    report(problem);
    return false;
  }
  /** A wardrobe dropped after a drag or a turn takes the ceiling over it. Returns why it cannot stand there. */
  function settleCabinet(id: number) {
    const cabinet = getScene().wardrobes.find(w => w.id === id);
    const problem = cabinet && collision.cabinetCollides(cabinet)
      ? 'That placement overlaps another cabinet or its corner installation parts.' : cabinet ? ceilings.follow(cabinet) : null;
    if (problem) report(problem);
    else if (!reconcileInstallation(getScene())) report('An installation strip or separator does not fit. Adjust the cabinets manually.');
    return problem;
  }
  /** The piece made another size, its inside following; undone and refused with the reason where it cannot. */
  function resize(key: string, value: number, recordHistory: boolean, cabinet: EditorCabinet, onBlocked?: (bay: number) => void): boolean {
        const state = cabinet.state, selected = cabinet.id === getScene().activeWardrobe;
        const geometry = selected ? options.geometry : createWardrobeGeometry(studioCtx, () => state);
        const design = selected ? options.design : createPieceDesignCommands(createPieceWorkbench(studioCtx, () => cabinet, { report }, { fittings, items, limits }));
        const piece = pieceOf(studioCtx, cabinet), size = askedSize(key, value, piece.limits(), design, geometry);
        if (!size) return false;
        const { requested } = size;
        // A width between two sets of waste bins, and the one it has is the nearer: it is where that width takes it.
        if (state[size.key] === requested) return size.key === 'w' && requested !== size.asked && !!setCabinetWidths(studioCtx, state, geometry.widths());
        // The sinks and hobs on its worktop go with it (projects/worktop-settling.ts): they are not in its way.
        const scene = getScene(), around = carriesWorktop(state) ? scene.wardrobes.filter(one => !isWorktopFixture(one.state)) : scene.wardrobes;
        const inTheWay = createCabinetGeometry(studioCtx, () => around, () => studioObstacles(scene.studio)).cabinetCollides;
        const fitted = piece.resize(room(around), { [size.axis]: requested }).value;
        if (!fitted) {
            report(blockedMessage('That size', { ...cabinet, state: { ...state, [size.key]: requested } }));
            return false;
        }
        const before = { state: structuredClone(state), pose: { x: cabinet.x, y: cabinet.y, z: cabinet.z }, widths: geometry.widths() };
        const top = topAtSize(cabinet, size, { x: fitted.x, y: fitted.y, z: fitted.z }, inTheWay);
        if (!top) return false;
        const problem = topProblem(state, size, top.shape);
        if (problem) {
            report(friendlyProblem(problem));
            return false;
        }
        const takenBack = () => { takeBackSize(cabinet, before); if (recordHistory) discardCheckpoint(); return false; };
        if (recordHistory) checkpoint();
        applySize(cabinet, size, top, before, geometry);
        if (ceilings.follow(cabinet, false) || inTheWay(cabinet)) return takenBack();
        const conflict = refitInside(state, size.key, before, design, geometry);
        if (conflict !== undefined) {
            onBlocked?.(conflict);
            takenBack();
            report(IN_THE_WAY);
            return false;
        }
        // A width change scales slopes, so say what the slope is now.
        const slope = size.key === 'w' && recordHistory ? slopeNote(state) : undefined;
        if (slope) report(slope);
        return true;
  }
  return {
    settleCabinet,
    /** Adds a wardrobe beside the others, or in a room against the first free wall. Given a `wall`, it
     * fills that wall's free stretch instead, as wide as it allows. */
    addCabinet(copy = false, template?: ShapeTemplateId, wall?: string, size: CreationSize = {}, source = active()) {
        // A kitchen unit is copied along its run, without its appliances.
        if (copy && standsInRuns(source.state)) return duplicateKitchenUnit(source.id);
        const scene = getScene(), original = source, bounds = collision.sceneBounds(), id = scene.nextWardrobeId;
        const state = copy ? structuredClone(original.state) : initialDesign(size.preset, size.empty, size);
        const built = structuredClone(state), asked = creationAsked(state, size, copy ? original : undefined);
        if (!copy) startDesign(state, asked, template);
        const cabinet: EditorCabinet = { id, name: 'Wardrobe ' + id, x: 0, y: copy ? (original.y || 0) : startingHeight(state, size, options.hangingHeight), z: original.z, angle: copy ? original.angle : 0, state,
            chosen: copy ? original.chosen : nothingChosen() };
        if (scene.wardrobes.length) cabinet.x = Math.round((bounds.x + bounds.w / 2 + collision.cabinetBounds(cabinet).hw + 15) * 10) / 10;
        const placed = placeCreatedCabinet(scene, cabinet, copy, wall, asked);
        if (!placed) {
            report(noPlaceMessage(copy ? original : undefined, size, wall));
            return null;
        }
        if (!copy) settleBays(placed.state, built, wall);
        fitInside(placed.state, built, copy, createPieceDesignCommands(createPieceWorkbench(studioCtx, () => placed, { report }, { fittings, items, limits })).fitToShape);
        if (!copy && size.preset) namePiece(placed, size.preset);
        checkpoint();
        applyMaxReach(placed.state, scene.maxReach);
        scene.wardrobes.push(placed);
        scene.activeWardrobe = id;
        scene.nextWardrobeId++;
        return placed;
    },
    removeCabinet(id = getScene().activeWardrobe) {
        const scene = getScene(), index = scene.wardrobes.findIndex(piece => piece.id === id);
        if (index < 0) return false;
        checkpoint();
        const removed = scene.wardrobes.splice(index, 1)[0]!;
        if (scene.activeWardrobe === id) {
            scene.activeWardrobe = scene.wardrobes[Math.min(index, scene.wardrobes.length - 1)]?.id ?? 0;
            const next = active();
            next.chosen = bayAlone(next.chosen);
        }
        return removed.name;
    },
    /** Turns a piece about its centre. Given `from` (where the turn started), a piece against a wall slides
     * straight out of the walls it would cut into, the shortest way, and comes back to `from` when turned back.
     * Otherwise, or when other furniture is in the way, it turns as far as it is free to. */
    previewRotation(id: number, angle: number, from?: Pick<EditorCabinet, 'x' | 'z'>) {
        const cabinet = getScene().wardrobes.find(piece => piece.id === id);
        if (!cabinet) return false;
        const { x, z, angle: turn } = pieceOf(studioCtx, cabinet).turnTo(room(), angle, from ?? null);
        Object.assign(cabinet, { x, z, angle: turn });
        return true;
    },
    previewTranslation(id: number, pose: Pick<EditorCabinet, 'x' | 'y' | 'z'>) {
        const cabinet = getScene().wardrobes.find(piece => piece.id === id);
        if (!cabinet) return false;
        const moved = pieceOf(studioCtx, cabinet).move(room(), { ...pose, angle: cabinet.angle }).value;
        if (!moved) return false;
        const { x, y, z, angle } = moved, turns = pieceMobility(cabinet.state) === 'on-worktop';
        // A sink or hob taken to a worktop that faces another way faces that way.
        Object.assign(cabinet, { x, y, z }, turns ? { angle } : {});
        return true;
    },
    restorePose(id: number, pose: Partial<Pick<EditorCabinet, 'x' | 'y' | 'z' | 'angle'>>) {
        const cabinet = getScene().wardrobes.find(w => w.id === id);
        if (cabinet) {
            Object.assign(cabinet, pose);
        }
    },
    setCabinetPose(key: string, value: number, cabinet = active()) {
        if ((key !== 'x' && key !== 'y' && key !== 'z' && key !== 'angle') || !Number.isFinite(value)) return false;
        value = key === 'angle' ? ((value % 360) + 360) % 360 : Math.max(key === 'y' ? 0 : -5000, Math.min(5000, value));
        if (cabinet[key] === value) return false;
        const piece = pieceOf(studioCtx, cabinet), scene = room();
        const next = key === 'angle' ? piece.turnTo(scene, value) : piece.move(scene, { ...piece.body(scene.studio), [key]: value }, { exact: true }).value;
        return !!next && commitPose(cabinet, next);
    },
    commitCabinetMove(cabinet: EditorCabinet, to: Pose) {
        const next = pieceOf(studioCtx, cabinet).move(room(), to).value;
        return !!next && commitPose(cabinet, next);
    },
    commitCabinetTurn(cabinet: EditorCabinet, angle: number, from?: Pick<Pose, 'x' | 'z'>) {
        return commitPose(cabinet, pieceOf(studioCtx, cabinet).turnTo(room(), angle, from ?? null));
    },
    /** Stands pieces at other places on the floor, together and as one undo step (an island's cabinets keep their row): all
     * of them, or none where one would run into something or does not fit under the ceiling there. */
    movePieces(to: readonly (Pick<EditorCabinet, 'x' | 'z' | 'angle'> & { readonly piece: number })[]) {
        const moves = to.flatMap(({ piece, ...pose }) => { const cabinet = getScene().wardrobes.find(w => w.id === piece); return cabinet ? [{ cabinet, pose, before: structuredClone(cabinet) }] : []; });
        if (!moves.length || moves.length < to.length) return false;
        checkpoint();
        for (const { cabinet, pose } of moves) Object.assign(cabinet, pose);
        if (!moves.some(({ cabinet }) => settleCabinet(cabinet.id))) return true;
        for (const { cabinet, before } of moves) Object.assign(cabinet, before);
        discardCheckpoint();
        return false;
    },
    setCabinetFinish(cabinet: EditorCabinet, group: string, id: string, recordHistory = true) {
        const result = resolveCabinetBoardDecor(cabinet.state, group, id, items, limits);
        if (result.ok === false) {
            if (result.message) report(result.message);
            return false;
        }
        if (JSON.stringify(result.state) === JSON.stringify(cabinet.state)) return false;
        if (recordHistory) checkpoint();
        Object.assign(cabinet.state, result.state);
        return true;
    },
    setCabinetSize(key: string, value: number, recordHistory = true, cabinet = active(), onBlocked?: (bay: number) => void): boolean {
        return keepingFronts(cabinet, () => resize(key, value, recordHistory, cabinet, onBlocked));
    },
  };
}
