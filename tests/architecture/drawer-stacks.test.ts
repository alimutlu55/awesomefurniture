// Drawer fronts are set out first, as a workshop does: a stack's fronts share the height they cover equally, or grow towards
// the floor, and each drawer takes the height left behind its front (wardrobe/drawer-stacks.ts). Read from the boards as cut
// (cabinetBoards), never from the rule itself.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { createPieceDescriber } from '../../src/application/spec/describe-piece';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { drawerFronts } from '../../src/domain/drawings/drawer-fronts';
import { piecefronts } from '../../src/domain/drawings/fronts';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { PIECE_PRESETS, presetChoice, type PiecePreset } from '../../src/domain/furniture/piece-presets';
import { buildPreset } from '../../src/domain/furniture/preset-builder';
import { createKitchenDesign, KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/domain/kitchen/kitchen-units';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { designToSketch } from '../../src/domain/sketch/sketch-read';
import { sketchToDesign } from '../../src/domain/sketch/sketch-design';
import type { SketchNode } from '../../src/domain/sketch/sketch';
import { presetDesign } from '../../src/domain/wardrobe/default-design';
import { frontStacks, sizeFronts, sizingOf, type DrawerSizing } from '../../src/domain/wardrobe/drawer-stacks';
import type { EditorDesign, EditorItem } from '../../src/domain/wardrobe/editor-design';
import { fittingHeightsOf } from '../../src/domain/wardrobe/fitting-size-values';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { doorStyleHtml } from '../../src/presentation/editor/door-style-picker';
import { createDrawerSizingReader, showDrawerSizing } from '../../src/presentation/editor/drawer-sizing-row';
import { PLATFORM_OFFER } from './platform-offer';
import { alone } from './rule-fixtures';

const S = PLATFORM_STUDIO;
const preset = (id: string) => PIECE_PRESETS.find(p => p.id === id) as PiecePreset;
const built = (id: string, size: Partial<Pick<EditorDesign, 'w' | 'h' | 'd'>> = {}, from: PiecePreset = preset(id)) => buildPreset(S, from, { ...presetDesign(from), ...size });
const mm = (cm: number) => Math.round(cm * 1000) / 100;
/** The drawer fronts as cut, by stack: those standing over one another, lowest first, in millimetres. */
function cut(design: EditorDesign): number[][] {
  const fronts = furnitureModule(design).fittingFronts === 'inner' ? drawerFronts(S, design).filter(b => !b.behindDoor)
    : piecefronts(S, design).fronts.filter(f => f.item && ['drawer', 'basket'].includes(design.secs[f.item[0]]![f.item[1]]!.k)).map(f => ({ ...f, y0: f.y0 + .15, y1: f.y1 - .15 }));
  const columns = new Map<string, { y0: number; y1: number }[]>();
  for (const f of fronts) columns.set(f.x0.toFixed(1), [...columns.get(f.x0.toFixed(1)) ?? [], f]);
  return [...columns.values()].map(c => c.sort((a, b) => a.y0 - b.y0).map(f => mm(f.y1 - f.y0)));
}
const spread = (fronts: readonly number[]) => Math.max(...fronts) - Math.min(...fronts);
const total = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
/** Every drawer within the heights set for the piece, standing on the one under it. */
function sound(design: EditorDesign, label: string) {
  for (const items of design.secs) for (const it of items.filter(q => q.k === 'drawer')) {
    const { min, max } = fittingHeightsOf(design, it.k);
    assert.ok(it.h >= min - 1e-6 && it.h <= max + 1e-6, `${label}: a ${it.k} ${it.h} cm high`);
  }
}
/** A piece in a room with its commands, as the editor has it. */
function piece(id: string) {
  const scene = startingScene(), said: string[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: S, report: (m: string) => said.push(m) });
  const state = commands.addCabinet(false, 'regular', undefined, presetChoice(S, id))!.state as EditorState;
  const design = createDesignCommands(S, () => state, { report: m => said.push(m) }, { fittings: undefined, items: S, limits: S.limits });
  return { state, said, commands, design };
}
const drawersOf = (state: EditorDesign, bay = 0) => state.secs[bay]!.map(it => [it.y, it.h]);

