import { pieceNumberField } from '../../src/furniture/domain/construction/parameter-limits';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import { doorThickness } from '../../src/furniture/domain/wardrobe/door-fit';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PARAMETERS, parameter, param, parameterRange, applies } from '../../src/furniture/domain/construction/parameters';
import { defineParameter, fromMillimetres, parameterRegistry, toMillimetres } from '../../src/furniture/domain/construction/parameter-registry';
import { pieceConstruction, pieceConstructionFor } from '../../src/setup/domain/construction/piece-construction';
import { numberField } from '../../src/catalogue/domain/construction/field-descriptors';
import { parameterSchema } from '../../src/saving/infrastructure/serialization/parameter-schema';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { hangsItsFront } from '../../src/furniture/domain/kitchen/fitting-fronts';
import { isLegacyKitchenUnit } from '../../src/furniture/domain/kitchen/kitchen-migration';
import { sidePanelThickness } from '../../src/furniture/domain/kitchen/panel-values';
import type { ProjectDocument } from '../../src/design/domain/project/project';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { KITCHEN_UNIT_KEYS } from '../../src/design/domain/kitchen/kitchen-units';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { wardrobeShelfThickness } from '../../src/furniture/domain/wardrobe/carcass';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { FITTING_HEIGHT_PARAMETERS } from '../../src/furniture/domain/construction/fitting-size-parameters';
import { SIZE_LIMIT_PARAMETERS } from '../../src/furniture/domain/size-limit-parameters';
import { STARTING_PARAMETERS } from '../../src/furniture/domain/starting-size-parameters';
import { CODEC_CASES, editorState, parameterDesigns } from '../fixtures/parameter-designs';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/**
 * The parameter registry. `parameter-baseline.json` and `parameter-saved.json` were recorded
 * from the readers and the codec as they were before the registry existed; they are never re-recorded.
 */
type Entry = { value: number; range: { min: number; max: number }; visible: boolean | null };
const baseline = JSON.parse(readFileSync('tests/fixtures/parameter-baseline.json', 'utf8')) as Record<string, Record<string, Entry> & { parts?: Record<string, number> }>;
const savedBaseline = JSON.parse(readFileSync('tests/fixtures/parameter-saved.json', 'utf8')) as { saved: Record<string, string>; cases: Record<string, unknown> };
const designs = parameterDesigns();
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);
const documentOf = (d: EditorDesign) => sceneToProject(createProject('p', 'Parameters'), { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: editorState(d), chosen: nothingChosen() }] });

