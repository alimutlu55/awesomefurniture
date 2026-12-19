/**
 * Every piece the fit proof (src/domain/fit/fit-proof.ts) is run over before a build: each kitchen unit and storage piece
 * and a wardrobe with its doors on, across the widths, depths and heights the editor lets it have, resized by the editor's
 * own command; a wardrobe under every shape of top; every fitting kind in a wardrobe behind doors; every space of the
 * welcome, every ready-made set and room. `scripts/check-fit.ts` runs them.
 */
import '../../tests/helpers/install-platform';
import { PLATFORM_OFFER } from '../../tests/architecture/platform-offer';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { BUILT_IN_LAYOUTS } from '../../src/application/projects/built-in-layouts';
import { projectToScene } from '../../src/application/projects/editor-mapper';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import type { DrawingInput } from '../../src/domain/drawings/room-pieces';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { fittingFit } from '../../src/domain/furniture/fitting-fit';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { createKitchenDesign, KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { FURNITURE_SETS } from '../../src/domain/sets/furniture-sets';
import type { FurnitureSet } from '../../src/domain/sets/furniture-set';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { createFromTemplate, SHAPE_TEMPLATES } from '../../src/domain/wardrobe/shape/shape-templates';
import { maxHeight, type ShapeTemplateId } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import { PERSONAS, personaBelongings, SPACES, spaceSpec } from '../../src/presentation/experience/spaces';
import { FITTINGS, startingPurpose, type FittingDef } from '../../src/domain/wardrobe/fittings';
import { parseDesignSpec } from '../../src/infrastructure/serialization/design-spec-codec';

const platform = catalogPort(platformCatalog());
export interface FitCase { readonly group: string; readonly name: string; readonly input: () => DrawingInput | null }

const sceneOf = (state: EditorDesign) => ({ wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(platform), ...state } }], activeWardrobe: 1, nextWardrobeId: 2 }) as unknown as EditorScene;
const inputOf = (scene: EditorScene): DrawingInput => ({ studio: scene.studio,
  pieces: scene.wardrobes.map(w => ({ id: w.id, name: w.name, x: w.x, y: w.y, z: w.z, angle: w.angle, design: w.state })) }) as never;
/** One editor for every piece: what the studio offers is worked out once. */
let scene: EditorScene;
const commands = createSceneCommands(() => scene, { catalog: platform });
/** The piece resized as the editor resizes it; null where the editor refuses the size. */
function resized(make: () => EditorDesign, axis: 'w' | 'h' | 'd', to: number): DrawingInput | null {
  scene = sceneOf(make());
  commands.setCabinetSize(axis, to);
  return Math.abs(scene.wardrobes[0]!.state[axis] - to) < 1e-6 ? inputOf(scene) : null;
}
const steps = (lo: number, hi: number, step: number) => Array.from({ length: Math.floor((hi - lo) / step + 1e-9) + 1 }, (_, k) => Math.round((lo + k * step) * 10) / 10);

function sized(group: string, name: string, make: () => EditorDesign, fine: number): FitCase[] {
  const start = make(), sizes = furnitureModule(start).sizes(start);
  const along = (axis: 'w' | 'h' | 'd', step: number) => [...new Set([...steps(sizes[axis][0], sizes[axis][1], step), sizes[axis][1], start[axis]])]
    .map(to => ({ group, name: `${name}, ${{ w: 'width', h: 'height', d: 'depth' }[axis]} ${to} cm`, input: () => resized(make, axis, to) }));
  return [...along('w', fine), ...along('d', 5), ...along('h', 10)];
}

/** A wardrobe under every shape of top the editor starts one from, with its doors on and without. */
function shaped(id: ShapeTemplateId): FitCase[] {
  return [100, 160, 220, 300, 360].flatMap(w => [180, 230, 270].flatMap(h => (['hinged', 'none'] as const).map(doors => ({ group: 'shapes', name: `${id} top, wardrobe ${w} × ${h} cm${doors === 'none' ? ', open' : ''}`, input: () => {
    const { shape, n, wt } = createFromTemplate(id, { w, h, maxN: 6 });
    return inputOf(sceneOf({ ...createEditorState(platform), w, h: maxHeight(shape), shape, n, wt, doors } as EditorDesign));
  } }))));
}

/** One fitting on its own behind a wardrobe's doors, at every width it goes in. */
function behindDoors(f: FittingDef, w: number, d: number): FitCase {
  return { group: 'fittings', name: `${f.name} behind doors, wardrobe ${w} × ${d} cm`, input: () => {
    const state = { ...createEditorState(platform), w, d, n: 1, doors: 'hinged' as const, secs: [[], [], [], [], [], []] } as unknown as EditorDesign;
    if (!fittingFit(state, f.key).ok) return null;
    return inputOf(sceneOf({ ...state, secs: [[{ k: f.key, h: f.height, purpose: startingPurpose(f.key, false) }], [], [], [], [], []] } as never));
  } };
}

const fromSpec = (group: string, name: string, spec: object): FitCase => ({ group, name, input: () => {
  const built = buildFromSpec(parseDesignSpec({ specVersion: 1, ...spec }, platformKnownItems()), 'fit', { offer: PLATFORM_OFFER });
  // Auto design with no room for what was asked says so, and builds nothing.
  if (!built.ok && built.problems.every(p => p.path.endsWith('.for'))) return null;
  if (!built.ok) throw new Error(name + ' cannot be built: ' + JSON.stringify(built));
  return inputOf(projectToScene(built.project)!);
} });

/** `fine` is the step the widths are walked at, cm: every millimetre for a full run. */
export function fitCases(fine = .1): FitCase[] {
  return [
    ...KITCHEN_PRESETS.flatMap(p => sized('kitchen', p.key, () => createKitchenDesign(p.unit, p.key), fine)),
    ...sized('wardrobes', 'wardrobe with doors', () => ({ ...createEditorState(platform), doors: 'hinged' }), Math.max(fine, 1)),
    ...SHAPE_TEMPLATES.flatMap(t => shaped(t.id)),
    ...PIECE_PRESETS.flatMap(p => sized('storage', p.id, () => createEditorState(platform, p.id), Math.max(fine, 1))),
    ...(FITTINGS as readonly FittingDef[]).flatMap(f => [40, 60].flatMap(d => [30, 40, 50, 60, 80, 100, 120].map(w => behindDoors(f, w, d)))),
    ...(FURNITURE_SETS as readonly FurnitureSet[]).map(s => fromSpec('sets', s.id, { room: { width: 520, depth: 420 }, sets: [{ set: s.id, against: 1, from: 0 }] })),
    ...SPACES.flatMap(s => [fromSpec('welcome', s.id + ', empty', spaceSpec(s)), ...PERSONAS.map(p => fromSpec('welcome', s.id + ' for ' + p.id, spaceSpec(s, personaBelongings(p.id))))]),
    ...Object.entries(BUILT_IN_LAYOUTS).map(([id, spec]) => fromSpec('rooms', id, spec)),
  ];
}
