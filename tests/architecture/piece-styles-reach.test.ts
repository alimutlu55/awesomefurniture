// Finished styles beyond one piece: several at once, a kitchen among them, what stands beside, a business's own and one that
// offers none, an agent's step, and saved and opened again.
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createStyleChanges, styleNoteText } from '../../src/application/commands/style-changes';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorCabinet } from '../../src/application/projects/editor-scene';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { studioContext, type StudioContext } from '../../src/domain/catalog/studio-context';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { offeredPieceStyles, PIECE_STYLES } from '../../src/domain/furniture/piece-styles';
import { onFurnitureLegs } from '../../src/domain/furniture/stand-choice';
import { createProject } from '../../src/domain/project/project';
import { savedTop, topThicknessMm } from '../../src/domain/wardrobe/top-values';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { completeProfile } from '../helpers/complete-profile';
import { PLATFORM_OFFER } from './platform-offer';

function room(studioCtx: StudioContext, ...presets: string[]) {
  const scene = startingScene(), said: string[] = [];
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx, report: (m: string) => said.push(m), announce: (m: string) => said.push(m), checkpoint: () => { steps++; }, discardCheckpoint: () => { steps--; } } as never);
  scene.wardrobes = [];
  const pieces = presets.map(preset => commands.addCabinet(false, 'regular', undefined, presetChoice(studioCtx, preset)) as EditorCabinet);
  return { scene, commands, pieces, said, steps: () => steps };
}

test('styles · on several pieces it is one undo step and one card is marked; a kitchen unit among them stays', () => {
  const { scene, commands, pieces, steps } = room(S, 'sideboard', 'chest', 'bookcase'), unit = commands.addKitchenUnit('base')!, ids = scene.wardrobes.map(p => p.id);
  scene.wardrobes.forEach((p, i) => { p.x = i * 300; });
  const kitchen = JSON.stringify(unit.state), before = steps();
  const styled = commands.setPieceStyle(ids, 'classic');
  assert.deepEqual(styled.map(p => p.id), pieces.map(p => p.id));
  assert.equal(steps(), before + 1);
  assert.equal(JSON.stringify(unit.state), kitchen);
  assert.deepEqual(commands.styleMark(ids), { style: 'classic', notes: [{ kind: 'tall' }] });
  assert.deepEqual(commands.setPieceStyle(ids, 'classic'), [], 'the same again changes nothing');
  assert.equal(steps(), before + 1, 'and is no undo step');
  commands.setPieceStyle([pieces[0]!.id], 'calm-modern');
  assert.equal(commands.styleMark(ids).style, null, 'they are no longer all in one');
  assert.deepEqual(commands.pieceStyles([unit.id]), [], 'no cards for a kitchen unit alone');
});

test('styles · beside another piece the top stays level at the sides, and the line says why', () => {
  const { commands, pieces } = room(S, 'sideboard', 'chest'), [left, right] = pieces as [EditorCabinet, EditorCabinet];
  Object.assign(right, { x: left.x + (left.state.w + right.state.w) / 2, z: left.z - (left.state.d - right.state.d) / 2, angle: left.angle });
  const { notes } = commands.setPieceStyle([left.id], 'classic')[0]!;
  assert.deepEqual(notes.map(styleNoteText), ['Top level with the sides: something stands beside it.']);
  assert.deepEqual([topThicknessMm(S, left.state), savedTop(left.state, 'topFrontReachMm'), savedTop(left.state, 'topSideReachMm') ?? 0], [38, 20, 0]);
  assert.equal(commands.styleMark([left.id]).style, 'classic');
});

