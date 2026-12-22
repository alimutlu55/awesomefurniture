// What stands on a shelf and whether the shelf carries it (engine/physics): a storage preset says what its shelves are for.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { PIECE_PRESETS, type PiecePreset } from '../../src/domain/furniture/piece-presets';
import { takesPurpose } from '../../src/domain/wardrobe/fittings';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { designToSketch } from '../../src/domain/sketch/sketch-read';
import { sketchToDesign } from '../../src/domain/sketch/sketch-design';

const PRESETS: readonly PiecePreset[] = PIECE_PRESETS;
const shelvesOf = (design: EditorDesign) => design.secs.slice(0, design.n).flat().filter(it => it.k === 'shelf');

test('a storage preset with shelves says what they are for, and a new piece\'s shelves are for that', () => {
  for (const preset of PRESETS) {
    const shelves = shelvesOf(createEditorState(PLATFORM_STUDIO, preset.id));
    if (!shelves.length) continue;
    assert.ok(preset.keeps, `${preset.id}: says what its shelves are for`);
    assert.ok(takesPurpose('shelf', preset.keeps), `${preset.id}: a shelf may be for ${preset.keeps}`);
    for (const it of shelves) assert.equal(it.purpose, preset.keeps, preset.id);
  }
  const keeps = Object.fromEntries(PRESETS.map(p => [p.id, p.keeps]));
  for (const id of ['bookcase', 'bookcase-cupboard', 'wall-shelves', 'wall-cupboard', 'toy-storage']) assert.equal(keeps[id], 'books', id);
  for (const id of ['display-cabinet', 'sideboard']) assert.equal(keeps[id], 'dishes', id);
  assert.equal(keeps['drinks-cabinet'], 'drinks');
  // Its drawers stay for what a drawer is usually for: what a sideboard keeps is on its shelves.
  const drawers = createEditorState(PLATFORM_STUDIO, 'sideboard').secs.flat().filter(it => it.k === 'drawer');
  assert.ok(drawers.length && drawers.every(it => it.purpose === 'folded'));
});

test('a bookcase from before its shelves were for books keeps them as they are, redrawn as the same shelves', () => {
  const fresh = createEditorState(PLATFORM_STUDIO, 'bookcase');
  const old = { ...fresh, secs: fresh.secs.map(items => items.map(it => ({ ...it, purpose: 'accessories' as const }))) };
  const read = designToSketch(PLATFORM_STUDIO, old, () => true);
  assert.ok(read.ok);
  assert.deepEqual(sketchToDesign(PLATFORM_STUDIO, read.sketch, () => true, old, []).design.secs, old.secs);
  assert.ok(!JSON.stringify(read.sketch).includes('"fittings"'), 'read as shelves, not as fittings one by one');
});
