/**
 * The pieces the fit proof (src/build/domain/fit/fit-proof.ts) is run over: each kitchen unit and storage piece and a wardrobe
 * with its doors on at the smallest, the starting and the largest of each of its sizes, resized by the editor's own command
 * (with a step given, every size between: `--step=.1` walks every millimetre of width, by hand, not on every push); a wardrobe under every shape of top, empty and with a fitting in it; every fitting kind in a wardrobe behind every
 * kind of door; sliding doors of every count; every storage piece and a wardrobe under a top of its own, in each thickness and reach, and on legs in sight; every space of the welcome, every ready-made set and room. `scripts/check-fit.ts` runs them.
 */
import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import type { ShapeTemplateId } from '../../src/design/domain/wardrobe/shape/outline';
import { PLATFORM_OFFER } from '../../tests/architecture/platform-offer';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { BUILT_IN_LAYOUTS } from '../../src/ideas/application/projects/built-in-layouts';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { leafSize } from '../../src/checks/domain/drawings/manufacturing-rules/leaf-size';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { offeredLegs } from '../../src/furniture/domain/stand-choice';
import { legHeights } from '../../src/furniture/domain/wardrobe/legs-change';
import { createKitchenDesign, KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { FURNITURE_SETS } from '../../src/spec/domain/sets/furniture-sets';
import type { FurnitureSet } from '../../src/spec/domain/sets/furniture-set';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createFromTemplate, SHAPE_TEMPLATES } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import { maxHeight } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { PERSONAS, personaBelongings, SPACES, spaceSpec } from '../../src/website/presentation/experience/spaces';
import { FITTINGS, startingPurpose, type FittingDef } from '../../src/design/domain/wardrobe/fittings';
import { withFrontOverlay } from '../../src/furniture/domain/wardrobe/front-styles';
import { topOverFrontsProblem } from '../../src/furniture/domain/wardrobe/top-over-fronts';
import { slidingProblem } from '../../src/furniture/domain/wardrobe/sliding-doors';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';

const platform = studioContext(platformCatalog());
const { projectToScene } = createEditorMapper({ studioCtx: platform });
const { parseDesignSpec } = createDesignSpecCodec({ studioCtx: platform });
export interface FitCase { readonly group: string; readonly name: string; readonly input: () => DrawingInput | null }

const sceneOf = (state: EditorDesign): EditorScene => ({ wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(platform), ...state }, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });
const inputOf = (scene: EditorScene): DrawingInput => ({ studio: scene.studio,
  pieces: scene.wardrobes.map(w => ({ id: w.id, name: w.name, x: w.x, y: w.y, z: w.z, angle: w.angle, design: w.state })) }) as never;
/** One editor for every piece: what the studio offers is worked out once. */
let scene: EditorScene;
const commands = createSceneCommands(() => scene, { studioCtx: platform });
/** The piece resized as the editor resizes it; null where the editor refuses the size. */
function resized(make: () => EditorDesign, axis: 'w' | 'h' | 'd', to: number): DrawingInput | null {
  scene = sceneOf(make());
  commands.setCabinetSize(axis, to);
  return Math.abs(scene.wardrobes[0]!.state[axis] - to) < 1e-6 ? inputOf(scene) : null;
}
const steps = (lo: number, hi: number, step: number) => Array.from({ length: Math.floor((hi - lo) / step + 1e-9) + 1 }, (_, k) => Math.round((lo + k * step) * 10) / 10);

function sized(group: string, name: string, make: () => EditorDesign, fine: number | undefined): FitCase[] {
  const start = make(), sizes = furnitureModule(start).sizes(platform, start);
  const along = (axis: 'w' | 'h' | 'd', step: number | undefined) => [...new Set([...(step === undefined ? [sizes[axis][0]] : steps(sizes[axis][0], sizes[axis][1], step)), sizes[axis][1], start[axis]])]
    .map(to => ({ group, name: `${name}, ${{ w: 'width', h: 'height', d: 'depth' }[axis]} ${to} cm`, input: () => resized(make, axis, to) }));
  return fine === undefined ? [...along('w', fine), ...along('d', fine), ...along('h', fine)] : [...along('w', fine), ...along('d', 5), ...along('h', 10)];
}

/** A wardrobe under every shape of top the editor starts one from, with its doors on and without. */
function shaped(id: ShapeTemplateId): FitCase[] {
  return [100, 160, 220, 300, 360].flatMap(w => [180, 230, 270].flatMap(h => (['hinged', 'none'] as const).map(doors => ({ group: 'shapes', name: `${id} top, wardrobe ${w} × ${h} cm${doors === 'none' ? ', open' : ''}`, input: () => {
    const { shape, n, wt } = createFromTemplate(id, { w, h, maxN: 6, studioCtx: platform });
    return inputOf(sceneOf({ ...createEditorState(platform), w, h: maxHeight(shape), shape, n, wt, doors } as EditorDesign));
  } }))));
}