/** How high a hood hangs over each kind of hob: a business's only, as the starting values are. */
const HOODS = ['inductionHoodGap', 'ceramicHoodGap', 'gasHoodGap'] as const;
test('parameters · the registry holds the forty-one settings, the generated fitting heights, starting values and size limits, once each, in a stable order', () => {
  const heights = FITTING_HEIGHT_PARAMETERS.map(p => p.key), sizes = SIZE_LIMIT_PARAMETERS.map(p => p.key);
  const starting = STARTING_PARAMETERS.map(p => p.key);
  // C4 merged the cutlery and pan drawers into the drawer and the niche into the shelf: two heights each fewer, 34; the
  // Shelves (cupboard) taken out of the code, two fewer: 32; the shoe pull-out's two: 34; the waste bins' two: 36.
  assert.equal(heights.length, 36);
  // The ready-made rooms' fifteen storage pieces: six size limits and three starting sizes each, and four hanging heights.
  assert.equal(sizes.length, 162);
  // The wine cooler's width and the bar-height cabinet's height: 100.
  assert.equal(starting.length, 100);
  // B53's storage kinds bring nine each: 155; B16's stock sheet four more: 159; B81's four dressing kinds nine each: 195; C4's three merged kinds two heights each fewer: 189; C5's two hanging heights: 191; the Shelves' two heights gone: 189; rounded corners' seven: 196; the shoe pull-out's two heights: 198; the ready-made rooms' fifteen storage pieces nine each and four hanging heights: 337; the wine cooler's width and the bar-height cabinet's height: 339; the edgebander's pre-mill: 340; the rail top's rail depth: 341; how high a hood hangs over each of three kinds of hob: 344; the filler strips' two widths and what is cut away on site: 347; a top's own thickness, its two reaches and its edge's two numbers: 352; the waste bins' two heights: 354 in all.
  assert.equal(PARAMETERS.length, 354);
  assert.deepEqual(PARAMETERS.map(p => p.key), ['plinthHeight', 'plinthSetback', 'cornerStrip', 'leftPanelThickness', 'rightPanelThickness', 'endPanelThickness',
    'endPanelDefaultThickness', 'frontThickness', 'worktopThickness', 'worktopOverhang', 'ventilationWidth', 'ventilationHeight',
    'ventGrilleWidth', 'ventGrilleHeight', 'fridgeSplit', 'carcassThickness', 'shelfThickness', 'drawerThickness',
    'backThickness', 'backGrooveLip', 'partitionSetback', 'fittingSetback',
    'frontReveal', 'innerFrontGap', 'innerFrontReveal', 'innerFrontSideGap', 'handleHeight',
    'railDrop', 'minHangingDepth', 'kitchenShelfBackGap', 'kitchenShelfFrontInset', 'kitchenShelfSideGap',
    'stockLength', 'stockWidth', 'sawKerf', 'stockTrim', 'edgePreMill', 'contourLeastRadius', 'cornerRadius', 'kerfWidth', 'kerfSkin', 'kerfLeastRadius', 'laminateLayer', 'laminateLeastRadius', 'topRailDepth', ...HOODS, 'wallStripSide', 'wallStripTop', 'wallStripOver', 'topThickness', 'topFrontReach', 'topSideReach', 'topEdgeRadius', 'topSlantEdge', ...heights, ...starting, ...sizes]);
  assert.equal(parameter('plinthHeight').key, 'plinthHeight');
  assert.throws(() => parameter('nothing' as never), /Unknown parameter/);
  assert.throws(() => parameterRegistry([PARAMETERS[0], PARAMETERS[0]] as const), /share a key/);
  const business = ['plinthHeight', 'plinthSetback', 'cornerStrip', 'endPanelDefaultThickness', 'frontThickness', 'worktopThickness', 'worktopOverhang', 'ventGrilleWidth', 'ventGrilleHeight', 'carcassThickness', 'shelfThickness', 'drawerThickness',
    'backThickness', 'backGrooveLip', 'partitionSetback', 'fittingSetback',
    'frontReveal', 'innerFrontGap', 'innerFrontReveal', 'innerFrontSideGap', 'handleHeight',
    'railDrop', 'minHangingDepth', 'kitchenShelfBackGap', 'kitchenShelfFrontInset', 'kitchenShelfSideGap',
    'stockLength', 'stockWidth', 'sawKerf', 'stockTrim', 'edgePreMill', 'contourLeastRadius', 'cornerRadius', 'kerfWidth', 'kerfSkin', 'kerfLeastRadius', 'laminateLayer', 'laminateLeastRadius', 'topRailDepth', 'wallStripOver', 'topThickness', 'topFrontReach', 'topSideReach', 'topEdgeRadius', 'topSlantEdge', ...heights, ...sizes];
  // B51's starting values are a business's only: a piece never sets them. Nor does it set the usual width of a filler strip
  // (it saves the gap its own strip closes).
  for (const p of PARAMETERS) {
    const levels = [...starting as readonly string[], ...HOODS, 'wallStripSide', 'wallStripTop'].includes(p.key) ? ['business']
      : [...(business.includes(p.key) ? ['business'] : []), 'piece', ...(p.key === 'shelfThickness' ? ['part'] : [])];
    assert.deepEqual(p.levels, levels, p.key);
  }
});

test('parameters · every entry is sound', () => {
  const pieces: [string, EditorDesign][] = [
    ...KITCHEN_UNIT_KEYS.map(u => ['unit ' + u, createKitchenDesign(PLATFORM_STUDIO, u)] as [string, EditorDesign]),
    ...PIECE_PRESETS.map(p => ['preset ' + p.id, { ...createEditorState(platformPort), ...p.size, piecePreset: p.id } as EditorDesign] as [string, EditorDesign]),
    ['wardrobe', createEditorState(platformPort)],
  ];
  for (const p of PARAMETERS) {
    assert.ok(p.label.trim(), `${p.key}: a label`);
    assert.ok(p.unit === 'cm' || p.unit === 'mm', `${p.key}: a unit`);
    assert.ok(p.platform.min < p.platform.max, `${p.key}: min below max`);
    const steps = (p.platform.max - p.platform.min) / p.platform.step;
    assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, `${p.key}: its step divides the range`);
    assert.ok(p.levels.length > 0, `${p.key}: a level`);
    for (const [name, design] of pieces) {
      if (!p.appliesTo(design, PLATFORM_STUDIO)) continue;
      const value = param(PLATFORM_STUDIO, design, p.key);
      assert.ok(value >= p.platform.min - 1e-9 && value <= p.platform.max + 1e-9, `${p.key} on ${name}: fallback ${value} is inside ${p.platform.min}–${p.platform.max}`);
      const range = parameterRange(PLATFORM_STUDIO, design, p.key);
      assert.ok(range.min >= p.platform.min && range.max <= p.platform.max, `${p.key} on ${name}: the piece's range stays inside the platform's`);
    }
  }
  // B11 made plinthHeight shared by every floor-standing piece, and B13 frontThickness every piece with fronts; a wardrobe
  // has no other kitchen setting.
  assert.deepEqual(PARAMETERS.filter(p => applies(PLATFORM_STUDIO, createEditorState(platformPort), p.key) && p.field && p.measure === 'length').map(p => p.key), ['plinthHeight', 'frontThickness'],
    'of the kitchen Size panel\'s fields, a wardrobe has only its plinth and fronts');
});

