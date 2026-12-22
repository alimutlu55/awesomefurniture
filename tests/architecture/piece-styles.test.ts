// Finished styles on a piece (application/commands/style-changes.ts): everything of how it looks at once, built with nothing
// wrong, its size and what is in it kept, and what it cannot take fitted or left, and said.
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createStyleChanges, styleNoteText } from '../../src/application/commands/style-changes';
import { startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorCabinet } from '../../src/application/projects/editor-scene';
import { createMisfit } from '../../src/application/projects/misfit';
import { buildModel } from '../../src/domain/engine/build-model';
import { evaluate } from '../../src/domain/engine/rules/rule-packs';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { offeredPieceStyles, PIECE_STYLES, type PieceStyle } from '../../src/domain/furniture/piece-styles';
import { onFurnitureLegs } from '../../src/domain/furniture/stand-choice';
import { TOP_EDGE } from '../../src/domain/construction/top-edge-methods';
import { builtMethodKeys } from '../../src/domain/construction/piece-methods';
import { FURNITURE_LEG_ENTRY } from '../../src/domain/hardware/furniture-legs-hardware';
import { pieceVariant } from '../../src/domain/hardware/piece-variants';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { resolveMaterials } from '../../src/domain/materials/configured-materials';
import { frontStacks, sizingOf } from '../../src/domain/wardrobe/drawer-stacks';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { resolveFronts } from '../../src/domain/wardrobe/front-styles';
import { plinthOf } from '../../src/domain/wardrobe/plinth-values';
import { savedTop, topThicknessMm } from '../../src/domain/wardrobe/top-values';

const { withStyle, styleOf, stylesFor, looksNew } = createStyleChanges({ studioCtx: S }), { newMisfit } = createMisfit({ studioCtx: S });
const styles: readonly PieceStyle[] = PIECE_STYLES, style = (key: typeof PIECE_STYLES[number]['key']) => styles.find(s => s.key === key)!;
function room(preset?: string) {
  const scene = startingScene(), said: string[] = [];
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx: S, report: (m: string) => said.push(m), announce: (m: string) => said.push(m), checkpoint: () => { steps++; }, discardCheckpoint: () => { steps--; } } as never);
  const piece = (preset ? commands.addCabinet(false, 'regular', undefined, presetChoice(S, preset)) : commands.addCabinet(false, 'regular')) as EditorCabinet;
  scene.wardrobes = scene.wardrobes.filter(p => p === piece); scene.activeWardrobe = piece.id;
  return { scene, commands, piece, said, steps: () => steps };
}
const at = (piece: EditorCabinet, design: EditorDesign) => ({ pieces: [{ id: 1, name: 'P', x: 0, y: piece.y || 0, z: 0, angle: 0, design }] }) as never;
const inside = (d: EditorDesign) => d.secs.map(bay => bay.map(it => [it.k, it.purpose, it.boxes]));
const said = (notes: Parameters<typeof styleNoteText>[0][]) => notes.map(styleNoteText).join(' ');
const sizing = (d: EditorDesign) => sizingOf(d, frontStacks(S, d));
/** What a style is seen by: its top, what it stands on, fronts, handles, drawers and boards. */
const seen = (d: EditorDesign) => {
  const { frontDecorId, carcassDecorId, handleKind, handleFinish } = resolveMaterials(d), { style: front } = resolveFronts(S, d);
  return { top: [topThicknessMm(S, d), savedTop(d, 'topFrontReachMm'), savedTop(d, 'topSideReachMm') ?? 0, builtMethodKeys(d)[TOP_EDGE.key]], legs: onFurnitureLegs(d) ? [pieceVariant(S, d, FURNITURE_LEG_ENTRY).key, plinthOf(d) * 10] : null,
    front, handle: [handleKind, handleFinish], boards: [carcassDecorId, frontDecorId] };
};

test('styles · each is offered with a picture of our own, and the three differ in shape, not in colour alone', () => {
  assert.deepEqual(offeredPieceStyles(S).map(s => s.key), styles.map(s => s.key));
  for (const s of styles) assert.ok(existsSync('public' + s.picture), s.key);
  for (const part of ['top', 'legs', 'handle'] as const) {
    const each = styles.map(s => JSON.stringify(part === 'handle' ? [s.handle.kind, s.handle.finish] : s[part]));
    assert.equal(new Set(each).size, styles.length, `${part}: ${each.join(' ')}`);
  }
});