test('drawer stacks · a new piece\'s fronts are equal, an odd millimetre going to the lowest', () => {
  const FRONTS: Record<string, number[][]> = {
    chest: [[203, 203, 202, 202]], sideboard: [[221, 221, 220]], 'changing-unit': [[208, 208, 207, 207]], 'drinks-cabinet': [[182, 182], [182, 182]],
    desk: [[248, 247, 247], [248, 247, 247]],
  };
  for (const [id, fronts] of Object.entries(FRONTS)) assert.deepEqual(cut(piece(id).state), fronts, id);
});

test('drawer stacks · at every size a preset may start at, a new stack\'s fronts are equal to the millimetre wherever its drawers can be so high', () => {
  let stacks = 0, limited = 0;
  for (const p of PIECE_PRESETS as readonly PiecePreset[]) {
    if (p.drawerFronts !== 'overlay' || !p.layout) continue;
    const base = presetDesign(p), sizes = furnitureModule(base).sizes(S, base);
    const heights = Array.from({ length: Math.floor((sizes.h[1] - sizes.h[0]) / .7) + 1 }, (_, k) => Math.round((sizes.h[0] + k * .7) * 10) / 10);
    const widths = [sizes.w[0], base.w - 7.3, base.w + 21.9, 2 * base.w, sizes.w[1]];
    for (const size of [...heights.map(h => ({ h })), ...widths.map(w => ({ w: Math.round(w * 10) / 10 }))]) {
      const { design, problems } = built(p.id, size);
      if (problems.length) continue; // the layout does not fit a piece this size: nothing is built from it
      const label = `${p.id} ${JSON.stringify(size)}`, fronts = cut(design);
      stacks += fronts.length;
      if (fronts.every(stack => spread(stack) <= 1.001)) { sound(design, label); continue; }
      // Only where equal fronts would need a drawer lower or higher than the piece may have.
      assert.ok('refused' in sizeFronts(design, frontStacks(S, design), 'equal'), `${label}: ${JSON.stringify(fronts)}`);
      limited += fronts.length;
    }
  }
  assert.ok(stacks > 500, `${stacks} stacks built`);
  assert.ok(limited < stacks * .1, `${limited} of ${stacks} held by their drawers' heights`);
});

test('drawer stacks · a business\'s own preset and a drawn layout get equal fronts too; fronts inside the carcass keep their sharing', () => {
  const own = { ...preset('chest'), id: 'own-chest', basedOn: 'chest', name: 'Low chest', size: { w: 120, h: 74, d: 45 },
    layout: { axis: 'v', at: 58.2, a: { fill: 'drawers', count: 3, front: 'open' }, b: { axis: 'h', at: 40, a: { fill: 'drawers', count: 2, front: 'open' }, b: { fill: 'empty', front: 'open' } } } } as unknown as PiecePreset;
  const { design, problems } = built('own-chest', {}, own);
  assert.deepEqual(problems, []);
  const [left, right] = cut(design);
  assert.ok(left!.length === 3 && right!.length === 2 && spread(left!) <= 1 && spread(right!) <= 1, JSON.stringify([left, right]));
  const inner = built('dressing-drawers').design;
  assert.deepEqual(inner.secs[0]!.filter(it => it.k === 'drawer').map(it => it.h), [22, 22, 22], 'as the sketch shares its space');
});

test('drawer stacks · a kitchen drawer unit\'s two pan drawers show alike, the one over them lower, at every height a new one may start at', () => {
  for (const p of KITCHEN_PRESETS) {
    if (p.parts.filter(([k]) => k === 'drawer').length < 2) continue;
    const start = createKitchenDesign(S, p.unit as KitchenUnitKey, p.key), sizes = furnitureModule(start).sizes(S, start);
    for (let h = sizes.h[0]; h <= sizes.h[1]; h += 1.7) {
      const made = furnitureModule(start).startAt!(S, start, { h: Math.round(h * 10) / 10 });
      if (!made || 'refused' in (made as object)) continue;
      const design = made as EditorDesign, label = `${p.key} ${h}`;
      sound(design, label);
      const [fronts] = cut(design), pans = fronts!.slice(0, 2);
      assert.ok(spread(pans) <= 1.001, `${label}: ${fronts}`);
      if (fronts!.length > 2) assert.ok(fronts![2]! < Math.min(...pans), `${label}: ${fronts}`);
    }
  }
  assert.deepEqual(cut(createKitchenDesign(S, 'base', 'drawers')), [[289, 289, 193]]);
});

