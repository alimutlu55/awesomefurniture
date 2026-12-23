import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { SPEC_STEPS } from '../../src/spec/application/spec-steps';
import { personTools } from '../../src/layout/domain/pieces/contextual-actions.js';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createPresetDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { pieceCapabilities } from '../../src/furniture/domain/part-capabilities';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

test('Legs & top is a tool of wardrobes and storage pieces, not of a kitchen cabinet, whose base and top are its row\'s', () => {
  assert.equal(pieceCapabilities(S, createEditorState(S) as EditorDesign).legsTop, true);
  assert.equal(pieceCapabilities(S, createPresetDesign(S, 'sideboard')!).legsTop, true);
  assert.ok(!pieceCapabilities(S, createKitchenDesign(S, 'base')).legsTop);
});

test('what a person sets in Legs & top an assistant sets with a step named for it', () => {
  assert.ok(personTools().includes('piece:legs-top'));
  assert.deepEqual(SPEC_STEPS.filter(step => step.tools.includes('piece:legs-top')).map(step => step.key).sort(), ['filler-strip', 'stand', 'top']);
});
