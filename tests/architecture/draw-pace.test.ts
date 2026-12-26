import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrawPace } from '../../src/view-3d/presentation/draw-pace';
import { createPicturesUnderway } from '../../src/view-3d/presentation/pictures-underway';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';

/** A graphics card that works on the pictures it is given one after the other, each for `takes` milliseconds. */
function graphicsCard(clock: () => number, takes: number) {
  let free = 0, lost = false;
  const finishedAt = new Map<object, number>();
  const gl = { SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, UNSIGNALED: 4, flush() {}, deleteSync: (mark: object) => { finishedAt.delete(mark); },
    fenceSync: () => { if (lost) return null; const mark = {}; free = Math.max(free, clock()) + takes; finishedAt.set(mark, free); return mark; },
    getSyncParameter: (mark: object) => lost ? null : finishedAt.get(mark)! <= clock() ? 3 : 4 };
  return { underway: createPicturesUnderway(gl as unknown as Parameters<typeof createPicturesUnderway>[0]), waits: () => Math.max(0, free - clock()),
    takeAway: () => { lost = true; } };
}

/** A page whose time passes a sixtieth of a second at a time, and a view in it that `moves` or not. Its graphics card needs
 * `takes` milliseconds for a picture. */
function page(takes = 5) {
  let now = 0, made = 0, moves = false, told: (() => void) | null = null;
  const card = graphicsCard(() => now, takes);
  const frames = new Map<number, () => void>(), timers = new Map<number, { at: number; run(): void }>(), drawn: { now: number; dt: number; calm: boolean }[] = [];
  const lifetime = createEditorLifetime({
    requestFrame: run => { frames.set(++made, () => run(now)); return made as never; }, cancelFrame: id => { frames.delete(id as never); },
    setTimer: (run, delay) => { timers.set(++made, { at: now + delay, run }); return made as never; }, clearTimer: id => { timers.delete(id as never); },
  });
  const signal = () => { const heard = new Set<() => void>(); return { listen(hear: () => void) { heard.add(hear); return () => { heard.delete(hear); }; }, tell() { for (const hear of heard) hear(); } }; };
  const window = new EventTarget(), canvas = new EventTarget(), edits = signal(), renders = signal();
  const start = () => createDrawPace({ lifetime, clock: { now: () => now }, window, canvas, signals: [edits, renders], underway: card.underway,
    draw(time, dt, calm) { drawn.push({ now: time, dt, calm }); card.underway.given(); renders.tell(); told?.(); return moves; } });
  /** Lets `seconds` pass; answers how many times the view was drawn in them. */
  function pass(seconds: number, frame = 1000 / 60) {
    const before = drawn.length, end = now + seconds * 1000;
    while (now < end - .001) {
      now += frame;
      for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.run(); }
      const due = [...frames.values()]; frames.clear();
      for (const run of due) run();
    }
    return drawn.length - before;
  }
  return { start, pass, card, window, canvas, edits, renders, lifetime, drawn, move: (on: boolean) => { moves = on; }, tellInDrawing: (tell: (() => void) | null) => { told = tell; } };
}
/** The same page, its view at rest. */
function resting() { const shown = page(); shown.start(); shown.pass(5); return shown; }

test('the view is drawn from the start, and rests once nothing has happened for two seconds', () => {
  const { start, pass } = page();
  start();
  assert.equal(pass(1), 60);
  assert.ok(pass(2) >= 59, 'to the end of the second second');
  assert.ok(pass(10) <= 10);
});

test('a view at rest is still drawn once a second, so nothing stays unseen for longer', () => {
  const { pass } = resting(), often = pass(10);
  assert.ok(often >= 9 && often <= 10, `${often} times in ten seconds`);
});

test('an edit, a step of a hand and anything else drawn on the canvas are drawn in the very next frame', () => {
  for (const cause of ['edits', 'renders'] as const) {
    const shown = resting();
    shown[cause].tell();
    assert.equal(shown.pass(1 / 60), 1, cause);
    assert.ok(shown.pass(1.9) > 110, cause + ': and it is drawn on');
  }
});

test('whatever a person does in the page is drawn in the very next frame', () => {
  for (const deed of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerout', 'touchmove', 'touchend', 'wheel', 'keydown', 'keyup', 'input', 'click', 'drop', 'paste',
    'focusin', 'focus', 'blur', 'resize', 'popstate', 'pageshow', 'visibilitychange']) {
    const { window, pass } = resting();
    window.dispatchEvent(new Event(deed));
    assert.equal(pass(1 / 60), 1, deed);
  }
});

