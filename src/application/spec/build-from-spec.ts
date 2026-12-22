import { MAX_CABINET_DEPTH, MAX_WARDROBE_WIDTH, MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from '../../domain/wardrobe/cabinet-limits';
import { MAX_OUTER_HEIGHT } from '../../domain/wardrobe/shape/wardrobe-shape';
import type { EditorScene } from '../projects/editor-scene';
import { createSceneCommands } from '../commands/scene-commands';
import { createDesignCommands } from '../commands/design-commands';
import { createEditorMapper } from '../projects/editor-mapper';
import { cableHoleLost, createCableSettling } from '../projects/cable-settling';
import { createInsertSettling, insertLost } from '../projects/insert-settling';
import { createSceneDescriber, type SceneReport } from './describe-scene';
import { createProject, type ProjectDocument } from '../../domain/project/project';
import type { DesignSpec, SpecProblem, SpecStorage, SpecWardrobe } from '../../domain/spec/design-spec';
import { wallFace } from '../../domain/studio/studio';
import { addCeiling, flipCeiling, setCeilingDepth } from '../../domain/studio/studio-ceiling';
import { studioProblems } from '../../domain/studio/studio-validation';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import { generateDesignedLayouts } from '../../domain/planner/wardrobe-composer';
import { laidOutEqual } from '../../domain/wardrobe/equal-doors';
import { POSSESSION_KEYS } from '../../domain/wardrobe/possessions';
import { DEFAULT_FRONT, frontsProblems, madeIn, offeredIds, savedFronts, type DesignFronts, type SlidingFronts } from '../../domain/wardrobe/front-styles';
import { SLIDING_START_CARRIAGE, slidingStart, slidingSystem } from '../../domain/wardrobe/sliding-doors';
import { offeredItem } from '../../domain/catalog/offered-item';
import type { CollectionKey } from '../../domain/catalog/collections-section';
import type { CatalogForKnownItems } from '../../domain/catalog/known-items';
import { type StudioContext, studioContext, type CatalogForStudio } from '../../domain/catalog/studio-context';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import { resolveHandle, type HandleFinish } from '../../domain/wardrobe/handles';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { isRegularShape, type ShapeTemplateId } from '../../domain/wardrobe/shape/wardrobe-shape';
import { SKETCH_VERSION, sketchCables, type Sketch } from '../../domain/sketch/sketch';
import { offersGrommets } from '../../domain/wardrobe/cable-hole-rules';
import { sketchToDesign } from '../../domain/sketch/sketch-design';
import { underCarcassTop } from '../../domain/wardrobe/top-change';
import { createCornerChanges } from '../commands/corner-commands';
import { sketchProblems } from '../../domain/sketch/sketch-rules';
import { narrowSizes } from '../../domain/furniture/size-limit-values';
import { createEditorState } from '../projects/editor-state';
import { furnitureOffer, type FurnitureOffer } from '../../domain/furniture/furniture-offer';
import { furnitureModule } from '../../domain/furniture/furniture';
import { fitting, hasTrait } from '../../domain/wardrobe/fittings';
import { SHAPE_TEMPLATES } from '../../domain/wardrobe/shape/shape-templates';
import { createSpecSteps, hangOverPlan, hangWhereTooTall, runSpecSteps } from './spec-steps';
import { buildRoom, withOpenings } from './build-spec-plan';
import { type RoomBuild, buildPaint, buildRoomPieces, buildSkirting, inBuild } from './build-spec-room';
import { buildRoomSteps } from './room-steps';
import { createSpecKitchen } from './build-spec-kitchen';
import { createPiecePlacing, placePose, standAt } from './place-piece';
import { createPlaceRefusal } from './place-refusal';
import { buildPerson } from './build-spec-person';
import { atUsualHeights, setEntries } from './build-spec-sets';
import { buildEdits } from './build-spec-edit';
import { createSpecCornerDoors } from './build-spec-corner-doors';
import { createSpecFit } from './build-spec-fit';
import { createSpecMethods } from './spec-methods';
import { createSpecStrips } from './spec-strips';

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

/** What building a spec did that it did not ask for (a cabinet brought with a sink, a cable hole with no place left), by the
 * piece's number: in the report among the piece's warnings, and told in the answer to a change. */
export interface AlsoDone { readonly piece: number; readonly said: string }
export type SpecBuild = { ok: true; project: ProjectDocument; report: SceneReport; also: readonly AlsoDone[] } | { ok: false; problems: SpecProblem[] };

/** Sizes a wardrobe can be, as the editor's own size controls allow. */
export const WARDROBE_SPEC_DIMENSIONS = {
  width: [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH],
  height: [40, MAX_OUTER_HEIGHT],
  depth: [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH],
} as const;

/**
 * Builds a design from a spec (domain/spec/design-spec.ts) with the editor's own commands, in order: the
 * room, its openings, the ceilings that come down, then each wardrobe (against its wall, fitted under any
 * ceiling, planned by Auto design for what it should hold). The spec must already be checked by its codec.
 * Nothing half-built comes back: either the project document (saved like any other) and its report, or
 * every problem found, each with where it is in the spec and what to do. Pure: no storage, no screen.
 */
export function buildFromSpec(spec: DesignSpec, id: string, options: SpecOptions): SpecBuild {
  const built = buildOnce(spec, id, options, false), person = spec.personHeight === undefined ? options.onto?.personHeight : spec.personHeight;
  if (built.ok || !spec.sets?.length || !person) return built;
  // A set that does not build at the heights that suit the person comes as it does with no height set.
  const usual = buildOnce(spec, id, options, true);
  return usual.ok ? usual : built;
}

interface SpecOptions {
  readonly sketch?: boolean; readonly offer: SpecOffer;
  /** The design to add to and change (the one a person has open), left as it is: the build works on a copy. */
  readonly onto?: EditorScene | undefined;
  /** A design given to someone before (a link), being opened: it opens with a piece that does not work, as a saved one
   * does, and the editor says so (editor/fit-notices.ts). */
  readonly opening?: boolean | undefined;
}

/** One build of a spec; `usualSets`: its sets' pieces as they are with nobody's height set. */
function buildOnce(spec: DesignSpec, id: string, options: SpecOptions, usualSets: boolean): SpecBuild {
  const { offer } = options, fittings = { fittings: offer.fittingLimit }, strips = createSpecStrips({ studioCtx: offer.studioCtx });
  const problems: SpecProblem[] = [];
  const scene: EditorScene = options.onto ? structuredClone(options.onto) : { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  let said: string[] = [];
  const commands = createSceneCommands(() => scene, { report: m => said.push(m), studioCtx: offer.studioCtx });
  const numbers = new Map(options.onto?.wardrobes.map((c, i) => [c.id, i + 1]));
  const build: RoomBuild = { studioCtx: offer.studioCtx, scene, commands, problems, numberOf: id => numbers.get(id), heard: () => said.at(-1), listen: () => { said = []; }, notes: [], opening: !!options.opening, askedAt: new Map() };
  const { placePiece } = createPiecePlacing({ studioCtx: offer.studioCtx }), { whyNotAdded } = createPlaceRefusal({ studioCtx: offer.studioCtx });
  const wallId = (n: number) => 'w' + n;
  buildPerson(build, spec);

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
  const asSets = <T>(make: () => T): T => usualSets ? atUsualHeights(scene, make) : make();
  const fromSets = asSets(() => setEntries(scene, spec, offer));
  if ('problems' in fromSets) return { ok: false, problems: fromSets.problems };

  // The wardrobes, one by one, each against its wall or beside the others, inside the sizes a new one may take: the
  // platform's, narrowed by the size limits it is stamped with (B15).
  const { width, height, depth } = WARDROBE_SPEC_DIMENSIONS;
  const narrowed = narrowSizes(offer.studioCtx, createEditorState(offer.studioCtx), { w: width, h: height, d: depth });
  const dimensions = { width: narrowed.w, height: narrowed.h, depth: narrowed.d };
  const wardrobeModule = furnitureModule(createEditorState(offer.studioCtx));
  // A storage piece (`storage`) goes the same way from its preset: built as the preset builds it, at its own sizes.
  type Entry = SpecWardrobe & Partial<Pick<SpecStorage, 'piece' | 'empty' | 'keeps' | 'bottom'>>;
  const makePiece = ({ w, path }: { readonly w: Entry; readonly path: string }) => {
    const preset = w.piece === undefined ? undefined : offer.storagePresets.find(p => p.id === w.piece);
    if (w.piece !== undefined && (!preset || !offer.offersPreset(w.piece))) {
      return problems.push({ path: path + '.piece', message: `There is no storage piece "${w.piece}": use ${offer.storagePresets.map(p => `"${p.id}" (${p.name})`).join(', ')}.` });
    }
    const noun = preset?.name.toLowerCase() ?? wardrobeModule.noun;
    // What the business offers: wardrobes and the shape asked for (B23).
    if (!preset && !offer.offersKind(wardrobeModule.key)) return problems.push({ path, message: `${wardrobeModule.noun[0]!.toUpperCase() + wardrobeModule.noun.slice(1)}s are not offered here.` });
    if (w.shape !== undefined && !offer.offersShape(w.shape)) {
      return problems.push({ path: path + '.shape', message: `The ${SHAPE_TEMPLATES.find(t => t.id === w.shape)?.name ?? w.shape} shape is not offered here.` });
    }
    // A storage piece keeps to its own size kind's limits (B53), read from the piece its preset starts as.
    const fresh = preset ? createEditorState(offer.studioCtx, preset.id) : undefined, own = fresh && furnitureModule(fresh).sizes(offer.studioCtx, fresh);
    for (const [key, [lo, hi]] of Object.entries(own ? { width: own.w, height: own.h, depth: own.d } : dimensions)) {
      const v = w[key as keyof typeof WARDROBE_SPEC_DIMENSIONS];
      if (v !== undefined && (v < lo! || v > hi!)) problems.push({ path: `${path}.${key}`, message: `A ${noun}'s ${key} must be ${lo}–${hi} cm.` });
    }
    if (w.against !== undefined && !scene.studio?.walls.some(x => x.id === wallId(w.against!))) {
      const walls = scene.studio?.walls.map(x => x.id.slice(1)).join(', ');
      problems.push({ path: path + '.against', message: scene.studio ? `The room has no wall ${w.against}; its walls are ${walls}.` : 'A wardrobe against a wall needs a room: add one under "room".' });
    }
    if (w.place && (w.against !== undefined || w.from !== undefined || w.fill)) problems.push({ path: path + '.place', message: 'A piece stands either against a wall or at a place: give one.' });
    if (w.side !== undefined && w.against === undefined) problems.push({ path: path + '.side', message: '"side" is a face of the wall it stands against: give "against" with it.' });
    if (problems.some(p => p.path.startsWith(path))) return;
    said = [];
    const fill = !preset && !w.place && (w.fill ?? w.width === undefined);
    const cabinet = commands.addCabinet(false, w.shape as ShapeTemplateId | undefined, w.against !== undefined ? wallId(w.against) : undefined,
      { ...(w.bottom !== undefined ? { bottom: w.bottom } : {}), ...(w.width !== undefined && !fill ? { w: w.width } : {}), ...(w.height !== undefined ? { h: w.height } : {}), ...(w.depth !== undefined ? { d: w.depth } : {}),
        ...(w.from !== undefined ? { from: w.from } : {}), ...(w.side ? { side: w.side } : {}), ...(w.usedBy ? { usedBy: w.usedBy } : {}),
        ...(preset ? { preset: preset.id, ...(w.empty ? { empty: true } : {}), ...(w.keeps ? { keeps: w.keeps } : {}) } : {}) });
    const refused = said.find(m => /does not fit|no free stretch|too low/.test(m));
    if (!cabinet || refused) {
      const why = (refused ?? said.at(-1) ?? 'It does not fit in this studio.').replace(' It went where there is room.', '');
      if (w.against === undefined) return problems.push({ path, message: why });
      const there = whyNotAdded(build, { ...w, against: w.against, width: w.width ?? fresh?.w ?? dimensions.width[0]! }, why, { cabinet, state: fresh ?? createEditorState(offer.studioCtx) });
      return problems.push({ path: path + (w.from === undefined ? '.against' : '.from'), message: `The ${noun} does not fit there on wall ${w.against}: ${there}` });
    }
    build.askedAt.set(cabinet.id, path);
    const stretch = fill && w.against !== undefined;
    if (stretch) strips.fitEmptyStretch({ scene, cabinet }, w);
    if (w.keeps && !cabinet.state.secs.flat().some(it => hasTrait(it.k, 'openShelf'))) return problems.push({ path: path + '.keeps', message: `This ${noun} opens with no shelves: leave out "keeps".` });
    const unhung = w.bottom === undefined ? null : placePiece(build, cabinet, { bottom: w.bottom }, path, { its: 'Its', it: `The ${noun}` });
    if (unhung) return problems.push(unhung);
    const misplaced = w.place ? standAt(build, cabinet, placePose(w.place)) : null;
    if (misplaced) return problems.push({ path: path + '.place', message: `The ${noun} does not fit there: ${misplaced}` });
    const collides = createCabinetGeometry(offer.studioCtx, () => scene.wardrobes, () => studioObstacles(scene.studio)).cabinetCollides(cabinet);
    if (collides) return problems.push({ path, message: 'It would run into a wall or another wardrobe. Give it a place on a wall with room for it.' });
    // What it should hold, then Auto design plans for exactly that.
    if (w.for) cabinet.state.profile.needs = Object.fromEntries(POSSESSION_KEYS.map(key => [key, Math.max(0, Math.floor(w.for![key] ?? 0))])) as never;
    if (w.layout) {
      if (options.sketch === false) return problems.push({ path: path + '.layout', message: 'Sketch is not available here.' });
      // Drawn: the sketch's boards, fittings and doors, checked by the sketch's own rules (domain/sketch).
      if (!isRegularShape(cabinet.state.shape)) return problems.push({ path: path + '.layout', message: 'A drawn layout needs a regular wardrobe: leave out "shape", or the ceiling over it.' });
      const sketch: Sketch = { version: SKETCH_VERSION, w: cabinet.state.w, h: cabinet.state.h, d: cabinet.state.d, root: w.layout };
      if (sketchCables(sketch) && !offersGrommets(offer.studioCtx)) return problems.push({ path: path + '.layout', message: 'A cable hole is not offered here: the studio has no cable grommet.' });
      const materials = offer.studioCtx.offered('materials').map(entry => entry.item);
      // Drawn under a top as thick as the sides; a studio's own thickness is put back on it (sketch-commands.ts does the same).
      const plain = underCarcassTop(offer.studioCtx, cabinet.state), { design, leaves } = sketchToDesign(offer.studioCtx, sketch, offer.offersFitting, plain.design, materials);
      const wrong = sketchProblems(offer.studioCtx, sketch, design, offer.offersFitting, leaves);
      if (wrong.length) return problems.push(...wrong.map(p => ({ path: path + '.layout' + (p.path === 'frame' ? '' : [...p.path].map(step => '.' + step).join('')), message: p.message })));
      const unoffered = design.secs.slice(0, design.n).flat().find(item => !offer.offersFitting(item.k));
      if (unoffered) return problems.push({ path: path + '.layout', message: `${fitting(unoffered.k)?.name ?? unoffered.k} is not offered here.` });
      const topped = plain.back(design);
      if ('refusal' in topped) return problems.push({ path: path + '.layout', message: topped.refusal });
      Object.assign(cabinet.state, topped.design);
    } else if (w.autoDesign ?? !!w.for) {
      const geometry = createWardrobeGeometry(offer.studioCtx, () => cabinet.state, undefined, fittings), best = generateDesignedLayouts(offer.studioCtx, geometry.plannerConfig())[0];
      if (!best) return problems.push({ path: path + '.for', message: 'Auto design found no layout for this wardrobe. Make it larger or ask for less.' });
      createDesignCommands(offer.studioCtx, () => cabinet.state, {}, { ...fittings, items: offer.studioCtx, limits: offer.limits }).applyProposal(best as never);
    }
    // Doors and handles with the editor's own commands, then the fronts' settings. A handle, finish, style, overlay,
    // hinge or decor the business knows but does not offer is refused at its path (B68), as the commands refuse it.
    const design = createDesignCommands(offer.studioCtx, () => cabinet.state, {}, { ...fittings, items: offer.studioCtx, limits: offer.limits });
    const wrongFronts = w.fronts ? frontsProblems(offer.studioCtx, w.fronts, cabinet.state.n) : [];
    // Sliding doors start on what the business offers (slidingStart), as the command turns them on (B83).
    const start = w.fronts?.sliding && !wrongFronts.length
      ? slidingStart(offer.studioCtx.offered('sliding-leaf-builds').map(entry => entry.id), offer.studioCtx.offered('sliding-systems').map(entry => entry.item)) : undefined;
    if (w.fronts?.sliding && !wrongFronts.length && !start) return problems.push({ path: path + '.fronts.sliding', message: 'Sliding doors are not offered here.' });
    const unoffered = [
      ...(w.handle?.kind ? [{ at: '.handle.kind', collection: 'handles' as const, id: w.handle.kind }] : []),
      ...(w.handle?.finish ? [{ at: '.handle.finish', collection: 'handle-finishes' as const, id: w.handle.finish }] : []),
      ...(w.fronts && !wrongFronts.length ? frontItems(w.fronts, start) : []),
    ].map(({ at, collection, id, keep }) => notOffered(offer, path + at, collection, id, keep)).filter(p => p !== undefined);
    if (unoffered.length) return problems.push(...unoffered);
    // A reveal the business does not allow on this piece (B69), as setFrontReveal refuses it; a reveal off the platform's
    // steps is the fronts checks' own (below), as for a saved design.
    const reveal = w.fronts?.reveal;
    const revealRefused = reveal !== undefined && !wrongFronts.length
      ? offer.limits.refusal(offer.studioCtx, 'frontReveal', cabinet.state, reveal) : undefined;
    if (revealRefused) return problems.push({ path: path + '.fronts.reveal', message: revealRefused.message });
    // A drawn layout's doors follow its spaces; "glass" still glazes them.
    if (w.doors && (!w.layout || (w.doors === 'glass' && cabinet.state.doors !== 'none'))) cabinet.state.doors = w.doors;
    // A size alone keeps the handle the wardrobe has (the studio's, or the platform's bar).
    if (w.handle?.kind || w.handle?.size !== undefined) design.setHandle(w.handle.kind ?? resolveHandle(offer.studioCtx, resolveMaterials(cabinet.state)).kind.key, w.handle.size);
    if (w.handle?.finish) design.setHandleFinish(w.handle.finish as HandleFinish);
    if (w.fronts) {
      if (wrongFronts.length) return problems.push({ path: path + '.fronts', message: wrongFronts[0]! });
      const given = w.fronts.sliding ? { ...w.fronts, sliding: { ...start, ...w.fronts.sliding } } : w.fronts;
      const leaves = { ...cabinet.state.fronts?.leaves };
      // A profile applied after sketching belongs to the surrounding wood. Save the
      // flat style already used by Make for panes that cannot take that profile.
      if (w.layout && given.style && given.style !== DEFAULT_FRONT.style) {
        const profile = offer.studioCtx.get('front-styles', given.style)?.item;
        for (const [key, leaf] of Object.entries(leaves)) {
          const decor = leaf.decor && offer.studioCtx.get('materials', leaf.decor)?.item;
          if (profile && decor && decor.category === 'glass_mirror' && !leaf.style && !madeIn(profile, decor))
            leaves[key] = { ...leaf, style: DEFAULT_FRONT.style };
        }
      }
      const fronts = savedFronts(offer.studioCtx, w.layout ? { ...given, leaves } : given, cabinet.state);
      if (fronts) cabinet.state.fronts = fronts;
    }
    // Planned by the app, not set out by hand: its doors are as wide as each other, as a workshop would make them.
    if (!w.layout && (w.autoDesign ?? !!w.for)) {
      hangOverPlan(cabinet.state, offer);
      Object.assign(cabinet.state, laidOutEqual(offer.studioCtx, cabinet.state));
    }
    // Rounded corners, last: what they leave a door's hinges is read on the piece as built (corner-commands.ts).
    if (w.corners) {
      const rounded = createCornerChanges({ studioCtx: offer.studioCtx }).cornerChange(cabinet.state, w.corners);
      if ('refusal' in rounded) return problems.push({ path: path + '.corners', message: rounded.refusal });
      const { corners, construction } = rounded.design;
      if (corners) cabinet.state.corners = corners;
      if (construction) cabinet.state.construction = construction;
    }
    // How it is built, as Make's switches set it; then what is done to it, one action each, by the editor's own commands (spec-steps.ts).
    problems.push(...createSpecMethods({ studioCtx: offer.studioCtx }).runSpecMethods(cabinet.state, w.methods, path));
    if (stretch) {
      const { left, right } = w.strips ?? {}, wide = (side: number | true | undefined) => side === true ? undefined : side;
      problems.push(...strips.runSpecStrips({ scene, cabinet }, { left: wide(left), right: wide(right) }, path));
      const unfit = strips.fitStretch({ scene, cabinet }, w);
      if (unfit) build.notes.push({ piece: cabinet, said: unfit });
    }
    problems.push(...strips.runSpecStrips({ scene, cabinet }, w.strips, path));
    if (w.steps?.length) problems.push(...runSpecSteps(cabinet.state, w.steps, offer, path + '.steps', inBuild(build, cabinet)));
    if (w.doors === 'hinged' || w.doors === 'glass') hangWhereTooTall(cabinet.state, offer);
    if (w.openingStops?.length) problems.push(...createSpecSteps({ studioCtx: offer.studioCtx }).fitOpeningStops(cabinet.state, w.openingStops, path));
  };
  spec.wardrobes?.forEach((w, k) => makePiece({ w, path: `wardrobes[${k}]` }));
  spec.storage?.forEach((w, k) => makePiece({ w, path: `storage[${k}]` }));
  asSets(() => [...fromSets.wardrobes, ...fromSets.storage].forEach(makePiece));
  if (!problems.length) createSpecKitchen({ studioCtx: offer.studioCtx }).buildKitchen(build, spec.kitchen, offer);
  if (!problems.length) asSets(() => createSpecKitchen({ studioCtx: offer.studioCtx }).buildKitchen(build, fromSets.kitchen.map(entry => entry.u), offer, fromSets.kitchen));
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
  // A cable hole or a drawer's insert something built after it left no room for is taken out, as in the editor, and the report says so.
  const lost = options.opening ? [] : createCableSettling({ studioCtx: offer.studioCtx }).settleCableHoles(before, scene);
  const inserts = options.opening ? [] : createInsertSettling({ studioCtx: offer.studioCtx }).settleInserts(before, scene);
  const notes = [...build.notes, ...gone, ...lost.map(one => ({ piece: one.piece, said: cableHoleLost(one) })), ...inserts.map(one => ({ piece: one.piece, said: insertLost(one) }))];
  const project = createEditorMapper({ studioCtx: offer.studioCtx }).sceneToProject(createProject(id, spec.name?.trim() || 'Design'), scene);
  // Worked out when it is read, once: an agent's change is answered with what it changed (change-reading.ts), not with this.
  let report: SceneReport | undefined;
  const also = notes.filter(one => one.said).map(one => ({ piece: scene.wardrobes.findIndex(c => c.id === one.piece.id) + 1, said: one.said }));
  return { ok: true, project, also, get report() { return report ??= createSceneDescriber({ studioCtx: offer.studioCtx }).describeScene(scene, notes); } };
}

/** One item id a spec sets, at its path below the wardrobe's; `keep` narrows the "use …" list (hinges by role). */
interface SpecItem { readonly at: string; readonly collection: CollectionKey; readonly id: string; readonly keep?: ((item: never) => boolean) | undefined }

/** The item ids a spec's fronts set: their style, overlay and hinges, each leaf's style, decor, hinge and handle, and the
 * sliding leaves' build and gear (the system its carriage and track count name, over where sliding starts) and decors. */
function frontItems(fronts: DesignFronts, start: SlidingFronts | undefined): SpecItem[] {
  const items: SpecItem[] = [];
  if (fronts.style !== undefined) items.push({ at: '.fronts.style', collection: 'front-styles', id: fronts.style });
  if (fronts.overlay !== undefined) items.push({ at: '.fronts.overlay', collection: 'front-overlays', id: fronts.overlay });
  for (const [role, id] of Object.entries(fronts.hinges ?? {})) {
    if (id !== undefined) items.push({ at: `.fronts.hinges.${role}`, collection: 'hinges', id, keep: ((h: { role: string }) => h.role === role) as never });
  }
  for (const [key, leaf] of Object.entries(fronts.leaves ?? {})) {
    const at = `.fronts.leaves.${key}`;
    if (leaf.style !== undefined) items.push({ at: at + '.style', collection: 'front-styles', id: leaf.style });
    if (leaf.decor !== undefined) items.push({ at: at + '.decor', collection: 'materials', id: leaf.decor });
    if (leaf.hingeKind !== undefined) items.push({ at: at + '.hingeKind', collection: 'hinges', id: leaf.hingeKind });
    if (leaf.handle?.kind !== undefined) items.push({ at: at + '.handle.kind', collection: 'handles', id: leaf.handle.kind });
    if (leaf.handle?.finish !== undefined) items.push({ at: at + '.handle.finish', collection: 'handle-finishes', id: leaf.handle.finish });
  }
  const sliding = fronts.sliding;
  if (sliding?.build !== undefined) items.push({ at: '.fronts.sliding.build', collection: 'sliding-leaf-builds', id: sliding.build });
  if (sliding?.carriage !== undefined || sliding?.tracks !== undefined) {
    const system = slidingSystem(sliding.carriage ?? start?.carriage ?? SLIDING_START_CARRIAGE, sliding.tracks === 3 ? 3 : 2);
    items.push({ at: '.fronts.sliding.carriage', collection: 'sliding-systems', id: system.key });
  }
  for (const [leaf, id] of Object.entries(fronts.sliding?.decors ?? {})) items.push({ at: `.fronts.sliding.decors.${leaf}`, collection: 'materials', id });
  for (const [leaf, split] of Object.entries(fronts.sliding?.panels ?? {})) {
    split.decors?.forEach((id, panel) => { if (id) items.push({ at: `.fronts.sliding.panels.${leaf}.decors.${panel}`, collection: 'materials', id }); });
  }
  return items;
}

/** A known item the business does not offer, as a spec problem naming what it offers (offeredItem); else undefined. */
function notOffered(offer: Pick<SpecOffer, 'studioCtx'>, path: string, collection: CollectionKey, id: string, keep?: (item: never) => boolean): SpecProblem | undefined {
  const { studioCtx } = offer;
  const found = offeredItem(studioCtx, collection, id);
  if (found.ok === true) return undefined;
  const use = offeredIds(studioCtx, collection, keep as never);
  return { path, message: found.message.replace(/\.$/, use ? `: use ${use}.` : '.') };
}
