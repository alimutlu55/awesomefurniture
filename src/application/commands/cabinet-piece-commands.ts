import { hangsOnWall } from '../../domain/furniture/piece-stand';
import { createInstallationReconciliation } from '../projects/installation-reconciliation';
import type { EditorCabinet, EditorScene, EditorState } from '../projects/editor-scene';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry';
import { standsInRuns } from '../../domain/furniture/furniture';
import type { PresetAsk } from '../../domain/furniture/new-storage-piece';
import { piecePreset } from '../../domain/furniture/piece-presets';
import { kneeSpaceWeights, resizedBayWeights } from '../../domain/furniture/preset-builder';
import type { Pose } from '../../domain/pieces/piece-model';
import { carriesWorktop, isWorktopFixture } from '../../domain/kitchen/kitchen-units';
import { setCabinetWidths } from '../../domain/kitchen/kitchen-fit';
import { pieceMobility } from '../../domain/pieces/piece-kinds';
import { pieceOf, roomOf } from '../../domain/pieces/pieces';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import { sectionsUnder } from '../../domain/studio/studio-fit';
import { plinthOf, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { keepDoorsEqual } from '../../domain/wardrobe/equal-doors';
import { applyMaxReach } from '../../domain/wardrobe/max-reach';
import { settledUser, userPerson } from '../../domain/ergonomics/piece-users';
import { homePerson } from '../engine/scene-input';
import { createFromTemplate } from '../../domain/wardrobe/shape/shape-templates';
import { friendlyProblem, isRegularShape, resolveShape, regularShape, shapePanels, maxHeight, resizeShape, shapeProblems, type ShapeTemplateId, type WardrobeShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { savedShape, toppedShape } from '../../domain/wardrobe/shape/own-top';
import { createPiecePresetCommands } from './piece-preset-commands';
import { createBoardFinishes } from './board-finish-command';
import type { ItemOffer } from '../../domain/catalog/offered-item';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import { createCabinetPlacement, type CreationSize } from './place-created-cabinet';
import type { createCeilingCommands } from './ceiling-commands';
import { createDesignCommands } from './design-commands';
import { createDrawerRefits } from './drawer-refits';
import { createKeepFronts } from './keep-fronts';
import { IN_THE_WAY } from './sizing-commands';
import type { StudioContext } from '../../domain/catalog/studio-context';

interface CabinetCommandOptions {
  checkpoint(): void;
  discardCheckpoint(): void;
  report(message: string): void;
  active(): EditorCabinet;
  initialDesign(preset?: string, empty?: boolean, asked?: PresetAsk): EditorState;
  collision: ReturnType<typeof createCabinetGeometry>;
  ceilings: ReturnType<typeof createCeilingCommands>;
  geometry: ReturnType<typeof createWardrobeGeometry>;
  design: ReturnType<typeof createDesignCommands>;
  blockedMessage(change: string, candidate: EditorCabinet): string;
  growFrontShape(cabinet: EditorCabinet, shape: WardrobeShape, original: WardrobeShape, frame: { w: number; x: number; z: number }): WardrobeShape;
  duplicateKitchenUnit(id?: number): EditorCabinet | null;
  /** What the studio offers: a piece's finish and every design command keep to it (B68). */
  items: ItemOffer;
  /** The fittings the studio offers (`FurnitureOffer.fittingLimit`, B23): the design commands keep to them (B78). */
  fittings: readonly import('../../domain/wardrobe/fittings').FittingKind[] | undefined;
  /** What the studio allows each setting to be: every design command keeps to it (B69). */
  limits: ParameterLimits;
  /** How high a piece hangs when hung, to its underside (cm; the business's, catalog/starting-values.ts hangingHeight): a
   * new piece whose preset hangs it first (wall shelves, a mirror cabinet) is hung there, as Size hangs one. */
  hangingHeight?(design: EditorState): number | undefined;
}

/** Cabinet construction and installation adapters for the shared piece commands. */
export function createCabinetPieceCommands(studioCtx: StudioContext, getScene: () => EditorScene, options: CabinetCommandOptions) {
  const { reconcileInstallation } = createInstallationReconciliation({ studioCtx });
  const { placeCreatedCabinet } = createCabinetPlacement({ studioCtx });
  const { namePiece } = createPiecePresetCommands({ studioCtx });
  const { resolveCabinetBoardDecor } = createBoardFinishes({ studioCtx });
  const { active, initialDesign, collision, ceilings, blockedMessage, growFrontShape, duplicateKitchenUnit,
    checkpoint, discardCheckpoint, report, items, limits, fittings } = options;
  const { refitDrawers } = createDrawerRefits({ studioCtx });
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
        const design = selected ? options.design : createDesignCommands(studioCtx, () => state, { report }, { fittings, items, limits });
        const piece = pieceOf(studioCtx, cabinet), axis = key === 'w' ? 'width' : key === 'd' ? 'depth' : key === 'h' ? 'height' : null;
        const range = axis && piece.limits()[axis];
        if (!axis || !range || !Number.isFinite(value)) {
            return false;
        }
        const asked = Math.max(range[0]!, Math.min(range[1]!, Math.round(value * 10) / 10));
        let requested = asked;
        if (key === 'w') {
            requested = design.limitWidth(requested, Math.max(range[0]!, geometry.minTotal()), range[1]!); // an appliance housing: no wider than its appliance; a set of bins: the widths it is made for
        }
        // A width between two sets of waste bins, and the one it has is the nearer: it is where that width takes it.
        if (state[key as 'w' | 'h' | 'd'] === requested) return key === 'w' && requested !== asked && !!setCabinetWidths(studioCtx, state, geometry.widths());
        // The sinks and hobs on its worktop go with it (projects/worktop-settling.ts): they are not in its way.
        const scene = getScene(), around = carriesWorktop(state) ? scene.wardrobes.filter(one => !isWorktopFixture(one.state)) : scene.wardrobes;
        const inTheWay = createCabinetGeometry(studioCtx, () => around, () => studioObstacles(scene.studio)).cabinetCollides;
        const fitted = piece.resize(room(around), { [axis]: requested }).value;
        if (!fitted) {
            report(blockedMessage('That size', { ...cabinet, state: { ...state, [key]: requested } }));
            return false;
        }
        const pose = { x: fitted.x, y: fitted.y, z: fitted.z };
        const previous = structuredClone(state), previousPose = { x: cabinet.x, y: cabinet.y, z: cabinet.z }, widthsBefore = geometry.widths();
        let next = state.shape && key !== 'd' ? resizeShape(state.shape, state.w, key === 'w' ? requested : state.w, state.h, key === 'h' ? requested : state.h) : state.shape;
        if (key === 'h') {
            const top = next ?? regularShape(state.w, requested);
            let blocked = ceilings.shapeBlocked({ ...cabinet, ...pose }, top);
            if (blocked && requested > state.h) {
                const original = resolveShape(studioCtx, state), front = growFrontShape(cabinet,
                    { ...top, template: 'custom', back: original.back ?? original.top.map(p => p.y) }, original, { w: state.w, x: pose.x, z: pose.z });
                if (!ceilings.shapeBlocked({ ...cabinet, ...pose }, front)) { next = savedShape(front); blocked = null; }
                else if (pose.y >= requested - state.h) {
                    const lowered = { ...pose, y: pose.y - (requested - state.h) };
                    if (!inTheWay({ ...cabinet, ...lowered, state: { ...state, h: requested } })
                        && !ceilings.shapeBlocked({ ...cabinet, ...lowered }, top)) { Object.assign(pose, lowered); blocked = null; }
                }
            }
            if (blocked) return false;
        }
        if (next && key !== 'd') {
            const problem = shapeProblems(toppedShape({ ...state, shape: next }, next), key === 'w' ? requested : state.w, wardrobePanelThickness(studioCtx, state), plinthOf(state))[0];
            if (problem) {
                report(friendlyProblem(problem));
                return false;
            }
        }
        if (recordHistory) checkpoint();
        Object.assign(cabinet, pose);
        state.shape = next;
        state[key as 'w' | 'h' | 'd'] = requested;
        // The skeleton's tallest point is the cabinet height.
        if (state.shape) state.h = maxHeight(state.shape);
        state.n = Math.min(state.n, geometry.maxN());
        state.sel = Math.min(state.sel, state.n - 1);
        if (key === 'w') {
            const minimum = geometry.minTotal();
            if (state.w < minimum) {
                state.w = minimum;
                report('Narrowest width that keeps all your modules: ' + minimum + ' cm');
            }
        }
        if (state.shape && key === 'w') {
            // Clamping to the narrowest width must keep the skeleton in step.
            state.shape = resizeShape(state.shape, state.shape.top[state.shape.top.length - 1]!.x, state.w, state.h, state.h);
        }
        if (key === 'w') state.wt = resizedBayWeights(studioCtx, previous, state);
        // Preview and commit use the same fitted top at the new footprint and pose.
        if (state.shape?.template === 'room' && key === 'h') state.shape.template = 'custom';
        const ceilingProblem = ceilings.follow(cabinet, false);
        if (ceilingProblem) {
            Object.assign(state, previous); Object.assign(cabinet, previousPose);
            state.shape = previous.shape;
            if (recordHistory) discardCheckpoint();
            return false;
        }
        if (inTheWay(cabinet)) {
            Object.assign(state, previous); Object.assign(cabinet, previousPose); state.shape = previous.shape;
            if (recordHistory) discardCheckpoint();
            return false;
        }
        // Doors that were equal stay so: the bays and the boards behind are set out for them, then refitted as at any width.
        const equal = key === 'w' ? keepDoorsEqual(studioCtx, previous, state) : null;
        if (equal) Object.assign(state, equal);
        let tight: readonly number[] = [];
        const refit = () => { tight = design.refitAfterSize(key === 'h' ? state.h - previous.h : 0, equal ? undefined : widthsBefore); };
        if (key === 'h' && isRegularShape(state.shape)) refitDrawers(previous, state, refit); else refit();
        const conflict = tight[0] ?? state.dividers.find((d, j) => !geometry.dividerValid(d, j))?.i;
        if (conflict !== undefined) {
            onBlocked?.(conflict);
            Object.assign(state, previous);
            state.shape = previous.shape;
            Object.assign(cabinet, previousPose);
            if (recordHistory) discardCheckpoint();
            report(IN_THE_WAY);
            return false;
        }
        // A width change scales slopes, so say what the slope is now.
        if (state.shape && key === 'w' && recordHistory && state.shape.template !== 'room') {
            const longest = shapePanels(state.shape).filter(p => p.kind === 'top').sort((a, b) => b.length - a.length)[0];
            if (longest) report('Width ' + state.w + ' cm · top panel now ' + Math.round(longest.angle) + '°');
        }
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
        // As high as suits the person who uses it, unless a height is asked for.
        const usedBy = !copy && size.usedBy ? settledUser(size.usedBy) : undefined, home = homePerson(scene);
        const person = size.h !== undefined ? undefined : usedBy ? userPerson(usedBy) : home;
        const state = copy ? structuredClone(original.state) : initialDesign(size.preset, size.empty, { ...size, person });
        if (usedBy) state.usedBy = usedBy;
        const built = structuredClone(state);
        // A storage piece's stamped size is exact, as an asked size is: never shrunk to the room. An axis asked for wins
        // (a sketch of a storage template is drawn at its own size, B75); the stamped size fills the rest.
        const asked: CreationSize = !copy && state.piecePreset
            ? { ...size, w: size.w ?? state.w, h: size.h ?? state.h, d: size.d ?? state.d }
            : copy ? { ...size, beside: { x: original.x, y: original.y || 0, z: original.z, angle: original.angle } } : size;
        // A size asked for (a design spec): set before the shape and the place are worked out.
        if (!copy) for (const k of ['w', 'h', 'd'] as const) if (asked[k] !== undefined) state[k] = asked[k]!;
        if (!copy && template && template !== 'regular') {
            const start = createFromTemplate(template, { studioCtx, w: state.w, h: state.h, maxN: 6, thickness: wardrobePanelThickness(studioCtx, state), plinth: plinthOf(state) });
            Object.assign(state, { shape: start.shape, n: start.n, wt: start.wt, h: maxHeight(start.shape) });
            delete state.openFloors;
        }
        let cabinet: EditorCabinet = { id, name: 'Wardrobe ' + id, x: 0, y: copy ? (original.y || 0) : hangsOnWall(state) ? size.bottom ?? options.hangingHeight?.(state) ?? 0 : 0, z: original.z, angle: copy ? original.angle : 0, state };
        if (scene.wardrobes.length) cabinet.x = Math.round((bounds.x + bounds.w / 2 + collision.cabinetBounds(cabinet).hw + 15) * 10) / 10;
        const placed = placeCreatedCabinet(scene, cabinet, copy, wall, asked);
        if (!placed) {
            const label = copy ? original.name : piecePreset(studioCtx, size.preset)?.name ?? 'Wardrobe';
            report(wall || (size.placementWall && !size.fallbackToRoom) ? label + ' does not fit on the selected wall.'
                : label + ' does not fit in the available room space.');
            return null;
        }
        cabinet = placed;
        if (!copy && cabinet.state.w !== built.w) cabinet.state.wt = kneeSpaceWeights(studioCtx, cabinet.state);
        if (wall && !copy && cabinet.state.shape) {
            const geometry = createWardrobeGeometry(studioCtx, () => cabinet.state);
            Object.assign(cabinet.state, sectionsUnder(cabinet.state.shape, cabinet.state.w, geometry.maxN(), wardrobePanelThickness(studioCtx, cabinet.state)));
            delete cabinet.state.openFloors;
            delete cabinet.state.cableHoles;
            cabinet.state.sel = Math.min(cabinet.state.sel, cabinet.state.n - 1);
        }
        const fit = createDesignCommands(studioCtx, () => cabinet.state, { report }, { fittings, items, limits }).fitToShape;
        // A storage piece asked for at another height than its preset's: its drawers share the difference as their fronts do.
        if (!copy && cabinet.state.h !== built.h && isRegularShape(cabinet.state.shape)) refitDrawers(built, cabinet.state, fit, true); else fit();
        if (!copy && size.preset) namePiece(cabinet, size.preset);
        checkpoint();
        applyMaxReach(cabinet.state, scene.maxReach);
        scene.wardrobes.push(cabinet);
        scene.activeWardrobe = id;
        scene.nextWardrobeId++;
        return cabinet;
    },
    removeCabinet(id = getScene().activeWardrobe) {
        const scene = getScene(), index = scene.wardrobes.findIndex(piece => piece.id === id);
        if (index < 0) return false;
        checkpoint();
        const removed = scene.wardrobes.splice(index, 1)[0]!;
        if (scene.activeWardrobe === id) {
            scene.activeWardrobe = scene.wardrobes[Math.min(index, scene.wardrobes.length - 1)]?.id ?? 0;
            const state = active().state;
            state.item = -1;
            state.divider = -1;
            state.space = null;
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