/** A wardrobe under a shape of top with one fitting added to a bay by the editor's own command: the boards that come with it
 * meet the slope, and its doors stop at the step beside them. */
const shapedWith = (id: ShapeTemplateId): FitCase[] => [100, 160, 220, 300].flatMap(width => [220, 240].flatMap(height => [1, 2].flatMap(bay => ['long', 'drawer', 'pants'].map(kind => ({
  group: 'shapes', name: `${id} top, wardrobe ${width} × ${height} cm, ${kind} in bay ${bay}`, input: () => {
    const built = buildFromSpec(parseDesignSpec({ specVersion: 1, wardrobes: [{ width, height, shape: id, doors: 'hinged', steps: [{ do: 'add-fitting', bay, kind }] }] }), 'fit', { offer: PLATFORM_OFFER, opening: true });
    return built.ok ? inputOf(projectToScene(built.project)!) : null;
  } })))));

/** The doors a wardrobe can have: how each is set on it. */
const DOORS: Record<string, (state: EditorDesign) => EditorDesign> = {
  '': state => state,
  'glass ': state => ({ ...state, doors: 'glass' }),
  'inset ': state => withFrontOverlay(platform, state, 'inset'),
  'half overlay ': state => withFrontOverlay(platform, state, 'half'),
  'sliding ': state => ({ ...state, fronts: { ...state.fronts, sliding: {} } }),
};
/** One fitting in every bay behind a wardrobe's doors, at every width it goes in. */
function behindDoors(f: FittingDef, w: number, d: number, doors: keyof typeof DOORS = '', n = 1): FitCase {
  return { group: 'fittings', name: `${f.name} behind ${doors}doors, wardrobe ${w} × ${d} cm${n > 1 ? `, ${n} bays` : ''}`, input: () => {
    const state = DOORS[doors]!({ ...createEditorState(platform), w, d, n, doors: 'hinged' as const, secs: [[], [], [], [], [], []] } as unknown as EditorDesign);
    if (!fittingFit(platform, state, f.key).ok || state.fronts?.sliding && slidingProblem(platform, state)) return null;
    const bay = () => [{ k: f.key, h: f.height, purpose: startingPurpose(f.key, false) }];
    return inputOf(sceneOf({ ...state, secs: Array.from({ length: 6 }, (_, i) => i < n ? bay() : []) } as never));
  } };
}
/** Sliding doors on an empty wardrobe, by how many leaves. */
const sliding = (w: number, leaves: number): FitCase => ({ group: 'wardrobes', name: `wardrobe ${w} cm with ${leaves} sliding doors`, input: () => {
  const state = { ...createEditorState(platform), w, doors: 'hinged', fronts: { sliding: { leaves } } } as EditorDesign;
  return slidingProblem(platform, state) ? null : inputOf(sceneOf(state));
} });

/** A piece under a top of its own, set by the editor's own command as `[thickness, past the fronts, past the sides]`
 * millimetres; null where the editor refuses it, a size its fronts cannot take under it too (top-over-fronts.ts). Its doors
 * and drawers open under what stands out over them. */
const topped = (make: () => EditorDesign, [thicknessMm, frontMm, sideMm]: readonly [number, number | null, number]): EditorDesign | null => {
  scene = sceneOf(make());
  return commands.setTop({ thicknessMm, frontMm, sideMm }) ? scene.wardrobes[0]!.state : null;
};
function underTops(name: string, make: () => EditorDesign, step: number | undefined): FitCase[] {
  const each = [18, 25, 38].flatMap(t => [null, 0, 20].flatMap(f => [0, 20].map(s => [t, f, s] as const))).filter(([t, f, s]) => t !== 18 || f !== null || s);
  return [...each.map((top): FitCase => ({ group: 'tops', name: `${name} under a top ${top[0]} mm thick, ${top[1] ?? 'not'} past its fronts, ${top[2]} past its sides`, input: () => topped(make, top) && inputOf(scene) })),
    ...sized('tops', name + ' under a thick top', () => topped(make, [38, 20, 20]) ?? topped(make, [25, 20, 20])!, step)
      .map((c): FitCase => ({ ...c, input: () => { const input = c.input(); return input?.pieces.some(p => topOverFrontsProblem(platform, p.design)) ? null : input; } }))];
}

/** A piece on legs in sight, put there by the editor's own command: each leg at each height it is sold in, and the first and the
 * frame at every size the piece comes in; none where the editor refuses it (a section open to the floor, a piece too low, a
 * size that leaves a door too short for its hinges, whose handle then stands past its edge: misfit.ts keeps no such edit). */
