import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { checkParameterChoice } from '../../src/setup/domain/business-profile';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import type { ParameterAssignRejectReason } from '../../src/furniture/domain/construction/parameter-registry';
import { PARAMETERS, param, parameter, parameterRange, type ParameterKey } from '../../src/furniture/domain/construction/parameters';
import { FURNITURE, furnitureModule } from '../../src/furniture/domain/furniture';
import { PIECE_PRESETS, presetChoice, type PiecePreset } from '../../src/furniture/domain/piece-presets';
import { SIZE_KINDS, sizeKindOf, type SizeKind } from '../../src/furniture/domain/size-kinds';
import { SIZE_LIMIT_PARAMETERS, sizeLimitKeys, sizeLimitParameters } from '../../src/furniture/domain/size-limit-parameters';
import { narrowSizes, savedSizeLimitMm } from '../../src/furniture/domain/size-limit-values';
import { createKitchenCover, createKitchenDesign, KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { KITCHEN_UNITS, KITCHEN_UNIT_KEYS, kitchenUnit, type KitchenUnitDef, isCoverUnit } from '../../src/design/domain/kitchen/kitchen-units';
import { createProject } from '../../src/design/domain/project/project';
import { MAX_CABINET_DEPTH, MAX_WARDROBE_WIDTH, MIN_CABINET_DEPTH, MIN_WARDROBE_WIDTH } from '../../src/design/domain/wardrobe/cabinet-limits';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { MAX_OUTER_HEIGHT } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { editorState } from '../fixtures/parameter-designs';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { completeProfile } from '../helpers/complete-profile';
const { sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/** B15: each size kind's limits as generated parameters, saved as one `sizeLimitsMm` record and read by `narrowSizes`. */

const documentOf = (d: EditorDesign) => sceneToProject(createProject('p', 'Sizes'), { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: editorState(d), chosen: nothingChosen() }] });
const withLimits = (d: EditorDesign, sizeLimitsMm: unknown): EditorDesign =>
  ({ ...d, construction: { ...d.construction, sizeLimitsMm } } as EditorDesign);
const cabinetUnits = (KITCHEN_UNITS as readonly KitchenUnitDef[]).filter(unit => !unit.fixture && !unit.installation);
const AXES = [['w', 'Width', 'narrowest width', 'widest width'], ['h', 'Height', 'lowest height', 'tallest height'],
  ['d', 'Depth', 'shallowest depth', 'deepest depth']] as const;