test('parameters · millimetres convert both ways', () => {
  assert.equal(toMillimetres(1.8, 'cm'), 18); assert.equal(toMillimetres(30, 'mm'), 30);
  assert.equal(fromMillimetres(38, 'cm'), 3.8); assert.equal(fromMillimetres(30, 'mm'), 30);
  for (const cm of [.4, 1.8, 3.8, 12.5]) near(fromMillimetres(toMillimetres(cm, 'cm'), 'cm'), cm, 'round trip');
});

test('parameters · values, visibility and non-hardware ranges match the pre-registry baseline', () => {
  assert.deepEqual(Object.keys(baseline).sort(), Object.keys(designs).sort(), 'the same designs');
  for (const [name, design] of Object.entries(designs)) {
    for (const p of PARAMETERS) {
      const was = baseline[name]![p.key];
      if (!was) continue;
      // B08 extended carcassThickness and shelfThickness to kitchen cabinets (including kitchen:stray-board-stock).
      const kitchenBoard = design.product === 'kitchen' && (p.key === 'carcassThickness' || p.key === 'shelfThickness');
      // B11 extended plinthHeight to wardrobes and storage pieces: the value is the same 8 cm, the range and field are new.
      // B13 extended frontThickness to wardrobes and storage pieces in the same way.
      const piecePlinth = design.product !== 'kitchen' && (p.key === 'plinthHeight' || p.key === 'frontThickness');
      if (design.product !== 'kitchen' && p.key === 'frontThickness') {
        // Before B13 a wardrobe's value was the kitchen fallback, which nothing read; it is now the doors' own thickness.
        near(param(PLATFORM_STUDIO, design, p.key), doorThickness(PLATFORM_STUDIO, design), `${name} · ${p.key} value is the doors' thickness`);
      } else if (kitchenBoard && name === 'kitchen:stray-board-stock') {
        near(param(PLATFORM_STUDIO, design, p.key), 30, `${name} · ${p.key} value`);
      } else if (p.key === 'shelfThickness' && name === 'kitchen:no-materials') {
        near(param(PLATFORM_STUDIO, design, p.key), 16, `${name} · ${p.key} value`);
      } else {
        near(param(PLATFORM_STUDIO, design, p.key), was.value, `${name} · ${p.key} value`);
      }
      if (!p.boards && !piecePlinth) {
        const range = parameterRange(PLATFORM_STUDIO, design, p.key);
        near(range.min, was.range.min, `${name} · ${p.key} range min`);
        near(range.max, was.range.max, `${name} · ${p.key} range max`);
      }
      if (was.visible === null) assert.equal(p.field, false, `${p.key}: no field was shown`);
      else if (!kitchenBoard && !piecePlinth) assert.equal(applies(PLATFORM_STUDIO, design, p.key), was.visible, `${name} · ${p.key} visibility`);
    }
    for (const [part, mm] of Object.entries(baseline[name]!.parts ?? {})) {
      const item = design.secs.flat()[Number(part.replace('item', ''))];
      if (part.startsWith('item')) near(Math.round(wardrobeShelfThickness(PLATFORM_STUDIO, design, item) * 10), mm, `${name} · ${part}`);
    }
  }
});

test('parameters · the Size panel offers the same nine fields, and the old "both sides" panel has none', () => {
  // The kitchen Size panel's own filter (kitchen-construction-fields.ts): the length fields; the stock rows are the wardrobe's.
  const fields = PARAMETERS.filter(p => p.field && p.measure === 'length');
  assert.deepEqual(fields.map(p => p.label), ['Plinth height', 'Corner allowance', 'Left panel', 'Right panel', 'Front thickness', 'Worktop thickness',
    'Vent grille width', 'Vent grille height', 'Lower fridge door height']);
  assert.equal(parameter('endPanelThickness').field, false);
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.deepEqual(numberField(parameter('frontThickness')), { kind: 'number', key: 'frontThickness', label: 'Front thickness', unit: 'cm', min: .4, max: 5, step: .1, help: parameter('frontThickness').help, measure: 'length' });
  assert.equal(pieceNumberField(PLATFORM_STUDIO, parameter('plinthHeight'), base).max, parameterRange(PLATFORM_STUDIO, base, 'plinthHeight').max);
});

