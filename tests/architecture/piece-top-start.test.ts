/**
 * A top that comes with the piece, and one that stays with it: a studio whose pieces start with a thicker top opens them in
 * their own proportions (domain/furniture/new-storage-piece.ts), and a piece drawn again in Sketch, reset or given a shaped
 * top and taken back keeps the top it had.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { completeProfile } from '../helpers/complete-profile';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createSketchCommands } from '../../src/application/commands/sketch-commands';
import { startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { atHeight } from '../../src/domain/furniture/height-share';
import { PIECE_PRESETS, presetChoice } from '../../src/domain/furniture/piece-presets';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { frontStacks, sizingOf } from '../../src/domain/wardrobe/drawer-stacks';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { topReach } from '../../src/domain/wardrobe/top-reach';

function added(preset: string, studio = S) {
  const scene = startingScene() as EditorScene, said: string[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: studio, report: m => { said.push(m); } });
  scene.wardrobes = [];
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(studio, preset as never))!;
  return { commands, piece, design: piece.state as EditorDesign, said };
}
const faults = (design: EditorDesign, studio = S) => verifyPiece(studio, makePiece(studio, { pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design }] } as never, 1)!).map(d => d.what);
const heights = (design: EditorDesign) => design.secs.map(bay => bay.map(it => [it.k, Math.round(it.h * 100) / 100]));

test('a studio whose tops start thick and standing out opens every storage piece in proportion, with nothing to say', () => {
  const profile = completeProfile({ studio: { name: 'Thick Tops' }, parameters: {
    topThickness: { values: [38], defaults: { wardrobe: 38 } }, topFrontReach: { min: 0, max: 30, defaults: { wardrobe: 20 } }, topSideReach: { min: 0, max: 30, defaults: { wardrobe: 10 } },
  } } as never);
  const studio = studioContext(catalogFromSource({ business: 'thick-tops', profile: profile as never }));
  for (const { id } of PIECE_PRESETS) {
    const own = added(id, studio), plain = added(id), top = cabinetBoards(studio, own.design).find(b => b.role === 'top')!;
    assert.deepEqual(own.said, [], `${id} opens as it is, nothing squeezed`);
    assert.deepEqual(faults(own.design, studio), [], id);
    assert.equal(own.design.h, plain.design.h, id);
    // Its drawers are too low to give up 20 mm and stay alike: it opens under a top as thick as its sides.
    assert.ok(Math.abs(top.y1 - top.y0 - (id === 'storage-bench' ? 1.8 : 3.8)) < 1e-9, id);
    assert.deepEqual(topReach(studio, own.design), { front: 2, side: 1 }, id);
    assert.deepEqual(own.design.cableHoles, plain.design.cableHoles, `${id}: its cable hole goes through the thick top`);
    assert.deepEqual(sizingOf(own.design, frontStacks(studio, own.design)), sizingOf(plain.design, frontStacks(S, plain.design)), `${id}: drawers in the proportions they are drawn in`);
  }
});

test('a piece made at a person\'s height shares its inside under its own top', () => {
  const { commands, design } = added('desk');
  assert.ok(commands.setTop({ thicknessMm: 38, frontMm: 20 }));
  const taller = atHeight(S, design, design.h + 6)!, top = cabinetBoards(S, taller).find(b => b.role === 'top')!;
  assert.ok(Math.abs(top.y1 - top.y0 - 3.8) < 1e-9 && Math.abs(top.y1 - taller.h) < 1e-9);
  assert.deepEqual(faults(taller), []);
  const fronts = cabinetBoards(S, taller).filter(b => b.name === 'Drawer front').map(b => b.y1 - b.y0);
  assert.ok(fronts.length > 1 && Math.max(...fronts) - Math.min(...fronts) <= .1 + 1e-9, fronts.join());
});

test('a piece drawn again in Sketch keeps its top and what stands under it', () => {
  for (const id of ['sideboard', 'chest', 'bookcase', 'tall-cupboard']) {
    const { commands, piece } = added(id);
    assert.ok(commands.setTop({ thicknessMm: 38, frontMm: 20, sideMm: 20, edge: 'slanted' }), id);
    const saved = JSON.stringify(piece.state.construction), before = heights(piece.state);
    const sketch = createSketchCommands({ active: () => piece as never, checkpoint() {}, studioCtx: S }), read = sketch.read();
    assert.ok(read.ok, id);
    assert.deepEqual(sketch.redraw(read.sketch), [], id);
    assert.equal(JSON.stringify(piece.state.construction), saved, id);
    assert.deepEqual(heights(piece.state), before, id);
    assert.deepEqual(faults(piece.state), [], id);
  }
});

test('under a sloped top the settings of a level one wait, and come back with it', () => {
  const { commands, piece } = added('tall-cupboard');
  assert.ok(commands.setTop({ thicknessMm: 38, frontMm: 20, sideMm: 20 }));
  const top = () => cabinetBoards(S, piece.state).find(b => b.role === 'top')!;
  assert.ok(commands.applyShapeTemplate('sloped'));
  assert.deepEqual(topReach(S, piece.state), { side: 0 });
  assert.ok(Math.abs(top().cut.thickness - 1.8) < 1e-9, 'a sloped top is cut from the carcass\'s boards');
  assert.ok(commands.applyShapeTemplate('regular'));
  assert.deepEqual(topReach(S, piece.state), { front: 2, side: 2 });
  assert.ok(Math.abs(top().y1 - top().y0 - 3.8) < 1e-9);
  assert.deepEqual(faults(piece.state), []);
});