test('size limits · a hundred and sixty-two parameters, six per size kind, in kind, axis, side order', () => {
  const camel = (id: string) => id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
  assert.deepEqual(SIZE_KINDS.map(kind => kind.key),
    ['wardrobe', ...cabinetUnits.map(unit => `${unit.key}Unit`), ...PIECE_PRESETS.map(preset => `${camel(preset.id)}Piece`)]);
  assert.deepEqual(SIZE_KINDS.map(kind => kind.key),
    ['wardrobe', 'baseUnit', 'upperUnit', 'tallUnit', 'chestPiece', 'sideboardPiece', 'tvUnitPiece', 'shoeCabinetPiece',
      'dressingHangingPiece', 'dressingDoublePiece', 'dressingDrawersPiece', 'dressingShoesPiece',
      'bookcasePiece', 'bookcaseCupboardPiece', 'wallShelvesPiece', 'wallCupboardPiece', 'displayCabinetPiece', 'drinksCabinetPiece',
      'deskPiece', 'storageBenchPiece', 'windowSeatPiece', 'lockersPiece', 'tallCupboardPiece', 'toyStoragePiece', 'changingUnitPiece',
      'bathroomTallPiece', 'mirrorCabinetPiece']);
  assert.deepEqual(SIZE_KINDS.map(kind => kind.name),
    ['Wardrobe', 'Base cabinet', 'Wall cabinet', 'Tall cabinet', 'Chest of drawers', 'Sideboard', 'TV unit', 'Shoe cabinet',
      'Hanging unit', 'Double hanging unit', 'Drawers and shelves', 'Shoe unit',
      'Bookcase', 'Bookcase with cupboard', 'Wall shelves', 'Wall cupboard', 'Display cabinet', 'Drinks cabinet', 'Desk with drawers',
      'Storage bench', 'Window seat', 'Lockers', 'Tall cupboard', 'Toy storage', 'Changing unit', 'Tall bathroom cabinet', 'Mirror cabinet']);
  // Platforms come from the registries: the wardrobe's constants (60: the lowest a resize allows) and each unit's sizes.
  assert.deepEqual(SIZE_KINDS[0]!.platform,
    { w: [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH], h: [60, MAX_OUTER_HEIGHT], d: [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH] });
  for (const unit of cabinetUnits) assert.deepEqual(SIZE_KINDS.find(kind => kind.unit === unit.key)!.platform, unit.sizes, unit.key);
  // A storage piece's is the wardrobe's, from as low as it is made when that is under 60 (B53), or lower where it says so.
  for (const preset of PIECE_PRESETS as readonly PiecePreset[]) assert.deepEqual(SIZE_KINDS.find(kind => kind.preset === preset.id)!.platform,
    { ...SIZE_KINDS[0]!.platform, h: [Math.min(60, preset.leastHeight ?? preset.size.h), MAX_OUTER_HEIGHT] }, preset.id);

  // B81's four dressing kinds brought six each: 48 became 72; the ready-made rooms' fifteen storage pieces six each: 162.
  assert.equal(SIZE_LIMIT_PARAMETERS.length, 162);
  const expected = SIZE_KINDS.flatMap(kind => AXES.flatMap(([axis, word, low, high]) => [
    { key: `${kind.key}Min${word}`, label: `${kind.name}: ${low}`, min: kind.platform[axis][0] * 10, max: kind.platform[axis][1] * 10, atMost: `${kind.key}Max${word}` },
    { key: `${kind.key}Max${word}`, label: `${kind.name}: ${high}`, min: kind.platform[axis][0] * 10, max: kind.platform[axis][1] * 10, atMost: undefined },
  ]));
  assert.deepEqual(SIZE_LIMIT_PARAMETERS.map(p => ({ key: p.key, label: p.label, min: p.platform.min, max: p.platform.max, atMost: p.atMost })), expected);
  for (const p of SIZE_LIMIT_PARAMETERS) {
    assert.equal(p.unit, 'mm', p.key);
    assert.equal(p.platform.step, 1, p.key);
    assert.deepEqual(p.levels, ['business', 'piece'], p.key);
    assert.equal(p.group, 'sizeLimits', p.key);
    assert.equal(p.field, false, p.key);
  }
  assert.equal(parameter('wardrobeMaxWidth').label, 'Wardrobe: widest width');
  assert.equal(parameter('baseUnitMinWidth').label, 'Base cabinet: narrowest width');
  // Registered last, after B50's fitting heights.
  assert.deepEqual(PARAMETERS.slice(-SIZE_LIMIT_PARAMETERS.length).map(p => p.key), SIZE_LIMIT_PARAMETERS.map(p => p.key));
  // Keys are literal types: a size kind's key type-checks, a fixture's does not.
  const keys = sizeLimitKeys('baseUnit');
  const literal: 'baseUnitMinWidth' = keys.w.min;
  assert.equal(literal, 'baseUnitMinWidth');
  // @ts-expect-error a sink is not a size kind
  assert.throws(() => parameter('sinkTopUnitMinWidth'), /Unknown parameter/);
});

