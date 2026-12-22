import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createEditNotice, readingTime } from '../../src/presentation/editor/edit-notice';

/** What the editor says over the room, held by its one rule: who hears it, how long it stays, and that a drag says it once. */
function room() {
  type Fake = { textContent: string; className: string; children: Fake[]; attributes: Record<string, string>; writes: number };
  const element = (): Fake => ({ textContent: '', className: '', children: [], attributes: {}, writes: 0,
    setAttribute(this: Fake, name: string, value: string) { this.attributes[name] = value; },
    append(this: Fake, ...all: Fake[]) { this.children.push(...all); },
    replaceChildren(this: Fake, ...all: Fake[]) { this.children = all; this.writes++; } }) as Fake;
  const app = element(), heard: Record<string, () => void> = {};
  let now = 0, id = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  const { say } = createEditNotice({ app, document: { createElement: element }, window: {}, lifetime: {
    listen: (_target: unknown, type: string, handler: () => void) => { heard[type] = handler; },
    timeout: (run: () => void, delay: number) => { timers.set(++id, { at: now + delay, run }); return id; },
    cancelTimeout: (timer: number) => { timers.delete(timer); },
  } } as unknown as Parameters<typeof createEditNotice>[0]);
  const region = app.children[0]!;
  return { say, app, region, press: () => heard.pointerdown!(), letGo: () => heard.pointerup!(),
    lines: () => region.children[0]?.children.map(line => line.textContent) ?? [],
    after(ms: number) { now += ms; for (const [key, timer] of [...timers]) if (timer.at <= now) { timers.delete(key); timer.run(); } } };
}

test('the region a screen reader listens to is there before anything is said, and each message is put in it once', () => {
  const { say, app, region, lines } = room();
  assert.equal(app.children.length, 1);
  assert.deepEqual([region.attributes['role'], region.attributes['aria-live'], region.attributes['aria-atomic']], ['status', 'polite', 'true']);
  assert.deepEqual(lines(), []);
  say('No room here.');
  assert.deepEqual(lines(), ['No room here.']);
  say(['A shelf was moved.', 'A drawer was taken out.']);
  assert.deepEqual(lines(), ['A shelf was moved.', 'A drawer was taken out.'], 'the next takes its place');
  assert.equal(region.writes, 2);
  assert.equal(app.children.length, 1, 'and there is never a second region');
});

test('a message stays as long as it takes to read, and longer where it is asked to', () => {
  const short = 'No room here.', long = 'The section open to the floor has its floor board back: the new layout stands on it. '.repeat(2);
  assert.ok(readingTime(long) > readingTime(short));
  const { say, lines, after } = room();
  say(short); after(readingTime(short) - 1);
  assert.equal(lines().length, 1);
  after(1);
  assert.equal(lines().length, 0, 'gone once read');
  say(long); after(readingTime(short));
  assert.equal(lines().length, 1);
  say(short, 12000); after(11999);
  assert.equal(lines().length, 1);
});

test('the same message asked for again stays and is not read out twice; once gone it is said again', () => {
  const { say, region, lines, after } = room(), said = 'Narrowest width that keeps all your modules: 102 cm';
  say(said); after(3000); say(said); after(readingTime(said) - 1);
  assert.deepEqual(lines(), [said], 'its time starts again');
  assert.equal(region.writes, 1);
  after(1); say(said);
  assert.deepEqual(lines(), [said]);
});

test('a drag that asks on every move says its first message at once and its last when it is let go', () => {
  const { say, region, lines, press, letGo } = room();
  press();
  for (let width = 100; width < 160; width++) say(`Widest: ${width} cm`);
  assert.deepEqual(lines(), ['Widest: 100 cm']);
  assert.equal(region.writes, 1);
  letGo();
  assert.deepEqual(lines(), ['Widest: 159 cm']);
  assert.equal(region.writes, 2);
  press(); say('No room here.'); say('Too high.'); say('No room here.'); letGo();
  assert.deepEqual(lines(), ['No room here.'], 'back at what it first said, there is nothing more to say');
  say('Nothing to undo'); say('Open the doors before moving items.');
  assert.deepEqual(lines(), ['Open the doors before moving items.'], 'two taps, one after another: each at once');
});

test('no message is for one screen size, and none is hidden while a size is set', () => {
  const folder = 'src/presentation/editor/';
  for (const file of readdirSync(folder).filter(name => name.endsWith('.css'))) {
    const css = readFileSync(folder + file, 'utf8');
    for (const [rule, body] of [...css.matchAll(/([^{}]*\.edit-notice[^{}]*)\{([^}]*)\}/g)].map(found => [found[1]!, found[2]!] as const))
      assert.doesNotMatch(body, /display:\s*none|visibility:\s*hidden/, `${file}: ${rule.trim()}`);
  }
});
