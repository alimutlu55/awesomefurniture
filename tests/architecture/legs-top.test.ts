import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { SPEC_STEPS } from '../../src/application/spec/spec-steps';
import { personTools } from '../../src/domain/wardrobe/contextual-actions.js';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createPresetDesign } from '../../src/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { pieceCapabilities } from '../../src/domain/furniture/part-capabilities';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

test('Legs & top is a tool of wardrobes and storage pieces, not of a kitchen cabinet, whose base and top are its row\'s', () => {
  assert.equal(pieceCapabilities(S, createEditorState(S) as EditorDesign).legsTop, true);
  assert.equal(pieceCapabilities(S, createPresetDesign(S, 'sideboard')!).legsTop, true);
  assert.ok(!pieceCapabilities(S, createKitchenDesign(S, 'base')).legsTop);
});

test('what a person sets in Legs & top an assistant sets with a step named for it', () => {
  assert.ok(personTools().includes('piece:legs-top'));
  assert.deepEqual(SPEC_STEPS.filter(step => step.tools.includes('piece:legs-top')).map(step => step.key).sort(), ['filler-strip', 'stand', 'top']);
});