test('size limits · a new cabinet unit in the registry brings six more', () => {
  const island: SizeKind = { key: 'islandUnit' as SizeKind['key'], name: 'Island', platform: { w: [60, 240], h: [70, 100], d: [60, 120] } };
  const generated = sizeLimitParameters(island);
  assert.deepEqual(generated.map(p => p.key), ['islandUnitMinWidth', 'islandUnitMaxWidth', 'islandUnitMinHeight', 'islandUnitMaxHeight',
    'islandUnitMinDepth', 'islandUnitMaxDepth']);
  assert.deepEqual(generated.map(p => [p.platform.min, p.platform.max]), [[600, 2400], [600, 2400], [700, 1000], [700, 1000], [600, 1200], [600, 1200]]);
});

test('size limits · each applies to its own kind only: a storage piece its own, no filler, end panel, sink, hob or shelf', () => {
  const wardrobe = createInitialDesign();
  const owners = (design: EditorDesign) => [...new Set(SIZE_LIMIT_PARAMETERS.filter(p => p.appliesTo(design, PLATFORM_STUDIO)).map(p => p.key.replace(/(Min|Max).*$/, '')))];
  assert.deepEqual(owners(wardrobe), ['wardrobe']);
  for (const preset of PIECE_PRESETS) {
    const piece = { ...wardrobe, ...preset.size, piecePreset: preset.id } as EditorDesign;
    assert.equal(sizeKindOf(PLATFORM_STUDIO, piece)?.preset, preset.id, preset.id);
    assert.deepEqual(owners(piece), [sizeKindOf(PLATFORM_STUDIO, piece)!.key], preset.id);
  }
  assert.equal(sizeKindOf(PLATFORM_STUDIO, { ...wardrobe, piecePreset: 'no-such-piece' } as never), undefined, 'an unknown preset');
  for (const unit of KITCHEN_UNIT_KEYS) {
    const design = createKitchenDesign(PLATFORM_STUDIO, unit);
    const kind = cabinetUnits.some(entry => entry.key === unit) ? [`${unit}Unit`] : [];
    assert.deepEqual(owners(design), kind, unit);
    assert.equal(SIZE_LIMIT_PARAMETERS.filter(p => p.appliesTo(design, PLATFORM_STUDIO)).length, kind.length * 6, unit);
  }
});

test('size limits · fallbacks are the platform ends, a wardrobe\'s lowest height what its resize allows', () => {
  const wardrobe = createInitialDesign();
  assert.deepEqual(['wardrobeMinWidth', 'wardrobeMaxWidth', 'wardrobeMinHeight', 'wardrobeMaxHeight', 'wardrobeMinDepth', 'wardrobeMaxDepth']
    .map(key => param(PLATFORM_STUDIO, wardrobe, key as ParameterKey)), [200, 6000, 1800, 3000, 150, 900]);
  assert.equal(param(PLATFORM_STUDIO, { ...wardrobe, h: 150 }, 'wardrobeMinHeight'), 600);
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.deepEqual(Object.values(sizeLimitKeys('baseUnit')).flatMap(({ min, max }) => [param(PLATFORM_STUDIO, base, min), param(PLATFORM_STUDIO, base, max)]), [150, 1500, 700, 1100, 300, 800]);
  // The pair rule: a minimum may not rise above the piece's maximum, a maximum may not fall below its minimum.
  const narrowed = withLimits(base, { kind: 'baseUnit', w: { min: 300, max: 900 } });
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, narrowed, 'baseUnitMinWidth'), { min: 150, max: 900 });
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, narrowed, 'baseUnitMaxWidth'), { min: 300, max: 1500 });
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, base, 'baseUnitMinWidth'), { min: 150, max: 1500 });
});