test('drawer stacks · growing fronts are each taller than the one over them, add up to what was there and keep to the heights set for the piece', () => {
  let set = 0;
  for (const p of PIECE_PRESETS as readonly PiecePreset[]) for (const h of [undefined, 72, 80.3, 96, 110]) {
    const { design, problems } = built(p.id, h ? { h } : {}), stacks = problems.length ? [] : frontStacks(S, design);
    if (!stacks.length) continue;
    const before = cut(design), made = sizeFronts(design, stacks, 'growing');
    if ('refused' in made) { assert.match(made.refused, /fronts/); continue; }
    const next = { ...design, secs: made.secs }, after = cut(next);
    sound(next, `${p.id} ${h}`);
    after.forEach((fronts, i) => {
      const steps = fronts.slice(1).map((f, k) => mm((fronts[k]! - f) / 10));
      assert.ok(steps.every(s => s >= 5) && spread(steps) <= 1.001, `${p.id} ${h}: an even step, ${fronts}`);
      assert.ok(fronts.every(f => Math.abs(f - Math.round(f)) < 1e-6), 'whole millimetres');
      assert.equal(mm(total(fronts) / 10), mm(total(before[i]!) / 10), `${p.id} ${h}: the same height in all`);
      assert.ok(fronts[0]! <= fronts.at(-1)! * 1.5 + 1, `${p.id} ${h}: half as tall again at most`);
    });
    assert.equal(sizingOf(next, frontStacks(S, next)), 'growing');
    set++;
  }
  assert.ok(set > 15, `${set} pieces set out`);
});

test('drawer stacks · a way the drawers\' heights do not allow is refused with the reason, and nothing changes', () => {
  const { state, said, design } = piece('chest'), bay = state.secs[0]!;
  Object.assign(state, { construction: { ...state.construction, fittingHeightsMm: { drawer: { min: 190, max: 220 } } } });
  const was = JSON.stringify(bay);
  assert.equal(design.setDrawerSizing('growing'), false);
  assert.match(said.at(-1)!, /Growing fronts do not fit here: one drawer would be [\d.]+ cm high, and 19 to 22 cm is allowed\./);
  assert.equal(JSON.stringify(state.secs[0]), was);
  assert.equal(piece('bookcase').design.setDrawerSizing('equal'), false, 'no drawers to set out');
});

test('drawer stacks · one tap sets every stack of the piece as one step, or one bay\'s, and the pressed way is read from the fronts', () => {
  const { state, design } = piece('desk'), way = () => sizingOf(state, frontStacks(S, state));
  assert.equal(way(), 'equal');
  assert.equal(design.setDrawerSizing('equal'), false, 'nothing to change');
  assert.equal(design.setDrawerSizing('growing'), true);
  assert.equal(way(), 'growing');
  assert.deepEqual(cut(state)[0], cut(state)[1]);
  assert.equal(design.setDrawerSizing('equal', { bay: 0, item: 1 }), true);
  assert.ok(spread(cut(state)[0]!) <= 1 && spread(cut(state)[1]!) > 50, 'the other side stays');
  assert.equal(way(), null, 'its stacks differ');
  design.setDrawerSizing('equal');
  // A drawer dragged to a height of its own: neither way is pressed.
  const items = state.secs[0]!;
  items[0]!.h -= 2; items[1]!.y! -= 2; items[1]!.h += 2;
  assert.equal(way(), null);
});

test('drawer stacks · set out equal or growing, a piece still builds clean, and its boxes clear', () => {
  for (const id of ['chest', 'sideboard', 'desk', 'drinks-cabinet']) for (const way of ['equal', 'growing'] as DrawerSizing[]) {
    const { state, design } = piece(id);
    design.setDrawerSizing(way);
    assert.deepEqual(verifyPiece(S, makePiece(S, alone(state), 1)!).map(x => `${x.kind}: ${x.what}`), [], `${id} ${way}`);
  }
});

