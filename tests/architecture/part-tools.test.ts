import { frontCapabilities, frontLeafCount } from '../../src/doors/domain/front-capabilities';
import type { FrontTypeKey } from '../../src/design/domain/wardrobe/front-settings';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { closedKitchen } from '../helpers/closed-kitchen';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createPresetDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { furnitureKind } from '../../src/design/domain/furniture/furniture-traits';
import { pieceForm } from '../../src/design/domain/kitchen/kitchen-units';
import { carriesFront, piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { FRONT_TYPES, fittingFrontType } from '../../src/furniture/domain/wardrobe/front-types';
import { hangsItsFront } from '../../src/furniture/domain/kitchen/fitting-fronts';
import { boardCapabilities, fittingCapabilities, pieceCapabilities } from '../../src/furniture/domain/part-capabilities';
import { blockedReason, contextualActions, furnitureMoreFor, hasOwnMore, moreActionsFor, overflowActions, removeTool } from '../../src/layout/domain/pieces/contextual-actions.js';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platform = studioContext(platformCatalog());

/**
 * One toolbar (D7): every part of every piece the catalogue adds offers its tools from what it can do, in one order. A
 * hinged door, a drawer, a shelf and a piece offer the same tool keys in the same order on every preset of every category;
 * the only tools a kind states for itself are Auto design and Sketch (Shape is in Size on every kind).
 */
const keys = (actions: readonly (readonly unknown[])[]) => actions.map(([key]) => key as string);
/** Every tool of a selection in priority order: those on its bar, then those that did not fit it (they lead More), then
 * More where the selection has one of its own, Undo and Redo. */
const tools = (selection: string, can: object) => {
  const chrome = ['more', 'undo', 'redo'], bar = keys(contextualActions(selection, can));
  return [...bar.filter(k => !chrome.includes(k)), ...keys(overflowActions(selection, can)), ...(hasOwnMore(selection, can) ? ['more'] : []), ...bar.filter(k => k === 'undo' || k === 'redo')];
};
const state = (design: EditorDesign) => ({ ...createEditorState(platform), ...design, sel: 0, item: -1, divider: -1, space: null }) as EditorDesign;
const presets: [string, EditorDesign][] = [
  ['wardrobe', state(createEditorState(platform))],
  ...PIECE_PRESETS.map(p => [p.id, state(createPresetDesign(PLATFORM_STUDIO, p.id)!)] as [string, EditorDesign]),
  ...KITCHEN_PRESETS.map(p => [`kitchen ${p.key}`, state(closedKitchen(p.unit, PLATFORM_STUDIO, p.key))] as [string, EditorDesign]),
];
/** A storage piece starts open and empty: give it doors and a drawer and a shelf to choose. A kitchen unit comes with its
 * preset's fittings; an empty one (a plain base, wall or tall unit) gets a shelf. */
const furnished = (design: EditorDesign): EditorDesign => furnitureModule(design).fittingFronts === 'overlay'
  ? design.secs.some(sec => sec.length) || !fittingFit(PLATFORM_STUDIO, design, 'shelf', 0).ok ? design : { ...design, secs: design.secs.map((sec, i) => i ? sec : [{ k: 'shelf', h: 30 }]) as never }
  : { ...design, doors: design.doors === 'none' ? 'hinged' : design.doors, secs: design.secs.map((sec, i) => i ? sec : [...sec, { k: 'drawer', h: 22 }, { k: 'shelf', h: 30 }]) as never };

// Ranked by use: what is used most stands first, so a phone's bar (five tools) holds those and More the rest.
const PIECE = ['add-item', 'resize', 'make', 'fronts', 'handles', 'open-fronts', 'more', 'undo', 'redo'];
const PIECE_MORE = ['duplicate', 'drawings', 'reset', 'remove'];
const BOARD_PIECE = ['resize', 'fronts', 'more', 'undo', 'redo'];
const APPLIANCE_PIECE = ['resize', 'more', 'undo', 'redo'];
const SIMPLE_MORE = ['duplicate', 'remove'];
/** A front's bar, a door's and a flap's alike: a drawer's tools. Taking a part out is not on it: it is the bin beside its
 * name (`removeTool`). */
const FRONT_BAR = ['resize', 'leaf-front', 'leaf-material', 'leaf-open', 'more', 'undo', 'redo'];
/** A door's More: how many hang in its opening first. What only some doors can do (joined to the one beside, separated) is
 * left out here by `common`. */
const DOOR = ['leaves-1', 'leaves-2', 'leaf-hinge', 'leaf-facts'];
const doorMore = (can: object) => keys(moreActionsFor('leaf', undefined, can)!);
const common = (tools: readonly string[]) => tools.filter(k => !k.startsWith('leaf-join-') && k !== 'leaf-separate');
const DRAWER = ['resize', 'drawer-front', 'drawer-material', 'open-drawer', 'stores', 'duplicate', 'undo', 'redo'];
const SHELF = ['resize', 'stores', 'duplicate', 'undo', 'redo'];
const bin = (selection: string, can: object) => removeTool(selection, can)?.[0];

test('every preset of every category: a piece, a hinged door, a drawer and a shelf offer the same tools in the same order', () => {
  const seen = { doors: new Set<string>(), drawers: new Set<string>(), shelves: new Set<string>() };
  for (const [name, preset] of presets) {
    const design = furnished(preset), kind = furnitureKind(design), module = furnitureModule(design), can = pieceCapabilities(PLATFORM_STUDIO, design), form = pieceForm(design);
    // The piece: derived from its physical form (cabinet, standalone board, or worktop appliance); a cabinet's kind states Sketch and Auto design.
    // What a piece stands on and its top are its own, but a kitchen cabinet's, which are its row's.
    const own = form === 'cabinet' ? [...module.sharedPlinth ? [] : ['legs-top'], ...module.autoDesign ? ['auto'] : [], ...module.sketch ? ['sketch'] : []] : [];
    const expectedBar = form === 'board' ? BOARD_PIECE : form === 'appliance' ? APPLIANCE_PIECE : PIECE;
    const expectedMore = form === 'cabinet' ? PIECE_MORE : SIMPLE_MORE;
    assert.deepEqual(tools(kind, can).filter(k => !own.includes(k)), expectedBar, `${name}: piece tools`);
    assert.deepEqual(tools(kind, can).filter(k => own.includes(k)), own, `${name}: Legs & top, Auto design and Sketch as its kind states`);
    assert.deepEqual(keys(furnitureMoreFor(kind, false, undefined, can)!), expectedMore, `${name}: More`);
    assert.equal(bin(kind, can), 'remove', `${name}: the piece is removed by the bin`);
    for (const f of piecefronts(PLATFORM_STUDIO, design).fronts) {
      if (f.type !== 'hinged' || !f.leaf) continue;
      const can = frontCapabilities(PLATFORM_STUDIO, design, f.leaf);
      // One too wide even for a pair (the plain wardrobe's single bay) offers a divider in place of the counts; one too tall a shelf.
      const expected = 'divide' in can ? ['leaf-divide', ...DOOR.filter(k => !k.startsWith('leaves-'))] : 'shelve' in can ? ['leaf-shelf', ...DOOR] : DOOR;
      assert.deepEqual(common(doorMore(can)), expected, `${name}: ${f.name} ${f.leaf}`);
      assert.deepEqual(tools('leaf', can), FRONT_BAR, `${name}: ${f.name} ${f.leaf} bar`);
      // A leaf of a pair hangs one each side: it has no side to choose, on every kind.
      assert.equal(!!blockedReason('leaf', can, 'leaf-hinge'), frontLeafCount(f, f.leaf) > 1, `${name}: ${f.name} ${f.leaf} Hinge side`);
      assert.equal(bin('leaf', frontCapabilities(PLATFORM_STUDIO, design, f.leaf)), 'leaf-remove', `${name}: ${f.name} is taken off by the bin`);
      seen.doors.add(f.item ? 'fitting' : furnitureKind(design));
    }
    design.secs.forEach((sec, bay) => sec.forEach((it, index) => {
      const tools = keys(contextualActions('item', fittingCapabilities(PLATFORM_STUDIO, design, bay, index)));
      assert.equal(bin('item', fittingCapabilities(PLATFORM_STUDIO, design, bay, index)), 'remove', `${name}: ${it.k} is taken out by the bin`);
      if (fittingFrontType(it.k) === 'drawer') { assert.deepEqual(tools, DRAWER, `${name}: drawer ${it.k}`); seen.drawers.add(kind); }
      if (it.k === 'shelf') { assert.deepEqual(tools, SHELF, `${name}: shelf ${it.k}`); seen.shelves.add(kind); }
    }));
  }
  assert.deepEqual([...seen.doors].sort(), ['fitting', 'kitchen', 'wardrobe'], 'unit doors on both kinds, and fittings\' doors');
  assert.deepEqual([...seen.drawers].sort(), ['kitchen', 'wardrobe']);
  assert.deepEqual([...seen.shelves].sort(), ['kitchen', 'wardrobe']);
});

test('a tool present but blocked shows with its reason: a pair\'s side, one door too wide, a fridge door\'s leaves, an oven alone\'s Open / close', () => {
  const pair = state({ ...createEditorState(platform), w: 50, doors: 'hinged', fronts: { leaves: { '0.0': { leaves: 2 } } } } as EditorDesign), ofPair = frontCapabilities(PLATFORM_STUDIO, pair, '0.0.0');
  assert.deepEqual(common(doorMore(ofPair)), DOOR);
  assert.equal(blockedReason('leaf', ofPair, 'leaf-hinge'), 'A pair hangs one door on each side.');
  assert.deepEqual(['leaf-open', 'leaves-1', 'leaves-2'].map(k => blockedReason('leaf', ofPair, k)), [undefined, undefined, undefined]);
  const wide = state({ ...createEditorState(platform), w: 90, n: 1, wt: [1], secs: [[]], dividers: [], doors: 'hinged' } as unknown as EditorDesign);
  assert.match(blockedReason('leaf', frontCapabilities(PLATFORM_STUDIO, wide, '0.0.0'), 'leaves-1') ?? '', /^One door here would be \d+ cm wide\. 60 at most\.$/);
  const fridge = state(closedKitchen('tall', PLATFORM_STUDIO, 'fridge')), door = piecefronts(PLATFORM_STUDIO, fridge).fronts.find(f => f.label && f.leaf)!;
  const can = frontCapabilities(PLATFORM_STUDIO, fridge, door.leaf!);
  assert.deepEqual(['leaves-1', 'leaves-2', 'leaf-remove'].map(k => blockedReason('leaf', can, k)), Array(3).fill('It comes with its fridge'));
  const oven = state({ ...closedKitchen('base', PLATFORM_STUDIO, 'base'), doors: 'none', secs: [[{ k: 'oven', h: 72 }]] } as EditorDesign);
  assert.equal(blockedReason('kitchen', pieceCapabilities(PLATFORM_STUDIO, oven), 'open-fronts'), 'Nothing on it opens');
  assert.ok(tools('kitchen', pieceCapabilities(PLATFORM_STUDIO, oven)).includes('open-fronts'), 'still shown');
});

test('a lift-up flap has every front\'s bar and the bin; no hinge side, doors or details in More', () => {
  const lift = state(closedKitchen('upper', PLATFORM_STUDIO, 'lift')), flap = piecefronts(PLATFORM_STUDIO, lift).fronts.find(f => f.type === 'lift-up')!;
  assert.deepEqual(keys(contextualActions('leaf', frontCapabilities(PLATFORM_STUDIO, lift, flap.leaf!))), FRONT_BAR.filter(k => k !== 'more'));
  assert.equal(bin('leaf', frontCapabilities(PLATFORM_STUDIO, lift, flap.leaf!)), 'leaf-remove');
  assert.deepEqual(doorMore(frontCapabilities(PLATFORM_STUDIO, lift, flap.leaf!)), []);
  assert.deepEqual(keys(contextualActions('divider', boardCapabilities('divider'))), ['resize', 'duplicate', 'undo', 'redo']);
  assert.deepEqual(keys(contextualActions('shelf', boardCapabilities('shelf'))), ['resize', 'undo', 'redo']);
  assert.deepEqual([bin('divider', boardCapabilities('divider')), bin('shelf', boardCapabilities('shelf'))], ['remove', 'remove']);
});

test('every front offers the tools its type has: Front where it takes a style or handle, Open (blocked, with why, where it does not move); nothing else offers Front', () => {
  const seen = new Set<string>();
  for (const [name, preset] of presets) {
    const design = furnished(preset);
    const check = (what: string, type: FrontTypeKey | undefined, look: string, moves: string, selection: 'leaf' | 'item', can: object) => {
      const offered = tools(selection, can);
      const def = type && FRONT_TYPES[type];
      assert.equal(offered.includes(look), !!def?.cut, `${name}: ${what} (${type}) Front`);
      if (def?.cut) assert.ok(offered.includes(moves), `${name}: ${what} (${type}) Open`);
      if (def?.cut) assert.equal(blockedReason(selection, can, moves), def.motion ? undefined : 'A fixed panel does not open', `${name}: ${what} (${type}) Open can be used`);
      else if (def) assert.equal(offered.includes(moves), def.motion !== null, `${name}: ${what} (${type}) Open`);
      if (type) seen.add(type);
    };
    for (const f of piecefronts(PLATFORM_STUDIO, design).fronts) if (f.leaf && f.type && !f.sliding) check(f.name ?? f.leaf, f.type, 'leaf-front', 'leaf-open', 'leaf', frontCapabilities(PLATFORM_STUDIO, design, f.leaf));
    design.secs.forEach((sec, bay) => sec.forEach((it, index) => {
      if (hangsItsFront(it.k)) return;
      check(it.k, carriesFront(design, it) ? fittingFrontType(it.k) ?? undefined : undefined, 'drawer-front', 'open-drawer', 'item', fittingCapabilities(PLATFORM_STUDIO, design, bay, index));
    }));
  }
  for (const type of ['hinged', 'lift-up', 'fixed', 'drawer', 'pull-out', 'drop-down']) assert.ok(seen.has(type), type);
});

/** A wardrobe of these bays, empty, as Fronts finds it. */
const bays = (w: number, n: number, more: Partial<EditorDesign> = {}) => state({ ...createEditorState(platform), w, n, wt: Array(n).fill(1), secs: Array.from({ length: n }, () => []), dividers: [], doors: 'none', ...more } as unknown as EditorDesign);
test('a door grown too wide for a pair offers a divider first and no count; one too wide alone offers two; one too tall a shelf', () => {
  const chosen = (design: EditorDesign, key: string) => { const can = frontCapabilities(PLATFORM_STUDIO, design, key); return doorMore(can).filter(k => !blockedReason('leaf', can, k)); };
  const wide = chosen(bays(160, 1, { doors: 'hinged', fronts: { leaves: { '0.0': { leaves: 2 } } } as never }), '0.0.0');
  assert.equal(wide[0], 'leaf-divide');
  assert.ok(!wide.some(k => k.startsWith('leaves-')), String(wide));
  const alone = chosen(bays(90, 1, { doors: 'hinged', fronts: { leaves: { '0.0': { leaves: 1 } } } as never }), '0.0.0');
  assert.ok(alone.includes('leaves-2') && !alone.includes('leaf-divide'), String(alone));
  const tall = chosen(bays(60, 1, { h: 270, doors: 'hinged' }), '0.0.0');
  assert.equal(tall[0], 'leaf-shelf', String(tall));
});

test('a door over several spaces is separated, and one with a door beside it that it can join says which side', () => {
  const two = bays(100, 2, { doors: 'hinged' }), can = frontCapabilities(PLATFORM_STUDIO, two, '0.0.0');
  assert.ok(!doorMore(can).includes('leaf-separate'));
  assert.ok(doorMore(can).includes('leaf-join-right') && !doorMore(can).includes('leaf-join-left'), String(doorMore(can)));
});

test('every front has one bar: a door, a sliding door and a fixed panel read as a drawer does, on a phone and a wide screen', () => {
  const design = bays(60, 1, { doors: 'hinged' }), names = (selection: string, can: object, compact: boolean) => contextualActions(selection, can, compact).map(([, label]) => label as string);
  const fixed = { ...design, fronts: { leaves: { '0.0': { type: 'fixed' } } } } as unknown as EditorDesign;
  const drawer = { ...design, doors: 'none', secs: [[{ k: 'drawer', h: 22 }]] } as unknown as EditorDesign;
  for (const compact of [true, false]) {
    // What a drawer stores is its own: a door stores nothing.
    const bar = names('item', fittingCapabilities(PLATFORM_STUDIO, drawer, 0, 0), compact).filter(l => !['Stores', 'Duplicate', 'More', 'Undo', 'Redo'].includes(l));
    assert.deepEqual(bar, ['Size', 'Front', 'Finish', 'Open']);
    for (const [of, key] of [[design, '0.0.0'], [fixed, '0.0.0'], [design, 'sliding:0']] as const)
      assert.deepEqual(names('leaf', frontCapabilities(PLATFORM_STUDIO, of, key), compact).filter(l => !['More', 'Undo', 'Redo'].includes(l)), bar, key);
  }
  assert.equal(blockedReason('leaf', frontCapabilities(PLATFORM_STUDIO, fixed, '0.0.0'), 'leaf-open'), 'A fixed panel does not open');
});