test('styles · a studio that offers none shows no cards and refuses one; one with its own styles builds them', () => {
  const source = { business: 'minimal', profile: JSON.parse(readFileSync('tests/fixtures/businesses/minimal.json', 'utf8')), assets: '/' };
  const minimal = studioContext(catalogFromSource(source as never), source as never);
  assert.deepEqual(offeredPieceStyles(minimal), []);
  const own = { id: 'workshop', name: 'Workshop', basedOn: 'scandinavian', legs: 'square-leg', topThicknessMm: 38, handle: 'knob' };
  const resolved = resolveCatalog(completeProfile({ collections: { 'piece-styles': { allow: ['classic'], own: [own] } } }) as never, { business: 'acme' });
  assert.ok(resolved.ok, JSON.stringify(resolved));
  const acme = studioContext(resolved.catalog as never), offered = offeredPieceStyles(acme), mine = offered.find(s => s.name === 'Workshop')!;
  assert.deepEqual(offered.map(s => s.name), ['Classic', 'Workshop']);
  assert.deepEqual([mine.legs, mine.top.thicknessMm, mine.handle, mine.fronts, mine.picture], [{ product: 'square-leg', heightMm: 150, finish: 'oak' }, 38, { kind: 'knob', sizeMm: undefined, finish: 'matte_black' }, PIECE_STYLES[1].fronts, undefined]);
  const { commands, pieces } = room(acme, 'sideboard');
  assert.equal(commands.setPieceStyle([pieces[0]!.id], mine.key).length, 1);
  assert.equal(commands.styleMark([pieces[0]!.id]).style, mine.key);
  const refused = room(acme, 'sideboard');
  assert.deepEqual(refused.commands.setPieceStyle([refused.pieces[0]!.id], 'calm-modern'), []);
  assert.match(refused.said.at(-1)!, /not offered here/);
});

test('styles · a style whose board, handle or leg a business leaves out is not offered', () => {
  for (const [collection, declined] of [['handles', 'knob'], ['furniture-legs', 'turned-leg'], ['materials', 'egger-u699-st9']] as const) {
    const resolved = resolveCatalog(completeProfile({ collections: { [collection]: { allow: S.offered(collection).map(e => (e.item as { id?: string; key?: string }).id ?? (e.item as { key: string }).key).filter(id => id !== declined) } } }) as never, { business: 'acme' });
    assert.ok(resolved.ok, JSON.stringify(resolved));
    assert.deepEqual(offeredPieceStyles(studioContext(resolved.catalog as never)).map(s => s.key), ['calm-modern', 'scandinavian'], collection);
  }
});

test('styles · an agent puts one on, is told what each sets and what the piece took otherwise', () => {
  const { parseDesignSpec } = createDesignSpecCodec({ studioCtx: S });
  const build = (piece: string, ...steps: object[]) => buildFromSpec(parseDesignSpec({ specVersion: 1, storage: [{ piece, steps }] }), 'p', { offer: PLATFORM_OFFER });
  const done = build('sideboard', { do: 'style', style: 'classic' });
  assert.ok(done.ok, JSON.stringify(done));
  const [piece] = done.report.wardrobes;
  assert.deepEqual([piece!.legs?.style, piece!.topBoard?.thicknessMm, piece!.topBoard?.pastFrontsMm, piece!.topBoard?.pastSidesMm], ['turned-leg', 38, 20, 20]);
  assert.ok(!(piece!.warnings ?? []).some(w => /Style/.test(w)));
  const bench = build('storage-bench', { do: 'style', style: 'scandinavian' });
  assert.ok(bench.ok);
  assert.ok(bench.report.wardrobes[0]!.warnings!.some(w => /^Style "scandinavian": .*Legs 10 cm tall/.test(w)), JSON.stringify(bench.report.wardrobes[0]!.warnings));
  const wrong = build('sideboard', { do: 'style', style: 'baroque' });
  assert.ok(!wrong.ok);
});

test('styles · nothing is saved of which it is: opened again, the piece is in the same one', () => {
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: S }), { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: S }), { styleOf } = createStyleChanges({ studioCtx: S });
  const { scene, commands, pieces } = room(S, 'sideboard');
  for (const { key } of PIECE_STYLES) {
    commands.setPieceStyle([pieces[0]!.id], key);
    const text = serializeProject(sceneToProject(createProject('styles', 'Styles'), scene));
    assert.ok(!text.includes(key), 'the file does not name it');
    const { state } = projectToScene(deserializeProject(text))!.wardrobes[0]!;
    assert.ok(onFurnitureLegs(state)); assert.equal(styleOf(state)?.style.key, key);
  }
});