test('drawer stacks · equal and growing are kept through inset and overlay, the gap and overlay, the stand and a lower piece', () => {
  for (const way of ['equal', 'growing'] as DrawerSizing[]) {
    const { state, commands, design } = piece('chest'), now = () => sizingOf(state, frontStacks(S, state));
    design.setDrawerSizing(way);
    const start = JSON.stringify(drawersOf(state));
    commands.setDrawerFronts('inner');
    const inner = cut(state)[0]!;
    assert.ok(way === 'equal' ? spread(inner) <= 1 : inner.every((f, k) => k === 0 || inner[k - 1]! > f), `inset ${inner}`);
    commands.setDrawerFronts('overlay');
    assert.equal(now(), way, 'overlay again');
    assert.equal(JSON.stringify(drawersOf(state)), start, 'as it was');
    assert.equal(design.setFrontOverlay('half'), true);
    assert.equal(now(), way, 'half overlay');
    assert.equal(design.setFrontOverlay('full'), true);
    assert.equal(design.setFrontReveal(4), true);
    assert.equal(now(), way, 'a 4 mm gap');
    design.setFrontReveal(2);
    assert.equal(commands.setPieceStand('floor'), true);
    assert.equal(now(), way, 'on the floor');
    assert.equal(commands.setPieceStand('plinth'), true);
    assert.equal(JSON.stringify(drawersOf(state)), start, 'and back');
    for (const h of [88, 84]) {
      assert.equal(commands.setCabinetSize('h', h), true);
      assert.equal(state.secs[0]!.length, 4, `${h}: no drawer lost`);
      assert.equal(now(), way, `${h} cm high`);
    }
  }
});

test('drawer stacks · made taller, a piece leaves its drawers the height they are', () => {
  const { state, commands } = piece('sideboard'), was = drawersOf(state);
  assert.equal(commands.setCabinetSize('h', 85), true);
  assert.deepEqual(drawersOf(state), was);
});

test('drawer stacks · an older chest keeps its fronts: opened, edited and read as a sketch', () => {
  const { state, commands, design } = piece('chest');
  let y = 0;
  state.secs[0] = state.secs[0]!.map(it => { const at = { ...it, y: Math.round(y * 10) / 10, h: 19.6 }; y += 19.6; return at; });
  assert.deepEqual(cut(state), [[211, 194, 194, 211]]);
  assert.equal(sizingOf(state, frontStacks(S, state)), null);
  design.setFrontReveal(4); design.setFrontReveal(2);
  assert.deepEqual(cut(state), [[211, 194, 194, 211]]);
  commands.setDrawerFronts('inner'); commands.setDrawerFronts('overlay');
  // Its drawers were alike inside, which is equal once their fronts are inset: taken to overlay again, they are made so.
  assert.ok(spread(cut(state)[0]!) <= 1);
});

/** The fills of a sketch, left to right and from the floor up. */
const fills = (node: SketchNode): string[] => 'axis' in node ? [...fills(node.a), ...fills(node.b)] : [node.fill + (node.count ?? '')];
test('drawer stacks · a sketch reads a new chest back as its drawers and builds the same; an older one keeps each drawer as it is', () => {
  const heights = (d: EditorDesign) => d.secs.map(bay => bay.map((it: EditorItem) => [it.k, it.y, it.h]));
  const again = (d: EditorDesign) => {
    const read = designToSketch(S, d, () => true);
    assert.ok(read.ok);
    return { fills: fills(read.sketch.root), design: sketchToDesign(S, read.sketch, () => true, d, []).design };
  };
  const chest = built('chest').design, same = again(chest);
  assert.deepEqual(same.fills, ['drawers4']);
  assert.deepEqual(heights(same.design), heights(chest));
  const old = { ...chest, secs: chest.secs.map((bay, i) => i ? bay : bay.map((it, k) => ({ ...it, y: Math.round(k * 196) / 10, h: 19.6 }))) }, kept = again(old);
  assert.deepEqual(kept.fills, ['fittings']);
  assert.deepEqual(heights(kept.design), heights(old));
});