test('parameters · a wardrobe saved at 30 mm opens at 30 mm, with the stock and shelf fields limited to 25 mm', () => {
  const wardrobe = designs['wardrobe:stock-30']!;
  assert.equal(param(PLATFORM_STUDIO, wardrobe, 'carcassThickness'), 30);
  assert.equal(parameterRange(PLATFORM_STUDIO, wardrobe, 'carcassThickness').max, 25);
  assert.equal(parameter('carcassThickness').platform.max, 40);
  assert.equal(parameterRange(PLATFORM_STUDIO, wardrobe, 'shelfThickness').max, 25);
  assert.equal(param(PLATFORM_STUDIO, designs['wardrobe:shelf-25-stock-22']!, 'shelfThickness'), 25);
  assert.equal(param(PLATFORM_STUDIO, designs['wardrobe:shelf-18-stock-30']!, 'shelfThickness'), 18, 'an explicit shelf thickness can differ from the stock');
});

test('pieceConstruction · every applicable value, frozen, read fresh after an in-place change', () => {
  for (const [name, design] of Object.entries(designs)) {
    const built = pieceConstruction(PLATFORM_STUDIO, design);
    assert.ok(Object.isFrozen(built), name);
    const applicable = PARAMETERS.filter(p => applies(PLATFORM_STUDIO, design, p.key)).map(p => p.key);
    assert.deepEqual(Object.keys(built), applicable, `${name}: exactly the applicable settings`);
    for (const key of applicable) assert.equal(built[key], param(PLATFORM_STUDIO, design, key), `${name} · ${key}`);
  }
  const state = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.equal(pieceConstruction(PLATFORM_STUDIO, state).plinthHeight, 8);
  state.plinthHeight = 12; state.w = 90;
  assert.equal(pieceConstruction(PLATFORM_STUDIO, state).plinthHeight, 12, 'a change in place shows in the next call');
  const stock = createEditorState(platformPort);
  assert.equal(pieceConstruction(PLATFORM_STUDIO, stock).carcassThickness, 18);
  stock.construction = { joints: 'confirmat', back: 'nailed', panelThicknessMm: 24 };
  assert.equal(pieceConstruction(PLATFORM_STUDIO, stock).carcassThickness, 24);
  assert.equal(pieceConstruction(PLATFORM_STUDIO, stock).shelfThickness, 24);
});

test('saved designs · written byte for byte as before, and reopened and written again unchanged', () => {
  for (const [name, design] of Object.entries(designs)) {
    const was = savedBaseline.saved[name];
    let asSaved: string;
    try { asSaved = JSON.stringify(createProjectCodec({ studioCtx: platformStudio() }).validateProject(withoutC2(documentOf(design))), null, 2); } catch { assert.equal(was, 'rejected', `${name}: the file was accepted before`); continue; }
    // The file as it was written before C2 (checked, not migrated): unchanged.
    assert.equal(createHash('sha256').update(asSaved).digest('hex'), was, `${name}: the saved file changed`);
    // Written now: the same file, but for a kitchen with a fitting's hung front (C2), which is read and written in the new
    // form: its hung fronts' openings with their type and hinge side, and, saved before units hung doors, its doors hung
    // (kitchen-migration.ts).
    const text = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf(design)), read = JSON.parse(text) as ProjectDocument;
    if (design.secs.some(sec => sec.some(it => hangsItsFront(it.k)))) assert.notEqual(text, asSaved, `${name}: read in the new form`);
    else if (read.wardrobes[0]!.endPanelSides && !(JSON.parse(asSaved) as ProjectDocument).wardrobes[0]!.endPanelSides) {
      // A unit saved before units hung doors is read through the editor (project-migrations.ts), which writes the sides its
      // end panels stand on (rememberEndPanels): the same panels, as thick as they were.
      assert.ok(isLegacyKitchenUnit(design), `${name}: saved before units hung doors`);
      const { endPanelSides, ...piece } = read.wardrobes[0]!;
      assert.deepEqual(endPanelSides, ([-1, 1] as const).filter(side => sidePanelThickness(PLATFORM_STUDIO, design, side) > 0), `${name}: the sides with a panel`);
      for (const side of [-1, 1] as const) assert.equal(sidePanelThickness(PLATFORM_STUDIO, { ...design, endPanelSides }, side), sidePanelThickness(PLATFORM_STUDIO, design, side), `${name}: the panel at ${side}`);
      assert.equal(JSON.stringify({ ...read, wardrobes: [piece] }, null, 2), asSaved, `${name}: written as before but for those sides`);
    } else assert.equal(text, asSaved, `${name}: written byte for byte as before`);
    assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(text)), text, `${name}: a reopened file is written the same`);
    // Opened in the editor and saved again: the same file.
    const project = createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(text), again = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(project, projectToScene(project)!));
    assert.equal(again, text, `${name}: opened in the editor and saved again, written the same`);
  }
});
/** A saved project as it was written before C2: no Shelves fitting wrote its shelves (cupboard-shelves.ts), no opening a
 * front type (fitting-fronts.ts). */