test('size limits · assign refuses outside the range and a limit the piece does not fit, and keeps the rest', () => {
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base'), before = structuredClone(base);
  const run = (key: ParameterKey, d: EditorDesign, value: number) => {
    let reason: ParameterAssignRejectReason | undefined, message = '';
    const updated = parameter(key).assign!(d, value, PLATFORM_STUDIO, { onReject: (r, m) => { reason = r; message = m; } });
    return { updated, reason, message };
  };
  assert.equal(run('baseUnitMinWidth', base, 100).reason, 'outside-range');
  assert.equal(run('baseUnitMaxWidth', base, 1600).reason, 'outside-range');
  const tooWide = run('baseUnitMinWidth', base, 700);
  assert.equal(tooWide.updated, null);
  assert.equal(tooWide.reason, 'does-not-fit');
  assert.match(tooWide.message, /600 mm outside 700–1500 mm/);
  assert.equal(run('baseUnitMaxWidth', base, 500).reason, 'does-not-fit');
  const min = run('baseUnitMinWidth', base, 300).updated!;
  const both = run('baseUnitMaxWidth', min, 900).updated!;
  const depth = run('baseUnitMaxDepth', both, 600).updated!;
  assert.deepEqual(depth.construction?.sizeLimitsMm, { kind: 'baseUnit', w: { min: 300, max: 900 }, d: { max: 600 } });
  // The pair rule holds in assign too.
  assert.equal(run('baseUnitMaxWidth', both, 250).reason, 'outside-range');
  assert.deepEqual(base, before);
  // Another kind's record is replaced, not merged: a wall unit never keeps a base unit's limits.
  const wall = withLimits(createKitchenDesign(PLATFORM_STUDIO, 'upper'), { kind: 'baseUnit', w: { min: 300 } });
  assert.deepEqual(run('upperUnitMaxWidth', wall, 1200).updated!.construction?.sizeLimitsMm, { kind: 'upperUnit', w: { max: 1200 } });
  assert.equal(run('wardrobeMaxWidth', base, 3000).updated, null);
});

test('size limits · the leaf narrows, never widens, and ignores a record of another kind or outside the platform', () => {
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base');
  const range = { w: [15, 150], h: [70, 100], d: [30, 80] } as const;
  assert.deepEqual(narrowSizes(PLATFORM_STUDIO, base, range), range);
  assert.deepEqual(narrowSizes(PLATFORM_STUDIO, withLimits(base, { kind: 'baseUnit', w: { min: 300, max: 900 } }), range), { w: [30, 90], h: [70, 100], d: [30, 80] });
  // Never wider: a range already narrower than the saved one keeps its own end.
  assert.deepEqual(narrowSizes(PLATFORM_STUDIO, withLimits(base, { kind: 'baseUnit', w: { min: 300, max: 900 } }), { ...range, w: [40, 60] }).w, [40, 60]);
  // A narrowed min past the range's max keeps the range's own.
  assert.deepEqual(narrowSizes(PLATFORM_STUDIO, withLimits(base, { kind: 'baseUnit', w: { min: 900 } }), { ...range, w: [15, 60] }).w, [15, 60]);
  // A record of another kind is ignored: a base unit's limits on a wall unit, a wardrobe's on a chest.
  const wall = withLimits(createKitchenDesign(PLATFORM_STUDIO, 'upper'), { kind: 'baseUnit', w: { min: 300, max: 900 } });
  assert.equal(savedSizeLimitMm(PLATFORM_STUDIO, wall, 'w', 'min'), undefined);
  assert.deepEqual(narrowSizes(PLATFORM_STUDIO, wall, { w: [30, 150], h: [35, 130], d: [25, 70] }).w, [30, 150]);
  const chest = withLimits({ ...createInitialDesign(), piecePreset: PIECE_PRESETS[0]!.id } as EditorDesign, { kind: 'wardrobe', w: { max: 3000 } });
  assert.equal(savedSizeLimitMm(PLATFORM_STUDIO, chest, 'w', 'max'), undefined);
  // A value outside the kind's platform is ignored.
  assert.equal(savedSizeLimitMm(PLATFORM_STUDIO, withLimits(base, { kind: 'baseUnit', w: { max: 1600 } }), 'w', 'max'), undefined);
  assert.equal(savedSizeLimitMm(PLATFORM_STUDIO, withLimits(base, { kind: 'baseUnit', w: { min: 100 } }), 'w', 'min'), undefined);
  assert.equal(savedSizeLimitMm(PLATFORM_STUDIO, withLimits(base, { kind: 'baseUnit', w: { max: 900 } }), 'w', 'max'), 900);
});

