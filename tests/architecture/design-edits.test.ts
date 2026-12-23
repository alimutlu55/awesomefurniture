import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesignEdits, type EditRules } from '../../src/editing/application/history/design-edits';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';

/**
 * The one way in for every edit: whoever makes one takes a checkpoint, and from there on nobody has to think of anything.
 * The design here is one number and what is chosen in it; the rules take something along over ten, and refuse thirteen.
 */
interface Design { n: number; chosen?: string; also?: number }
function editor(rules: Partial<EditRules<string>> = {}) {
  let scene = { n: 1, wardrobes: [] } as unknown as EditorScene & Design;
  const heard: string[] = [], model = { get scene() { return scene; }, snapshot: () => JSON.stringify(scene), restore: (raw: string) => { scene = JSON.parse(raw) as typeof scene; } };
  const n = (of: EditorScene) => (of as unknown as Design).n;
  const edits = createDesignEdits<string>(model, {
    sameDesign: (before, after) => n(before) === n(after),
    follow: (_, after) => n(after) === 13 ? { refused: 'no thirteen' } : n(after) > 10 ? (Object.assign(after, { also: n(after) }), { changed: true, said: ['also'] }) : { changed: false, said: [] },
    ...rules,
  }, { refused: why => heard.push('refused: ' + why), followed: said => heard.push('followed: ' + said.join()), first: () => heard.push('first') });
  edits.changes.listen(() => heard.push(`told of ${scene.n}`));
  const set = (to: number) => { edits.history.checkpoint(); scene.n = to; return to; };
  const commands = edits.telling({ set, both: (a: number, b: number) => { commands.set(a); commands.set(b); }, looks: () => scene.n,
    comesToNothing: () => { edits.history.checkpoint(); edits.history.discardCheckpoint(); }, breaks: () => { set(3); throw new Error('broken'); } });
  return { ...edits, heard, commands, set, design: (): Design => scene, choose: (what: string) => { scene.chosen = what; } };
}
const done = () => new Promise<void>(end => { setImmediate(end); });

test('a command tells who listens before it returns, and once', async () => {
  const e = editor();
  assert.equal(e.commands.set(2), 2);
  assert.deepEqual(e.heard, ['told of 2']);
  await done();
  assert.deepEqual(e.heard, ['told of 2', 'first']);
});

test('commands that one command runs are one edit: told once, when it is done', async () => {
  const e = editor();
  e.commands.both(2, 3);
  await done();
  assert.deepEqual(e.heard, ['told of 3', 'first']);
});

test('what only looks, or comes to nothing, tells nobody', async () => {
  const e = editor();
  assert.equal(e.commands.looks(), 1);
  e.commands.comesToNothing();
  await done();
  assert.deepEqual([e.heard, e.history.undoCount], [[], 0]);
});

test('an edit that nobody told of is told once what is running is done', async () => {
  const e = editor();
  e.set(2);
  assert.deepEqual(e.heard, []);
  await done();
  assert.deepEqual(e.heard, ['told of 2', 'first']);
});

test('one that was shown already is not told again', async () => {
  const e = editor();
  e.set(2); e.changes.tell();
  await done();
  assert.deepEqual(e.heard, ['told of 2', 'first']);
});

test('what is changed after that is told too', async () => {
  const e = editor();
  e.commands.set(2); e.choose('door');
  await done();
  assert.deepEqual(e.heard, ['told of 2', 'told of 2', 'first']);
});

test('who listens may ask what it likes: only an edit is told', async () => {
  const e = editor();
  e.changes.listen(() => { e.commands.looks(); });
  e.commands.set(2);
  await done();
  assert.deepEqual(e.heard, ['told of 2', 'first']);
});

test('a design worked out on a copy is put in as one undo step, and told at once', async () => {
  const e = editor(), copy = { ...e.design(), n: 5 };
  e.history.replaceWith(copy as unknown as EditorScene);
  assert.deepEqual([e.heard, e.design(), e.history.undoCount], [['told of 5'], copy, 1]);
  await done();
  e.history.undo();
  assert.equal(e.design().n, 1);
});

test('an edit that cannot be kept is put back, with no step to undo, and says why', async () => {
  const e = editor();
  e.commands.set(13);
  await done();
  assert.deepEqual([e.design().n, e.history.undoCount, e.edited()], [1, 0, false]);
  assert.deepEqual(e.heard, ['told of 13', 'told of 1', 'refused: no thirteen']);
});

