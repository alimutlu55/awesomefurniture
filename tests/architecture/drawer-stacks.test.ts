// Drawer fronts are set out first, as a workshop does: a stack's fronts share the height they cover equally, or grow towards
// the floor, and each drawer takes the height left behind its front (wardrobe/drawer-stacks.ts). Read from the boards as cut
// (cabinetBoards), never from the rule itself.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { drawerFronts } from '../../src/domain/drawings/drawer-fronts';
import { piecefronts } from '../../src/domain/drawings/fronts';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { PIECE_PRESETS, presetChoice, type PiecePreset } from '../../src/domain/furniture/piece-presets';
import { buildPreset } from '../../src/domain/furniture/preset-builder';
import { createKitchenDesign, KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/domain/kitchen/kitchen-units';
import { designToSketch } from '../../src/domain/sketch/sketch-read';
import { sketchToDesign } from '../../src/domain/sketch/sketch-design';
import type { SketchNode } from '../../src/domain/sketch/sketch';
import { presetDesign } from '../../src/domain/wardrobe/default-design';
import { frontStacks, sizeFronts, sizingOf } from '../../src/domain/wardrobe/drawer-stacks';
import type { EditorDesign, EditorItem } from '../../src/domain/wardrobe/editor-design';
import { fittingHeightsOf } from '../../src/domain/wardrobe/fitting-size-values';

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

test('drawer stacks · a new piece\'s fronts are equal, the odd millimetre one front\'s', () => {
  const FRONTS: Record<string, number[][]> = {
    chest: [[203, 203, 203, 202]], sideboard: [[221, 221, 221]], 'changing-unit': [[208, 208, 208, 207]], 'drinks-cabinet': [[182, 182], [182, 182]],
    desk: [[248, 248, 247], [248, 248, 247]],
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