test('size limits · a default for any new piece of the kind: a wall unit\'s limit takes defaults.kitchen', () => {
  const kitchen = FURNITURE.find(module => module.key === 'kitchen')!;
  assert.deepEqual(kitchen.newDesigns(PLATFORM_STUDIO).map(design => design.unit), KITCHEN_UNIT_KEYS);
  assert.deepEqual(FURNITURE.find(module => module.key === 'wardrobe')!.newDesigns(PLATFORM_STUDIO).map(design => [design.w, design.piecePreset]),
    [[createInitialDesign().w, undefined], ...PIECE_PRESETS.map(preset => [preset.size.w, preset.id])]);
  assert.deepEqual(checkParameterChoice(parameter('upperUnitMaxWidth'), { defaults: { kitchen: 1200 } }, PLATFORM_STUDIO), []);
  assert.deepEqual(checkParameterChoice(parameter('wardrobeMaxWidth'), { defaults: { kitchen: 3000 } }, PLATFORM_STUDIO),
    [{ path: 'defaults.kitchen', message: 'this parameter does not apply to this kind' }]);
  assert.deepEqual(checkParameterChoice(parameter('tallUnitMinHeight'), { min: 2000, max: 2700 }, PLATFORM_STUDIO),
    [{ path: 'defaults.kitchen', message: 'needs a default: a new kitchen starts at 1500 mm, outside the business range' }]);
  const resolved = resolveCatalog(completeProfile({ parameters: { upperUnitMaxWidth: { defaults: { kitchen: 1200 } } } }) as never, { business: 'probe' });
  assert.ok(resolved.ok, JSON.stringify(!resolved.ok && resolved.problems));
  // The stamp writes it on a new wall unit only.
  assert.deepEqual(stampNewPiece(withStamp(PLATFORM_STUDIO, resolved.catalog), createKitchenDesign(PLATFORM_STUDIO, 'upper')).design.construction?.sizeLimitsMm, { kind: 'upperUnit', w: { max: 1200 } });
  assert.equal(stampNewPiece(withStamp(PLATFORM_STUDIO, resolved.catalog), createKitchenDesign(PLATFORM_STUDIO, 'base')).design.construction?.sizeLimitsMm, undefined);
});

