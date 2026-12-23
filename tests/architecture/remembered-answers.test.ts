// What the app remembers instead of working it out again never outlives a change: an answer for a design the editor has
// just changed in place is the answer for a copy of that design nobody has asked about yet. And one answer that goes to
// several readers cannot be changed by one of them.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMakeCommands } from '../../src/application/commands/make-commands';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createEditorState } from '../../src/application/projects/editor-state';
import { type Construction, constructionOf, DEFAULT_CONSTRUCTION } from '../../src/domain/make/make-construction';

/** A copy of a design that shares no object with it, so nothing can be remembered for it. */
const unasked = <T>(value: T): T => JSON.parse(JSON.stringify(value));
/** Every object in a value, itself included. */
const objectsIn = (value: unknown): object[] => typeof value === 'object' && value !== null ? [value, ...Object.values(value).flatMap(objectsIn)] : [];

test('a piece\'s construction is read again when a command gives the piece another one', () => {
  const state = createEditorState(PLATFORM_STUDIO), scene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state }] } as EditorScene;
  const make = createMakeCommands(PLATFORM_STUDIO, () => scene, { checkpoint() {}, report() {}, limits: PLATFORM_STUDIO.limits,
    materials: PLATFORM_STUDIO.offered('materials').map(entry => entry.item), methods: PLATFORM_STUDIO });
  const before = constructionOf(state), said: Construction[] = [before];
  for (const change of [{ back: 'grooved' }, { joints: 'cam' }, { shelfThicknessMm: 25 }, { drawerThicknessMm: 15 }, { back: 'nailed', joints: 'dowel' }] as const) {
    assert.equal(make.setConstruction(1, change), true, JSON.stringify(change));
    const now = constructionOf(state);
    assert.deepEqual(now, constructionOf(unasked(state)), JSON.stringify(change));
    for (const [key, value] of Object.entries(change)) assert.equal(now[key as keyof Construction], value);
    said.push(now);
  }
  assert.equal(new Set(said.map(c => JSON.stringify(c))).size, said.length, 'each change reads as another construction');
  assert.deepEqual(before, constructionOf(unasked(createEditorState(PLATFORM_STUDIO))), 'an answer given earlier still says what it said');
});

test('a piece without a construction of its own, or with one nothing knows, reads the defaults', () => {
  const read = (construction: unknown) => constructionOf({ construction } as Pick<EditorState, 'construction'>);
  for (const nothing of [undefined, null, {}, 0, '', 'cam', { joints: 'glue', back: 'none', shelfThicknessMm: 18, stockBacked: [], methods: {}, hardware: null }]) {
    assert.deepEqual(read(nothing), DEFAULT_CONSTRUCTION, JSON.stringify(nothing));
  }
});

test('a construction handed out cannot be changed, nor what is saved on the piece be frozen by reading it', () => {
  const saved = { joints: 'cam', back: 'grooved', stockBacked: ['back', 'shelf'], fittingHeightsMm: { drawer: { min: 180, max: 250 } },
    sizeLimitsMm: { kind: 'wardrobe', w: { min: 500 } }, methods: { corner: 'mitre' }, hardware: { handle: 'bar' } } as unknown as Construction;
  const whole = JSON.stringify(saved), answer = constructionOf({ construction: saved });
  assert.deepEqual(objectsIn(answer).filter(o => !Object.isFrozen(o)), []);
  assert.equal(objectsIn(answer).length, 8, 'the answer itself and every record and list in it');
  assert.deepEqual(objectsIn(saved).filter(o => Object.isFrozen(o)), []);
  assert.equal(JSON.stringify(saved), whole);
  const copy = { ...answer, methods: { ...answer.methods, corner: 'square' } };
  assert.equal(constructionOf({ construction: copy }).methods?.corner, 'square');
  assert.equal(constructionOf({ construction: saved }).methods?.corner, 'mitre');
});