test('a graphics card given back to the page gets its picture again', () => {
  const { canvas, pass } = resting();
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(pass(1 / 60), 1);
});

test('what moves is drawn at every frame until it stands, however long it takes, and two seconds more', () => {
  const { start, pass, move } = page();
  start();
  move(true);
  assert.equal(pass(30), 1800);
  move(false);
  assert.ok(pass(1.9) > 110);
  assert.ok(pass(10) <= 17, 'the last of the two seconds, and a look a second');
});

test('something that began to move without a word is found by the look once a second, and drawn on', () => {
  const { pass, move } = resting();
  move(true);
  pass(1.1);
  assert.equal(pass(1), 60);
});

test('what the view tells while it draws itself does not keep it drawing', () => {
  const { pass, renders, tellInDrawing } = resting();
  tellInDrawing(() => renders.tell());
  assert.ok(pass(10) <= 10);
});

test('the last second before the rest is calm, for what sways by itself to come to rest in, and so is the rest', () => {
  const { edits, pass, drawn } = resting(), from = drawn.length;
  edits.tell(); pass(6);
  const calm = drawn.slice(from).map(d => d.calm), first = calm.indexOf(true);
  assert.ok(first >= 55 && first <= 61, `calm from frame ${first}`);
  assert.ok(calm.slice(first).every(Boolean));
});

test('a frame that comes late counts for a twentieth of a second at most, in what it moves and in how long the view is drawn', () => {
  const { edits, pass, drawn } = resting(), from = drawn.length;
  edits.tell(); pass(20, 500);
  const slow = drawn.slice(from);
  assert.ok(slow.slice(1).every(d => d.dt === .05));
  assert.ok(slow.length >= 40, 'a slow page gets its frames too');
});

test('what begins after a rest begins with an ordinary frame, and does not leap over the time nothing was drawn', () => {
  for (const cause of ['edits', 'nobody'] as const) {
    const { edits, pass, drawn, move } = resting();
    pass(.7);
    const from = drawn.length;
    move(true);
    if (cause === 'edits') edits.tell();
    pass(1.1);
    assert.ok(drawn.slice(from).every(d => d.dt < .018), cause);
  }
});

test('a view that fails to draw once is drawn again in the next frame', () => {
  const { edits, pass, tellInDrawing } = resting();
  edits.tell();
  tellInDrawing(() => { throw new Error('once'); });
  assert.throws(() => pass(1 / 60), /once/);
  tellInDrawing(null);
  assert.equal(pass(1), 60);
});

test('a graphics card slower than the page is given no more pictures than it finishes, so none stands long in line', () => {
  const { start, pass, move, card } = page(75);
  start();
  move(true);
  for (let second = 1; second <= 20; second++) {
    const often = pass(1);
    assert.ok(often >= 11 && often <= 15, `${often} pictures in second ${second}: as many as it finishes`);
    assert.ok(card.waits() <= 150, `a picture given now waits ${card.waits()} ms in second ${second}`);
  }
});

test('a graphics card that lags half a picture behind still gets one at every frame', () => {
  const { start, pass, move } = page(16);
  start();
  move(true);
  pass(1);
  assert.equal(pass(5), 300);
});

test('pictures under way on a graphics card that was taken away are not waited for', () => {
  const { start, pass, card } = page(1000);
  start(); pass(.1);
  assert.equal(pass(.1), 0, 'it is behind');
  card.takeAway();
  assert.equal(pass(.1), 6);
});

test('an editor that is closed draws no more and listens to nothing', () => {
  const { lifetime, edits, window, pass } = resting();
  lifetime.dispose();
  edits.tell(); window.dispatchEvent(new Event('click'));
  assert.equal(pass(5), 0);
});

test('two editors in one page keep their own time', () => {
  const first = page(), second = page();
  first.start(); second.start();
  first.pass(1); second.pass(3); first.pass(.1);
  for (const { drawn } of [first, second]) {
    assert.equal(drawn[0]!.dt, 0);
    assert.ok(drawn.slice(1, 60).every(d => Math.abs(d.dt - 1 / 60) < 1e-9));
  }
});