function withoutC2(doc: ProjectDocument): ProjectDocument {
  return { ...doc, wardrobes: doc.wardrobes.map(w => {
    const leaves = Object.entries(w.fronts?.leaves ?? {}).map(([k, { type: _type, ...rest }]) => [k, rest] as const).filter(([, v]) => Object.keys(v).length);
    const { leaves: _was, ...rest } = w.fronts ?? {}, fronts = { ...rest, ...(leaves.length ? { leaves: Object.fromEntries(leaves) } : {}) };
    const { fronts: _fronts, ...piece } = w;
    return { ...piece, ...(Object.keys(fronts).length ? { fronts } : {}), sections: w.sections.map(sec => ({ ...sec, items: sec.items.map(it => {
      if (!it.editorItem?.shelves) return it;
      const { shelves: _shelves, ...editorItem } = it.editorItem;
      return { ...it, editorItem };
    }) })) };
  }) };
}

test('saved designs · old values open as before: below the minimum is raised, a corner strip of 0 stays 0, out of range is refused', () => {
  for (const c of CODEC_CASES) {
    const doc = JSON.parse(JSON.stringify(documentOf(designs[c.on]!))) as Record<string, any>;
    const [head, tail] = c.field.split('.');
    if (tail) (doc.wardrobes[0].construction ??= { joints: 'confirmat', back: 'nailed' })[tail] = c.value; else doc.wardrobes[0][head!] = c.value;
    let result: unknown;
    try { const parsed = createProjectCodec({ studioCtx: platformStudio() }).parseProject(doc).wardrobes[0] as Record<string, any>; result = { value: tail ? parsed.construction?.[tail] : parsed[head!] }; } catch { result = 'rejected'; }
    assert.deepEqual(result, savedBaseline.cases[c.name], c.name);
  }
});

test('a new parameter costs one declaration: a field, a range, a value, a place in the piece and a saved-file rule', () => {
  const wallGap = defineParameter({
    key: 'wallGap', unit: 'mm', platform: { min: 2, max: 10, step: 1 }, levels: ['piece'], group: 'carcass', label: 'Gap to the wall',
    help: 'How far the piece stands from the wall behind it.',
    saved: (d) => (d as EditorDesign & { wallGapMm?: number }).wallGapMm,
    fallback: () => 4,
    range: (d, platform) => ({ min: platform.min, max: Math.min(platform.max, d.w / 10) }),
    appliesTo: (d) => d.product !== 'kitchen',
  });
  const registry = parameterRegistry([...PARAMETERS, wallGap] as const);
  const wardrobe = { ...createEditorState(platformPort), w: 50 } as EditorDesign & { wallGapMm?: number };
  assert.equal(registry.PARAMETERS.length, PARAMETERS.length + 1);
  assert.deepEqual(numberField(wallGap), { kind: 'number', key: 'wallGap', label: 'Gap to the wall', unit: 'mm', min: 2, max: 10, step: 1, help: wallGap.help, measure: 'length' });
  assert.equal(registry.param(PLATFORM_STUDIO, wardrobe, 'wallGap'), 4);
  wardrobe.wallGapMm = 6;
  assert.equal(registry.param(PLATFORM_STUDIO, wardrobe, 'wallGap'), 6);
  assert.deepEqual(registry.parameterRange(PLATFORM_STUDIO, wardrobe, 'wallGap'), { min: 2, max: 5 });
  const construction = pieceConstructionFor(registry.PARAMETERS, registry.param);
  assert.equal(construction(PLATFORM_STUDIO, wardrobe).wallGap, 6);
  assert.equal(construction(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, 'base')).wallGap, undefined, 'it does not apply to a kitchen unit');
  const schema = parameterSchema(wallGap);
  assert.equal(schema.parse(5), 5);
  assert.equal(schema.parse(undefined), undefined);
  for (const bad of [1, 11, 5.5]) assert.throws(() => schema.parse(bad), String(bad));
});