test('size limits · stamping skips a limit the new piece does not fit, and always stamps a pair inside the range', () => {
  // The profiles offer presets inside their limits (a corner unit, 100 cm, or a plain base unit), as the catalog asks, and
  // the base preset a kitchen starts from (B23).
  const resolve = (parameters: Record<string, unknown>, allow: readonly string[]) => {
    const result = resolveCatalog(completeProfile({ parameters, collections: { 'kitchen-presets': { allow } } }) as never, { business: 'probe' });
    assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
    return result.catalog;
  };
  // B51: a minimum above where a new base unit starts is refused by the catalog, so the stamp never meets it there...
  const refused = resolveCatalog(completeProfile({ parameters: { baseUnitMinWidth: { defaults: { kitchen: 700 } } },
    collections: { 'kitchen-presets': { allow: ['base', 'corner'] } } }) as never, { business: 'probe' });
  // B91: the profile states the 60 cm start, which its own limit refuses.
  assert.deepEqual(!refused.ok && refused.problems, [{
    path: 'parameters.baseUnitDefaultWidth.defaults.kitchen',
    message: '60 cm is outside Base cabinet widths 70–150 cm (parameters.baseUnitMinWidth): a new one would not fit its own limits',
  }]);
  // ...but it still skips a limit a piece does not fit: a 50 cm unit under a 60 cm minimum.
  const narrow = furnitureModule(createKitchenDesign(PLATFORM_STUDIO, 'base')).startAt(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, 'base'), { w: 50 })!;
  const skippedMin = stampNewPiece(withStamp(PLATFORM_STUDIO, resolve({ baseUnitMinWidth: { defaults: { kitchen: 600 } } }, ['base', 'corner'])), narrow);
  assert.deepEqual(skippedMin.skipped, [{ key: 'baseUnitMinWidth', value: 600, reason: 'does-not-fit' }]);
  assert.equal(skippedMin.design.construction?.sizeLimitsMm, undefined);
  for (const [min, max] of [[300, 900], [600, 600], [150, 1500], [500, 700]] as const) {
    const catalog = resolve({ baseUnitMinWidth: { defaults: { kitchen: min } }, baseUnitMaxWidth: { defaults: { kitchen: max } } }, ['base']);
    const { design, skipped } = stampNewPiece(withStamp(PLATFORM_STUDIO, catalog), createKitchenDesign(PLATFORM_STUDIO, 'base'));
    assert.deepEqual(skipped, [], `${min}–${max}`);
    // D3: each is written only where the new piece would not already read it (150–1500 is the platform's own).
    assert.deepEqual([param(PLATFORM_STUDIO, design, 'baseUnitMinWidth'), param(PLATFORM_STUDIO, design, 'baseUnitMaxWidth')], [min, max], `${min}–${max}`);
  }
  const index = (key: string) => PARAMETERS.findIndex(p => p.key === key);
  for (const kind of SIZE_KINDS) for (const { min, max } of Object.values(sizeLimitKeys(kind.key))) assert.ok(index(min) < index(max), min);
});

test('size limits · the saved record round-trips; a file without one re-saves byte for byte; a reversed pair is refused', () => {
  const design = withLimits(createKitchenDesign(PLATFORM_STUDIO, 'base'), { d: { max: 600 }, w: { max: 900, min: 300 }, kind: 'baseUnit' });
  assert.equal(JSON.stringify(constructionOf(design).sizeLimitsMm), '{"kind":"baseUnit","w":{"min":300,"max":900},"d":{"max":600}}');
  const text = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf({ ...design, construction: constructionOf(design) }));
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(text)), text);
  assert.equal(JSON.stringify(JSON.parse(text).wardrobes[0].construction.sizeLimitsMm), '{"kind":"baseUnit","w":{"min":300,"max":900},"d":{"max":600}}');
  for (const plainDesign of [createInitialDesign(), createKitchenDesign(PLATFORM_STUDIO, 'base')]) {
    const plain = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf(plainDesign));
    assert.ok(!plain.includes('sizeLimitsMm'));
    assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(plain)), plain);
  }
  const edit = (limits: unknown) => {
    const doc = JSON.parse(text);
    doc.wardrobes[0].construction.sizeLimitsMm = limits;
    return doc;
  };
  assert.doesNotThrow(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ kind: 'baseUnit', h: { min: 800 } })));
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ kind: 'baseUnit', w: { min: 900, max: 300 } })), 'min above max');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ kind: '', w: { min: 300 } })), 'no kind');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ w: { min: 300 } })), 'no kind');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ kind: 'baseUnit', w: { min: 300.5 } })), 'not whole mm');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ kind: 'baseUnit', w: { min: 0 } })), 'not positive');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ kind: 'baseUnit', w: { least: 300 } })), 'an unknown side');
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(edit({ kind: 'baseUnit', x: { min: 300 } })), 'an unknown axis');
  // The domain keeps only what the codec accepts, and never writes into the record it was given.
  const given = { kind: 'baseUnit', w: { min: 900, max: 300 }, h: { min: 800 } };
  assert.deepEqual(constructionOf({ construction: { sizeLimitsMm: given } as never }).sizeLimitsMm, { kind: 'baseUnit', h: { min: 800 } });
  assert.deepEqual(given, { kind: 'baseUnit', w: { min: 900, max: 300 }, h: { min: 800 } });
  assert.equal(constructionOf({ construction: { sizeLimitsMm: { kind: 'baseUnit', w: { min: 900, max: 300 } } } as never }).sizeLimitsMm, undefined);
  assert.equal(constructionOf({ construction: { sizeLimitsMm: { kind: ' ', w: { min: 300 } } } as never }).sizeLimitsMm, undefined);
});

