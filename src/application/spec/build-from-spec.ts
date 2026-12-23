import { MAX_CABINET_DEPTH, MAX_WARDROBE_WIDTH, MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from '../../domain/wardrobe/cabinet-limits';
import { MAX_OUTER_HEIGHT } from '../../domain/wardrobe/shape/wardrobe-shape';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { createSceneCommands } from '../commands/scene-commands';
import { createEditorMapper } from '../projects/editor-mapper';
import { createSceneDescriber, type SceneReport } from './describe-scene';
import { createProject, type ProjectDocument } from '../../domain/project/project';
import type { DesignSpec, SpecProblem } from '../../domain/spec/design-spec';
import { wallFace } from '../../domain/studio/studio';
import { addCeiling, flipCeiling, setCeilingDepth } from '../../domain/studio/studio-ceiling';
import { studioProblems } from '../../domain/studio/studio-validation';
import { laidOutEqual } from '../../domain/wardrobe/equal-doors';
import type { PieceCorners } from '../../domain/wardrobe/shape/piece-corners';
import type { CatalogForKnownItems } from '../../domain/catalog/known-items';
import { type StudioContext, studioContext, type CatalogForStudio } from '../../domain/catalog/studio-context';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import { createCornerChanges } from '../commands/corner-commands';
import { narrowSizes } from '../../domain/furniture/size-limit-values';
import { createEditorState } from '../projects/editor-state';
import { furnitureOffer, type FurnitureOffer } from '../../domain/furniture/furniture-offer';
import { furnitureModule } from '../../domain/furniture/furniture';
import { createSpecSteps, hangOverPlan, hangWhereTooTall, runSpecSteps } from './spec-steps';
import { buildRoom, withOpenings } from './build-spec-plan';
import { type RoomBuild, buildPaint, buildRoomPieces, buildSkirting } from './build-spec-room';
import { wallId } from './spec-room-piece-checks';
import { buildRoomSteps } from './room-steps';
import { createSpecKitchen } from './build-spec-kitchen';
import { setEntries } from './build-spec-sets';
import { buildEdits } from './build-spec-edit';
import { createSpecCornerDoors } from './build-spec-corner-doors';
import { createSpecFit } from './build-spec-fit';
import { createSpecMethods } from './spec-methods';
import { createSpecStrips } from './spec-strips';
import { type AskedPiece, type NewWardrobe, type PieceEntry, addAskedPiece, askedPiece, askedPieceProblems, fillsStretch, putWhereAsked } from './spec-piece-checks';
import { dressFronts, frontsNotOffered, readFronts } from './spec-piece-fronts';
import { plannedByApp, setOut } from './spec-piece-layout';

/** What a business offers that a spec is held to (B23), and the items it knows (B67): its own hinges, styles and decors
 * pass the fronts checks, and their texts name what it offers. Made by `specOffer`, from one catalog. */
export type SpecOffer = Pick<FurnitureOffer, 'offersKind' | 'offersShape' | 'offersFitting' | 'fittingLimit' | 'offersPreset' | 'storagePresets' | 'kitchenPresets' | 'offersKitchenPreset' | 'furnitureSets' | 'roomTemplates'> & {
  /** The studio context: the build's scene commands and new pieces are made under it (B78). */
  readonly studioCtx: StudioContext;
  /** What the business allows each setting to be (B69): a spec's reveal keeps to it, as the editor's commands do. */
  readonly limits: ParameterLimits;
};

const specOffers = new WeakMap<object, SpecOffer>();

/** What a spec is held to under `catalog`: its offer (B23) and the items it knows, from the same catalog. */
export function specOffer(catalog: CatalogForStudio & CatalogForKnownItems): SpecOffer {
  const existing = specOffers.get(catalog);
  if (existing) return existing;
  const offer = createSpecOffer(studioContext(catalog));
  specOffers.set(catalog, offer);
  return offer;
}

/** The same, from a catalog's port: the page's, which carries the source its workers resolve their own catalog from. */
export function createSpecOffer(studioCtx: StudioContext): SpecOffer {
  const existing = specOffers.get(studioCtx);
  if (existing) return existing;
  const offer: SpecOffer = Object.freeze({ ...furnitureOffer(studioCtx), studioCtx, limits: studioCtx.limits });
  specOffers.set(studioCtx, offer);
  return offer;
}

/** What building a spec did that it did not ask for (a cabinet brought with a sink), by the
 * piece's number: in the report among the piece's warnings, and told in the answer to a change. */
export interface AlsoDone { readonly piece: number; readonly said: string }
export type SpecBuild = { ok: true; project: ProjectDocument; report: SceneReport; also: readonly AlsoDone[] } | { ok: false; problems: SpecProblem[] };

/** Sizes a wardrobe can be, as the editor's own size controls allow. */
export const WARDROBE_SPEC_DIMENSIONS = {
  width: [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH],
  height: [40, MAX_OUTER_HEIGHT],
  depth: [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH],
} as const;

interface SpecOptions {
  readonly sketch?: boolean; readonly offer: SpecOffer;
  /** The design to add to and change (the one a person has open), left as it is: the build works on a copy. */
  readonly onto?: EditorScene | undefined;
  /** A design given to someone before (a link), being opened: it opens with a piece that does not work, as a saved one
   * does, and the editor says so (editor/fit-notices.ts). */
  readonly opening?: boolean | undefined;
}

/**
 * Builds a design from a spec (domain/spec/design-spec.ts) with the editor's own commands, in order: the
 * room, its openings, the ceilings that come down, then each wardrobe (against its wall, fitted under any
 * ceiling, planned by Auto design for what it should hold). The spec must already be checked by its codec.
 * Nothing half-built comes back: either the project document (saved like any other) and its report, or
 * every problem found, each with where it is in the spec and what to do. Pure: no storage, no screen.
 */
export function buildFromSpec(spec: DesignSpec, id: string, options: SpecOptions): SpecBuild {
  const { offer } = options, strips = createSpecStrips({ studioCtx: offer.studioCtx });
  const problems: SpecProblem[] = [];
  const scene: EditorScene = options.onto ? structuredClone(options.onto) : { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  let said: string[] = [];
  const commands = createSceneCommands(() => scene, { report: m => said.push(m), studioCtx: offer.studioCtx });
  const numbers = new Map(options.onto?.wardrobes.map((c, i) => [c.id, i + 1]));
  const build: RoomBuild = { studioCtx: offer.studioCtx, scene, commands, problems, numberOf: id => numbers.get(id), heard: () => said.at(-1), listen: () => { said = []; }, notes: [], opening: !!options.opening, askedAt: new Map() };

  // The room, its openings and ceilings: each checked as it is added, so a problem says where it came from.
  if (spec.room) {
    // A design that has its room keeps it: the spec gives only what changes in it (steps, paint, fixtures, furnishings).
    const given = spec.room.template !== undefined || spec.room.width !== undefined || spec.room.depth !== undefined;
    if (scene.studio && given) problems.push({ path: 'room', message: 'This design has its room already: give only what changes in it ("openings" to add, "steps", "skirting", "paint", "fixtures", "furnishings").' });
    const room = scene.studio ? withOpenings(offer, scene.studio, spec.room.openings, problems) : buildRoom(offer, spec, problems);
    if (room) scene.studio = room;
    if (!problems.length) buildSkirting(build, spec.room.skirting);
    if (scene.studio && !problems.length) buildRoomSteps(build, spec.room.steps);
  }
  spec.ceilings?.forEach((c, k) => {
    const path = `ceilings[${k}]`, room = scene.studio;
    if (!room) return problems.push({ path, message: 'A ceiling needs a room: add one under "room".' });
    const wall = room.walls.find(w => w.id === wallId(c.wall));
    if (!wall) return problems.push({ path: path + '.wall', message: `The room has no wall ${c.wall}; its walls are ${room.walls.map(x => x.id.slice(1)).join(', ')}.` });
    let next = addCeiling(room, wall.id, c.shape);
    if (!next) return problems.push({ path: path + '.shape', message: `Wall ${c.wall} is too short for that ceiling.` });
    const added = next.ceilings!.at(-1)!, face = wallFace(next, wall)!;
    if (c.points) {
      const start = added.run === 'along' ? face.start : 0;
      const profile = c.points.map(([t, y]) => ({ t: Math.round((start + t) * 10) / 10, y }));
      // Points describe the underside; a drawn outline (a pillar's) gives way to them.
      const { outline: _outline, boundaryControls: _controls, ...plain } = added;
      next = { ...next, ceilings: next.ceilings!.map(x => x === added ? { ...plain, profile, depth: x.run === 'across' ? profile.at(-1)!.t : x.depth } : x) };
    }
    if (c.depth !== undefined) next = setCeilingDepth(next, added.id, c.depth) ?? next;
    if (c.flip) {
      const turned = flipCeiling(next, added.id);
      if (!turned) return problems.push({ path: path + '.flip', message: 'Only a ceiling that runs along its wall (stairs, a box) is turned round: this one comes down across the room.' });
      next = turned;
    }
    const wrong = studioProblems(offer.studioCtx, next);
    if (wrong.length) return problems.push({ path, message: wrong[0]! });
    scene.studio = next;
  });
  if (!problems.length) buildPaint(build, spec.room?.paint);
  const edits = problems.length ? null : buildEdits(build, spec.edit, offer, options.onto ?? null);
  if (!problems.length) buildRoomPieces(build, 'fixture', spec.room?.fixtures);
  if (problems.length) return { ok: false, problems };
  // The furniture sets, laid out and turned into pieces with places, built below with the spec's own (build-spec-sets.ts).
  const fromSets = setEntries(scene, spec, offer);
  if ('problems' in fromSets) return { ok: false, problems: fromSets.problems };

  // The wardrobes, one by one, each against its wall or beside the others, inside the sizes a new one may take: the
  // platform's, narrowed by the size limits it is stamped with (B15).
  const { width, height, depth } = WARDROBE_SPEC_DIMENSIONS;
  const narrowed = narrowSizes(offer.studioCtx, createEditorState(offer.studioCtx), { w: width, h: height, d: depth });
  const wardrobeModule = furnitureModule(createEditorState(offer.studioCtx));
  const wardrobe: NewWardrobe = { module: wardrobeModule, dimensions: { width: narrowed.w, height: narrowed.h, depth: narrowed.d } };
  /** Builds one piece of the spec, up to the first step that is refused: the next piece is built all the same. */
  const makePiece = (entry: { readonly w: PieceEntry; readonly path: string }) => {
    const asked = askedPiece(offer, wardrobe, entry), { w, path } = entry;
    if ('refused' in asked) return problems.push(asked.refused);
    problems.push(...askedPieceProblems(asked, scene.studio));
    if (problems.some(p => p.path.startsWith(path))) return;
    const added = addAskedPiece(build, offer, asked, () => said);
    if ('refused' in added) return problems.push(added.refused);
    const { cabinet } = added;
    if (fillsStretch(asked)) strips.fitEmptyStretch({ scene, cabinet }, w);
    const misplaced = putWhereAsked(build, cabinet, asked);
    if (misplaced.length) return problems.push(...misplaced);
    const unplanned = setOut(offer, cabinet, asked, options.sketch);
    if (unplanned.length) return problems.push(...unplanned);
    const fronts = readFronts(offer, cabinet, w.fronts), unoffered = frontsNotOffered(offer, cabinet, asked, fronts);
    if (unoffered.length) return problems.push(...unoffered);
    const undressed = dressFronts(offer, cabinet, asked, fronts);
    if (undressed.length) return problems.push(...undressed);
    problems.push(...finishPiece(build, offer, strips, cabinet, asked));
  };
  spec.wardrobes?.forEach((w, k) => makePiece({ w, path: `wardrobes[${k}]` }));
  spec.storage?.forEach((w, k) => makePiece({ w, path: `storage[${k}]` }));
  [...fromSets.wardrobes, ...fromSets.storage].forEach(makePiece);
  if (!problems.length) createSpecKitchen({ studioCtx: offer.studioCtx }).buildKitchen(build, spec.kitchen, offer);
  if (!problems.length) createSpecKitchen({ studioCtx: offer.studioCtx }).buildKitchen(build, fromSets.kitchen.map(entry => entry.u), offer, fromSets.kitchen);
  if (!problems.length) edits?.onWorktops();
  if (!problems.length) buildRoomPieces(build, 'furnishing', spec.room?.furnishings);
  if (!problems.length) createSpecFit({ studioCtx: offer.studioCtx }).buildFits(build, spec.fit, [...numbers.keys()]);
  if (problems.length) return { ok: false, problems };
  const gone = strips.followSpecWalls(scene);
  const corners = createSpecCornerDoors({ studioCtx: offer.studioCtx }), before = options.onto ?? null;
  corners.hangAwayFromCorners(before, scene);
  // Nothing an agent builds may be a piece that cannot stand shut, open or shut again: the editor keeps no such edit either.
  const misfit = options.opening ? null : corners.misfitProblem(before, scene, build.askedAt);
  if (misfit) return { ok: false, problems: [misfit] };
  const notes = [...build.notes, ...gone];
  const project = createEditorMapper({ studioCtx: offer.studioCtx }).sceneToProject(createProject(id, spec.name?.trim() || 'Design'), scene);
  // Worked out when it is read, once: an agent's change is answered with what it changed (change-reading.ts), not with this.
  let report: SceneReport | undefined;
  const also = notes.filter(one => one.said).map(one => ({ piece: scene.wardrobes.findIndex(c => c.id === one.piece.id) + 1, said: one.said }));
  return { ok: true, project, also, get report() { return report ??= createSceneDescriber({ studioCtx: offer.studioCtx }).describeScene(scene, notes); } };
}

/** What puts a piece's filler strips on (spec-strips.ts). */
type SpecStrips = ReturnType<typeof createSpecStrips>;

/** What is done to a piece once it is laid out and dressed: its doors made equal, its corners, how it is built, its filler
 * strips, its steps and its opening stops. Corners it cannot have end it; of the rest, all that is wrong is said. */
function finishPiece(build: RoomBuild, offer: SpecOffer, strips: SpecStrips, cabinet: EditorCabinet, asked: AskedPiece): readonly SpecProblem[] {
  const { w, path } = asked, { studioCtx } = offer, { scene, commands, heard, listen } = build;
  // Planned by the app, not set out by hand: its doors are as wide as each other, as a workshop would make them.
  if (plannedByApp(asked)) {
    hangOverPlan(cabinet.state, offer);
    Object.assign(cabinet.state, laidOutEqual(studioCtx, cabinet.state));
  }
  // Rounded corners, last: what they leave a door's hinges is read on the piece as built (corner-commands.ts).
  const unrounded = w.corners ? roundCorners(offer, cabinet, w.corners, path + '.corners') : [];
  if (unrounded.length) return unrounded;
  // How it is built, as Make's switches set it; then what is done to it, one action each, by the editor's own commands (spec-steps.ts).
  const problems = createSpecMethods({ studioCtx }).runSpecMethods(cabinet.state, w.methods, path);
  problems.push(...closeToWalls(build, strips, cabinet, asked));
  if (w.steps?.length) problems.push(...runSpecSteps(cabinet.state, w.steps, offer, path + '.steps', { scene, cabinet, commands, heard, listen }));
  if (w.doors === 'hinged' || w.doors === 'glass') hangWhereTooTall(cabinet.state, offer);
  if (w.openingStops?.length) problems.push(...createSpecSteps({ studioCtx }).fitOpeningStops(cabinet.state, w.openingStops, path));
  return problems;
}

/** Rounds a piece's corners, or says why the business cannot make them. */
function roundCorners(offer: Pick<SpecOffer, 'studioCtx'>, cabinet: EditorCabinet, corners: PieceCorners, path: string): readonly SpecProblem[] {
  const rounded = createCornerChanges({ studioCtx: offer.studioCtx }).cornerChange(cabinet.state, corners);
  if ('refusal' in rounded) return [{ path, message: rounded.refusal }];
  const { corners: made, construction } = rounded.design;
  if (made) cabinet.state.corners = made;
  if (construction) cabinet.state.construction = construction;
  return [];
}

/** Puts a piece's filler strips on. One that fills its stretch of wall is first fitted between them, now that it is whole:
 * with the strips the spec gives a width, before those it leaves to the gap. */
function closeToWalls(build: RoomBuild, strips: SpecStrips, cabinet: EditorCabinet, asked: AskedPiece): SpecProblem[] {
  const { w, path } = asked, piece = { scene: build.scene, cabinet }, problems: SpecProblem[] = [];
  if (fillsStretch(asked)) {
    const { left, right } = w.strips ?? {}, wide = (side: number | true | undefined) => side === true ? undefined : side;
    problems.push(...strips.runSpecStrips(piece, { left: wide(left), right: wide(right) }, path));
    const unfit = strips.fitStretch(piece, w);
    if (unfit) build.notes.push({ piece: cabinet, said: unfit });
  }
  problems.push(...strips.runSpecStrips(piece, w.strips, path));
  return problems;
}