test('what follows an edit is in the same undo step, and is told', async () => {
  const e = editor();
  e.commands.set(12);
  await done();
  assert.deepEqual([e.design().also, e.history.undoCount], [12, 1]);
  assert.deepEqual(e.heard, ['told of 12', 'told of 12', 'followed: also', 'first']);
  e.history.undo();
  assert.deepEqual([e.design().n, e.design().also], [1, undefined]);
});

test('to choose something is no edit', async () => {
  const e = editor();
  e.history.checkpoint(); e.choose('a door');
  await done();
  assert.deepEqual([e.heard, e.edited()], [['told of 1'], false]);
});

test('a design being opened is held to no rule, and one that comes in instead is no edit', async () => {
  const e = editor();
  e.set(13); e.opened();
  await done();
  assert.deepEqual([e.design().n, e.heard], [13, ['told of 13', 'first']]);
  const other = editor();
  other.keepForUndo();
  await done();
  assert.deepEqual([other.heard, other.history.undoCount], [[], 1]);
});

test('a command that breaks off says why itself, and what it had done is told after', async () => {
  const e = editor();
  assert.throws(() => { e.commands.breaks(); }, /broken/);
  assert.deepEqual(e.heard, []);
  await done();
  assert.deepEqual(e.heard, ['told of 3', 'first']);
});

test('a gesture fits what it moved with commands of its own: it is told once, when it is over', async () => {
  const e = editor();
  e.set(2); e.commands.looks();
  assert.deepEqual(e.heard, []);
  e.changes.tell();
  await done();
  assert.deepEqual(e.heard, ['told of 2', 'first']);
});

test('an edit made by who listens is told as well', async () => {
  const e = editor();
  e.changes.listen(() => { if (e.design().n === 2) e.set(3); });
  e.commands.set(2);
  await done();
  assert.deepEqual([e.heard, e.design().n], [['told of 2', 'told of 3', 'first'], 3]);
});

test('an edit of two steps that cannot be kept takes both of them back', async () => {
  const e = editor();
  e.commands.both(2, 13);
  await done();
  assert.deepEqual([e.design().n, e.history.undoCount], [1, 0]);
});

test('who stops listening hears no more', () => {
  const e = editor(), heard: number[] = [], stop = e.changes.listen(() => heard.push(1));
  e.changes.tell(); stop(); e.changes.tell();
  assert.deepEqual(heard, [1]);
});

test('an edit a hand is on changes the design with every move, and is one step to undo once it is let go of', async () => {
  const e = editor(), edit = e.history.begin();
  for (const to of [4, 5]) { edit.restart(); assert.equal(e.design().n, 1, 'each try starts from the design as it was'); e.design().n = to; edit.show(); }
  assert.deepEqual([e.heard, e.history.undoCount], [['told of 4', 'told of 5'], 0]);
  assert.equal(edit.keep(), true);
  assert.deepEqual([e.heard.at(-1), e.history.undoCount], ['told of 5', 1]);
  await done();
  assert.deepEqual(e.heard.slice(2), ['told of 5', 'first'], 'held to the rules like any other');
  e.history.undo();
  assert.equal(e.design().n, 1);
});

test('an edit given up, or that comes to nothing, is no step; whoever listens hears how the design stands', async () => {
  const e = editor(), given = e.history.begin();
  e.design().n = 4; given.cancel();
  assert.deepEqual([e.design().n, e.heard], [1, ['told of 1']]);
  const nothing = e.history.begin();
  e.design().n = 4; e.design().n = 1; e.choose('door');
  assert.equal(nothing.keep(), false, 'to choose something is no edit');
  await done();
  assert.deepEqual([e.design().chosen, e.heard, e.history.undoCount], ['door', ['told of 1', 'told of 1'], 0]);
});

test('an edit dropped leaves the design as it is, with no step of its own', () => {
  const e = editor(), edit = e.history.begin();
  e.history.checkpoint(); e.design().n = 4;
  edit.drop();
  assert.deepEqual([edit.keep(), e.design().n, e.heard, e.history.undoCount], [false, 4, ['told of 4'], 1]);
});

test('an edit ends once: what comes after it does nothing', () => {
  const e = editor(), edit = e.history.begin();
  e.design().n = 4; edit.keep();
  e.design().n = 5; edit.restart(); edit.cancel(); edit.show();
  assert.deepEqual([edit.keep(), e.design().n, e.heard, e.history.undoCount], [false, 5, ['told of 4'], 1]);
});