test('size limits · the modules narrow today\'s ranges by the saved limits; with none, every range is today\'s', () => {
  const sizes = (design: EditorDesign) => {
    const { w, h, d } = furnitureModule(design).sizes(PLATFORM_STUDIO, design);
    return { w, h, d };
  };
  // The public app: the table under "What exists today".
  assert.deepEqual(sizes(createInitialDesign()), { w: [20, 600], h: [180, 300], d: [15, 90] });
  assert.deepEqual(sizes(createKitchenDesign(PLATFORM_STUDIO, 'base')), { w: [15, 150], h: [70, 110], d: [30, 80] });
  assert.deepEqual(sizes(createKitchenDesign(PLATFORM_STUDIO, 'upper')), { w: [30, 150], h: [35, 130], d: [25, 70] });
  assert.deepEqual(sizes(createKitchenDesign(PLATFORM_STUDIO, 'tall')), { w: [30, 100], h: [150, 270], d: [30, 80] });
  for (const preset of KITCHEN_PRESETS) {
    const design = createKitchenDesign(PLATFORM_STUDIO, preset.unit, preset.key);
    assert.deepEqual(sizes(design), isCoverUnit(design) ? { ...kitchenUnit(preset.unit).sizes, w: [5, kitchenUnit(preset.unit).sizes.w[1]] }
      : kitchenUnit(preset.unit).sizes, preset.key);
  }
  // With a saved record, its own kind narrows; the other axes stay.
  const base = withLimits(createKitchenDesign(PLATFORM_STUDIO, 'base'), { kind: 'baseUnit', w: { min: 300, max: 900 }, d: { max: 600 } });
  assert.deepEqual(sizes(base), { w: [30, 90], h: [70, 110], d: [30, 60] });
  const wardrobe = withLimits(createInitialDesign(), { kind: 'wardrobe', w: { max: 3000 }, h: { max: 2600 } });
  assert.deepEqual(sizes(wardrobe), { w: [20, 300], h: [180, 260], d: [15, 90] });
  // A saved lowest height under the resize's own minimum never widens it.
  assert.deepEqual(sizes(withLimits(createInitialDesign(), { kind: 'wardrobe', h: { min: 600 } })).h, [180, 300]);
  // A cover unit keeps its 5 cm and takes the saved widest width.
  const cover = createKitchenCover(PLATFORM_STUDIO, base, 10);
  assert.ok(isCoverUnit(cover));
  assert.deepEqual(sizes(cover).w, [5, 90]);
  assert.deepEqual(sizes(createKitchenCover(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, 'base'), 10)).w, [5, 150]);
  // A storage piece keeps today's limits under a wardrobe record.
  const chest = withLimits({ ...createInitialDesign(), ...PIECE_PRESETS[0]!.size, piecePreset: PIECE_PRESETS[0]!.id } as EditorDesign,
    { kind: 'wardrobe', w: { max: 3000 }, h: { max: 2600 } });
  assert.deepEqual(sizes(chest).w, [20, 600]);
  assert.equal(sizes(chest).h[1], 300);
});