test('drawer stacks · an agent sets a piece or one bay out, reads the way back, and is told where it does not apply', () => {
  const spec = (storage: object) => buildFromSpec(createDesignSpecCodec({ studioCtx: S }).parseDesignSpec({ specVersion: 1, storage: [storage] }), 'p', { offer: PLATFORM_OFFER });
  const state = (storage: object) => {
    const made = spec(storage);
    assert.ok(made.ok, JSON.stringify(!made.ok && made.problems));
    return createEditorMapper({ studioCtx: S }).projectToScene(made.project)!.wardrobes[0]!.state;
  };
  const { describeDress } = createPieceDescriber({ studioCtx: S }), read = (d: ReturnType<typeof state>) => describeDress(d, true).drawerSizing;
  const chest = state({ piece: 'chest', steps: [{ do: 'drawer-sizing', way: 'growing' }] });
  const [fronts] = cut(chest);
  assert.ok(fronts!.every((f, k) => k === 0 || fronts![k - 1]! > f), `${fronts}`);
  assert.equal(read(chest), 'growing');
  assert.equal(read(state({ piece: 'chest' })), 'equal');
  assert.equal(read(state({ piece: 'bookcase' })), null);
  const desk = state({ piece: 'desk', steps: [{ do: 'drawer-sizing', way: 'growing', bay: 3 }] });
  assert.ok(spread(cut(desk)[0]!) <= 1 && spread(cut(desk)[1]!) > 50, 'the right side only');
  const refused = spec({ piece: 'bookcase', steps: [{ do: 'drawer-sizing', way: 'equal' }] });
  assert.ok(!refused.ok && /No drawers stand one over another/.test(refused.problems[0]!.message), JSON.stringify(refused));
});

test('drawer stacks · a new piece asked for at another height keeps its fronts equal, and its drawers while they fit', () => {
  for (const id of ['chest', 'sideboard', 'desk', 'changing-unit', 'drinks-cabinet', 'tv-unit']) for (const h of [60, 73, 80, 85, 96, 110, 130]) {
    const commands = createSceneCommands(() => scene, { studioCtx: S }), scene = startingScene(), was = built(id).design;
    const { state } = commands.addCabinet(false, 'regular', undefined, { ...presetChoice(S, id), h })!;
    for (const fronts of cut(state)) assert.ok(spread(fronts) <= 1.001, `${id} ${h}: ${fronts}`);
    sound(state, `${id} ${h}`);
    if (id === 'chest' && h >= 80) assert.equal(state.secs[0]!.length, was.secs[0]!.length, `${h}: no drawer lost`);
  }
});

/** A row of the Fronts panel as showDrawerSizing uses it: its two buttons and what each shows. */
function row() {
  const button = (way: DrawerSizing) => {
    const classes = new Set<string>(), attributes: Record<string, string> = {};
    return { dataset: { drawerSizing: way }, classList: { toggle: (name: string, on: boolean) => on ? classes.add(name) : classes.delete(name) }, setAttribute: (name: string, value: string) => { attributes[name] = value; }, attributes, classes };
  };
  const buttons = [button('equal'), button('growing')], el = { hidden: false, querySelectorAll: () => buttons };
  return { el, pressed: () => buttons.filter(b => b.attributes['aria-pressed'] === 'true' && b.classes.has('on')).map(b => b.dataset.drawerSizing) };
}
test('drawer stacks · Fronts shows Equal and Growing only where such a stack shows its fronts, the way it stands pressed', () => {
  const html = doorStyleHtml(S);
  assert.match(html, /aria-label="Drawer fronts"/);
  assert.match(html, /data-drawer-sizing="equal"[^>]*>Equal</);
  assert.match(html, /data-drawer-sizing="growing"[^>]*>Growing</);
  const { sizingShown } = createDrawerSizingReader({ studioCtx: S }), { el, pressed } = row();
  const sync = (design: EditorDesign, chosen?: { bay: number; item: number }) => { showDrawerSizing(el as unknown as HTMLElement, sizingShown(design, chosen)); return el.hidden ? 'hidden' : pressed().join(); };
  const { state, design } = piece('desk');
  assert.equal(sync(state), 'equal');
  design.setDrawerSizing('growing', { bay: 2 });
  assert.equal(sync(state), '', 'one side grows, the other is equal: neither');
  assert.equal(sync(state, { bay: 2, item: 1 }), 'growing', 'a chosen drawer: its own stack');
  assert.equal(sync(state, { bay: 0, item: 1 }), 'equal');
  assert.equal(sync(piece('bookcase').state), 'hidden');
  assert.equal(sync(piece('dressing-drawers').state), 'hidden', 'fronts set inside the carcass');
  assert.equal(sync(createKitchenDesign(S, 'base', 'drawers')), '', 'two pan drawers alike and a shallower one over them');
});