// One of each way a piece takes a style: whole; low; open to the floor; on the wall; tall; behind glass; a wardrobe.
const CASES: readonly (readonly [preset: string | undefined, says: RegExp])[] = [
  ['sideboard', /^$/], ['chest', /^$/], ['tv-unit', /^Legs 10 cm tall: the inside gives no more\.( Top 25 mm: it holds what stands on it\.)?$/], ['storage-bench', /^(Stronger legs: .* )?Legs 10 cm tall: the inside gives no more\./], ['desk', /^Legs do not fit here: the base stays\.$/],
  ['wall-cupboard', /^On the wall it takes no legs, and its top stays\.$/], ['bookcase', /^A tall piece keeps its base and top\.$/], ['drinks-cabinet', /^Glass and mirror doors stay\.$/],
  [undefined, /^A tall piece keeps its base and top\.$/],
];
for (const [preset, says] of CASES) test(`styles · a ${preset ?? 'wardrobe'} in each: nothing wrong with it, its size and inside kept, twice is once, one after another is the last alone`, () => {
  const { scene, piece } = room(preset), was = structuredClone(piece.state), where = { y: piece.y || 0 };
  const faults = (d: EditorDesign) => new Set(verifyPiece(S, makePiece(S, at(piece, d), 1)!).map(f => f.kind)), findings = (d: EditorDesign) => new Set(evaluate(S, buildModel(S, at(piece, d))).findings.map(f => `${f.severity} ${f.title.replace(/[\d.,]+/g, '#')}`));
  const hadFaults = faults(was), hadFindings = findings(was), made = new Map<string, EditorDesign>();
  assert.equal(styleOf(was, where), null, 'as it was added it is in none');
  for (const s of styles) {
    const { design, notes } = withStyle(piece.state, s, where);
    made.set(s.key, design);
    assert.match(said([...notes]), says, s.key);
    assert.deepEqual([design.w, design.h, design.d, inside(design)], [was.w, was.h, was.d, inside(was)], s.key);
    assert.deepEqual([...faults(design)].filter(f => !hadFaults.has(f)), [], s.key);
    assert.deepEqual([...findings(design)].filter(f => !hadFindings.has(f)), [], s.key);
    const after = structuredClone(scene); after.wardrobes[0]!.state = structuredClone(design) as never;
    assert.equal(newMisfit(scene, after), null, s.key);
    assert.equal(styleOf(design, where)?.style.key, s.key, 'its card is marked');
  }
  assert.deepEqual(piece.state, was, 'the piece itself is not touched');
  for (const a of styles) for (const b of styles) assert.deepEqual(seen(withStyle(made.get(a.key)!, b, where).design), seen(made.get(b.key)!), `${a.key}, then ${b.key}`);
});

test('styles · a sideboard takes every part of one, and nothing of the one before stays', () => {
  const { piece } = room('sideboard'), classic = withStyle(piece.state, style('classic')).design, modern = withStyle(classic, style('calm-modern')).design;
  const { top, legs } = style('classic');
  assert.deepEqual(seen(classic).top, [top.thicknessMm, top.frontMm, top.sideMm, top.edge]);
  assert.deepEqual(seen(classic).legs, [legs.product, legs.heightMm]);
  assert.equal(sizing(classic), style('classic').drawers);
  assert.deepEqual(seen(modern).top, [18, 0, 0, 'square']);
  assert.equal(sizing(modern), 'equal');
  assert.equal(modern.construction?.legFinish, undefined, 'the colour of wooden legs goes with them');
});

test('styles · a low piece takes lower legs where only they leave its drawers the room for a top that is seen', () => {
  for (const key of ['calm-modern', 'scandinavian', 'classic'] as const) {
    const tv = withStyle(room('tv-unit').piece.state, style(key)).design, bench = withStyle(room('storage-bench').piece.state, style(key));
    assert.equal(savedTop(tv, 'topFrontReachMm'), style(key).top.frontMm, key);
    // No legs of any height leave a bench 45 cm high that room: its top stays plain, and that is said.
    assert.deepEqual([savedTop(bench.design, 'topFrontReachMm'), savedTop(bench.design, 'topSideReachMm')], [undefined, undefined], key);
    assert.match(said([...bench.notes]), /The top stays behind the fronts\./);
  }
});

test('styles · what a person changes after it takes the mark off its card; the same again puts it back', () => {
  const { commands, piece } = room('sideboard'), key = 'scandinavian';
  assert.ok(looksNew(piece.state));
  assert.deepEqual(commands.styleMark([piece.id]), { style: null, notes: [] });
  commands.setPieceStyle([piece.id], key);
  assert.ok(!looksNew(piece.state));
  assert.equal(commands.styleMark([piece.id]).style, key);
  const inStyle = structuredClone(piece.state);
  for (const change of [() => commands.setLegs({ finish: 'black' }), () => commands.setTop({ frontMm: 20 }), () => commands.setPieceStand('plinth')]) {
    assert.ok(change());
    assert.equal(commands.styleMark([piece.id]).style, null);
    piece.state = structuredClone(inStyle);
    assert.equal(commands.styleMark([piece.id]).style, key);
  }
  // What is only looked at is no change.
  piece.state.sel = 1; assert.equal(commands.styleMark([piece.id]).style, key);
});

test('styles · a front of its own goes, glass and mirror stay', () => {
  const { piece } = room('sideboard'), glass = S.offered('materials').find(m => m.item.category === 'glass_mirror')!.item.id;
  piece.state.fronts = { ...piece.state.fronts, leaves: { '1.0.0': { style: 'shaker', handle: 'knob' }, '2.0.0': { decor: glass } } } as never;
  const { design, notes } = withStyle(piece.state, style('calm-modern'));
  assert.deepEqual(design.fronts?.leaves, { '2.0.0': { decor: glass } });
  assert.match(said([...notes]), /Glass and mirror doors stay/);
});

test('styles · a kitchen unit takes none', () => {
  const { commands } = room(), unit = commands.addKitchenUnit('base')!;
  assert.deepEqual(stylesFor(unit.state), []);
});