const onLegs = (make: () => EditorDesign, style: string, heightMm?: number): EditorDesign | null => {
  scene = sceneOf(make());
  return commands.setLegs({ style, heightMm }) ? scene.wardrobes[0]!.state : null;
};
function standingOnLegs(name: string, make: () => EditorDesign, step: number | undefined): FitCase[] {
  const legs = offeredLegs(platform);
  return [...legs.flatMap(leg => legHeights(platform, make(), leg).map((mm): FitCase => ({ group: 'legs', name: `${name} on ${leg.name.toLowerCase()} ${mm / 10} cm`,
    input: () => onLegs(make, leg.key, mm) && inputOf(scene) }))),
  ...[legs[0]!, legs.at(-1)!].flatMap(leg => onLegs(make, leg.key) ? sized('legs', `${name} on ${leg.name.toLowerCase()}`, () => onLegs(make, leg.key)!, step) : [])
    .map((c): FitCase => ({ ...c, input: () => { const input = c.input(); return input && leafSize(platform, input, placePieces(platform, input)).length ? null : input; } }))];
}

const fromSpec = (group: string, name: string, spec: object): FitCase => ({ group, name, input: () => {
  const built = buildFromSpec(parseDesignSpec({ specVersion: 1, ...spec }), 'fit', { offer: PLATFORM_OFFER });
  // Auto design with no room for what was asked says so, and builds nothing.
  if (!built.ok && built.problems.every(p => p.path.endsWith('.for'))) return null;
  if (!built.ok) throw new Error(name + ' cannot be built: ' + JSON.stringify(built));
  return inputOf(projectToScene(built.project)!);
} });

/** `fine` is the step the widths are walked at, cm; without one, each piece is taken at the ends of its sizes and where it
 * starts. The proof is of the code that makes and moves a piece, on every kind of piece, fitting and door: the ready-made
 * sets, welcome spaces and rooms are data, and one of each shows a piece standing in one is proved as any other. */
export function fitCases(fine?: number): FitCase[] {
  const coarse = fine === undefined ? fine : Math.max(fine, 1);
  return [
    ...KITCHEN_PRESETS.flatMap(p => sized('kitchen', p.key, () => createKitchenDesign(platform, p.unit, p.key), fine)),
    ...sized('wardrobes', 'wardrobe with doors', () => ({ ...createEditorState(platform), doors: 'hinged' }), coarse),
    ...[140, 180, 220, 240, 260, 280, 300].flatMap(w => [2, 3, 4].map(leaves => sliding(w, leaves))),
    ...SHAPE_TEMPLATES.flatMap(t => [...shaped(t.id), ...shapedWith(t.id)]),
    ...PIECE_PRESETS.flatMap(p => sized('storage', p.id, () => createEditorState(platform, p.id), coarse)),
    ...PIECE_PRESETS.flatMap(p => underTops(p.id, () => createEditorState(platform, p.id), coarse)),
    ...underTops('wardrobe with doors', () => ({ ...createEditorState(platform), doors: 'hinged' }), coarse),
    ...PIECE_PRESETS.flatMap(p => standingOnLegs(p.id, () => createEditorState(platform, p.id), coarse)),
    ...standingOnLegs('wardrobe with doors', () => ({ ...createEditorState(platform), doors: 'hinged' }), coarse),
    ...(FITTINGS as readonly FittingDef[]).flatMap(f => [40, 60].flatMap(d => [30, 40, 50, 60, 80, 100, 120].map(w => behindDoors(f, w, d)))),
    ...(FITTINGS as readonly FittingDef[]).flatMap(f => ['glass ', 'inset ', 'half overlay '].flatMap(doors => [45, 60, 100].map(w => behindDoors(f, w, 60, doors)))),
    ...(FITTINGS as readonly FittingDef[]).flatMap(f => [140, 200, 300].flatMap(w => [1, 2].map(n => behindDoors(f, w, 60, 'sliding ', n)))),
    ...(FURNITURE_SETS as readonly FurnitureSet[]).slice(0, 1).map(s => fromSpec('sets', s.id, { room: { width: 520, depth: 420 }, sets: [{ set: s.id, against: 1, from: 0 }] })),
    ...SPACES.slice(0, 1).map(s => fromSpec('welcome', s.id + ' for ' + PERSONAS[0]!.id, spaceSpec(s, personaBelongings(PERSONAS[0]!.id)))),
    ...Object.entries(BUILT_IN_LAYOUTS).slice(0, 1).map(([id, spec]) => fromSpec('rooms', id, spec)),
  ];
}