test('size limits · a profile that offers a kitchen preset outside its own limits is refused', () => {
  const resolve = (parameters: Record<string, unknown>, presets?: readonly string[]) => resolveCatalog(completeProfile({ parameters, ...(presets ? { collections: { 'kitchen-presets': { allow: presets } } } : {}),
  }) as never, { business: 'probe' });
  const limits = { baseUnitMinWidth: { defaults: { kitchen: 300 } }, baseUnitMaxWidth: { defaults: { kitchen: 900 } } };
  // Every preset is offered by default: the corner unit (100 cm) is outside a 90 cm base maximum.
  const all = resolve(limits);
  assert.equal(all.ok, false);
  assert.deepEqual(!all.ok && all.problems, [{
    path: 'collections.kitchen-presets',
    message: 'offers Corner pull-out at 100 cm wide, outside Base cabinet widths 30–90 cm (parameters.baseUnitMaxWidth): leave it out or widen the limit',
  }]);
  assert.ok(resolve(limits, ['base', 'drawers', 'cargo', 'upper', 'tall']).ok);
  // The preset's own size, else its unit's; each axis; the minimum too; other units' presets are not held to base limits.
  const tight = resolve({ baseUnitMinWidth: { defaults: { kitchen: 400 } }, upperUnitMaxHeight: { defaults: { kitchen: 450 } } },
    ['base', 'cargo', 'lift', 'microwave', 'tall', 'cargo-tall']);
  // B51: the wall unit's own start (70 cm) is reported once, by the starting-size check, whatever presets are offered.
  assert.deepEqual(!tight.ok && tight.problems.map(problem => problem.message), [
    '70 cm is outside Wall cabinet heights 35–45 cm (parameters.upperUnitMaxHeight): a new one would not fit its own limits',
    'offers Microwave wall unit at 48 cm high, outside Wall cabinet heights 35–45 cm (parameters.upperUnitMaxHeight): leave it out or widen the limit',
    'offers Cargo pull-out at 30 cm wide, outside Base cabinet widths 40–150 cm (parameters.baseUnitMinWidth): leave it out or widen the limit',
  ]);
  // A fixture or an installation has no size kind: a sink is never checked.
  assert.ok(resolve({ baseUnitMaxWidth: { defaults: { kitchen: 900 } } }, ['sink-top', 'filler', 'base']).ok);
  // The public app's catalog resolves.
  assert.ok(resolve({}).ok);
});

test('size limits · the public app fills an 80 cm base unit to 110 cm between walls 110 cm apart', () => {
  const unit: EditorCabinet = { id: 1, name: 'Base', x: 0, y: 0, z: 29.5, angle: 0,
    state: { ...createKitchenDesign(PLATFORM_STUDIO, 'base'), w: 80 }, chosen: nothingChosen() };
  const scene: EditorScene = { wardrobes: [unit], activeWardrobe: 1, nextWardrobeId: 2, studio: rectangleStudio(110, 200) };
  const commands = createSceneCommands(() => scene, { studioCtx: platformPort });
  assert.equal(commands.fillableSpace(), 30);
  assert.equal(commands.fillSpace(), true);
  assert.equal(unit.state.w, 110);
});

test('size limits · a storage piece is placed as itself, never held to the wardrobe limits', () => {
  const resolved = resolveCatalog(completeProfile({ parameters: { wardrobeMinWidth: { defaults: { wardrobe: 1000 } } } }) as never, { business: 'probe' });
  assert.ok(resolved.ok);
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: platformPort, 
    report: message => said.push(message), initialDesign: preset => ({ ...createEditorState(platformPort, preset), ...stampNewPiece(withStamp(PLATFORM_STUDIO, resolved.catalog), createEditorState(platformPort, preset)).design }),
  });
  // Before B15, an 80 cm chest was checked against the stamped wardrobe's 100 cm narrowest width and refused. Since B53
  // it is a chest before it is stamped, so the wardrobe's limits are never stamped on it.
  const chest = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'));
  assert.ok(chest, said.join(' '));
  assert.equal(chest.state.w, 80);
  assert.deepEqual(furnitureModule(chest.state).sizes(PLATFORM_STUDIO, chest.state).w, [20, 600]);
  // A wardrobe is held to it.
  assert.equal(commands.addCabinet(false, 'regular', undefined, { w: 80 }), null);
});
