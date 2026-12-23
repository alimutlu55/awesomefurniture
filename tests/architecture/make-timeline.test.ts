import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { makePiece } from '../../src/build/domain/make-parts';
import { adjustingNow, arrivalAt, assemblyTimeline, CLIPPED_ON, doorNudge, drillAt, drilled, FITTED_FIRST, fittedAt, HANG_OUT, INTRO, OUTRO, playhead, seeThrough, stepStart } from '../../src/build/domain/make-timeline';
import { lyingDir, lyingFlat, lyingPoint, stagingLayout } from '../../src/build/domain/make-staging';
import { doorGaps, entryOf } from '../../src/build/domain/make-fixing';
import { tiltOf } from '../../src/build/domain/make-measures';
import { JOINT_SYSTEMS } from '../../src/design/domain/make/make-construction';
import { jointMaking } from '../../src/catalogue/domain/construction/joint-methods';
import { hardware } from '../../src/catalogue/domain/hardware/hardware-registry';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

// The assembly film: a pure function of time, so playing, scrubbing and replaying all show the same thing.
const wardrobe: EditorDesign = { ...createInitialDesign(), w: 100, h: 220, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
  secs: [[{ k: 'drawer', h: 20 }, { k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }], [{ k: 'long', h: 160 }]] };
const sloped: EditorDesign = { ...wardrobe, doors: 'none', shape: { template: 'sloped', top: [{ x: 0, y: 220 }, { x: 100, y: 160 }] } as EditorDesign['shape'] };
const designs = { wardrobe, plain: createInitialDesign(), base: createKitchenDesign(PLATFORM_STUDIO, 'base'), drawers: createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), sloped };
const make = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }, 1)!;
const times = (duration: number) => Array.from({ length: 401 }, (_, i) => duration * i / 400);

test('every hole is drilled for a fitting', () => {
  for (const joints of JOINT_SYSTEMS) for (const [name, design] of Object.entries(designs)) {
    const mp = make({ ...design, construction: { joints, back: 'nailed' } });
    mp.holes.forEach(h => assert.ok(h.of !== undefined && mp.fittings[h.of], `${name} ${joints}: a ${h.kind} hole names its fitting`));
    for (const h of mp.holes.filter(x => x.kind === 'cup')) assert.equal(mp.fittings[h.of!]!.kind, 'hinge');
    for (const h of mp.holes.filter(x => x.kind === 'connector')) assert.equal(mp.fittings[h.of!]!.kind, 'confirmat');
    // A runner hole holds a screw through the runner's front bracket, or is the runner's own: its rear peg in the upright,
    // its hook in the box back, its front pin through the box bottom.
    for (const h of mp.holes.filter(x => x.kind === 'runner')) {
      const f = mp.fittings[h.of!]!;
      if (f.kind === 'runner') continue;
      assert.equal(f.kind, 'screw');
      assert.equal(f.purpose, 'runner-mount');
    }
    for (const h of mp.holes.filter(x => x.kind === 'bolt')) assert.equal(mp.fittings[h.of!]!.kind, 'bolt');
    for (const h of mp.holes.filter(x => x.kind === 'cam')) assert.equal(mp.fittings[h.of!]!.kind, 'cam');
  }
});

test('the steps follow each other without gaps, each drilling, then bringing boards in, then fixing them', () => {
  for (const [name, design] of Object.entries(designs)) {
    const mp = make(design), tl = assemblyTimeline(mp);
    assert.equal(tl.steps.length, mp.steps.length);
    tl.steps.forEach((s, k) => {
      assert.equal(s.start, k ? tl.steps[k - 1]!.end : INTRO, `${name}: step ${k + 1} starts where the last ended, after the opening`);
      assert.ok(s.start <= s.drill[0] && s.drill[1] <= s.place[0] && s.place[1] <= s.fix[0] && s.fix[1] < s.end, `${name}: phases in order`);
      assert.equal(playhead(tl, stepStart(tl, k)).step, k);
    });
    assert.equal(tl.duration, tl.steps.at(-1)!.end + OUTRO, 'the film ends going round the finished piece');
    assert.equal(playhead(tl, -5).step, 0, 'before the start is the start');
    assert.equal(playhead(tl, tl.duration + 5).step, tl.steps.length - 1, 'after the end is the end');
  }
});

test('at any moment a board waits before its step, comes in during it and is in place after; the end is the piece built', () => {
  for (const [name, design] of Object.entries(designs)) {
    const mp = make(design), tl = assemblyTimeline(mp), end = playhead(tl, tl.duration);
    mp.boards.forEach((_, i) => {
      assert.equal(arrivalAt(tl, end, i), 1, `${name}: board ${i} in place at the end`);
      assert.equal(arrivalAt(tl, playhead(tl, 0), i), 0, `${name}: board ${i} waits at the start`);
      let last = -1;
      for (const t of times(tl.duration)) {
        const a = arrivalAt(tl, playhead(tl, t), i);
        assert.ok(a >= last - 1e-9, `${name}: board ${i} never goes back out`);
        last = a;
      }
    });
    mp.holes.forEach((_, h) => assert.ok(drilled(tl, end, h), `${name}: hole ${h} drilled by the end`));
    mp.fittings.forEach((f, i) => assert.equal(fittedAt(tl, end, i, f.kind), 1, `${name}: ${f.kind} ${i} home by the end`));
  }
});

test('a hole is drilled before its fitting goes in, and the drill is in it only while it is being drilled', () => {
  for (const [name, design] of Object.entries(designs)) {
    const mp = make(design), tl = assemblyTimeline(mp);
    for (const t of times(tl.duration)) {
      const ph = playhead(tl, t);
      mp.holes.forEach((h, i) => {
        const fit = fittedAt(tl, ph, h.of!, mp.fittings[h.of!]!.kind);
        if (fit !== null && fit > 0) assert.ok(drilled(tl, ph, i), `${name}: ${h.kind} hole ${i} drilled before its ${mp.fittings[h.of!]!.kind} goes in`);
        const bit = drillAt(tl, ph, i);
        if (bit !== null) assert.ok(bit > 0 && bit < 1 && tl.holeStep[i] === ph.step);
      });
    }
  }
});

test('every part waits lying flat on the floor in front of the piece, none on another', () => {
  for (const [name, design] of Object.entries(designs)) for (const floor of [0, -142]) {
    const mp = make(design), staged = stagingLayout(mp, floor);
    staged.forEach((s, i) => {
      const b = mp.boards[i]!, flat = lyingFlat(b);
      assert.ok(Math.abs(s.size[1] - Math.min(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, b.cut.thickness)) < 1e-9, `${name}: ${b.name} lies on its face`);
      assert.ok(s.size[0] >= s.size[2] - 1e-9, `${name}: ${b.name} lies with its length across`);
      assert.deepEqual(s.size, flat.size);
      assert.ok(Math.abs(s.at[1] - s.size[1] / 2 - floor) < 1e-9, `${name}: ${b.name} on the floor`);
      assert.ok(s.at[2] - s.size[2] / 2 >= mp.size.d, `${name}: ${b.name} in front of the piece`);
      staged.slice(i + 1).forEach((o, k) => {
        const apart = [0, 2].some(a => Math.abs(s.at[a]! - o.at[a]!) >= (s.size[a]! + o.size[a]!) / 2 - 1e-6);
        assert.ok(apart, `${name}: ${b.name} and board ${i + k + 1} lie apart`);
      });
    });
  }
});

test('the carcass goes together from the left: the left side, the base against it, each bay from the bottom up, the right side last', () => {
  const mp = make(wardrobe), tl = assemblyTimeline(mp), at = (name: string) => mp.boards.map((b, i) => ({ b, i })).filter(x => x.b.name === name);
  const when = (i: number) => tl.steps[tl.boardStep[i]!]!.place[0] + tl.boardStart[i]!;
  const [left, right] = at('Side').sort((p, q) => p.b.x0 - q.b.x0) as [{ b: typeof mp.boards[0]; i: number }, { b: typeof mp.boards[0]; i: number }];
  const base = at('Base')[0]!;
  assert.ok(when(left.i) < when(base.i), 'the left side stands before the base is pushed against it');
  const structure = mp.boards.map((b, i) => ({ b, i })).filter(x => ['carcass', 'partitions'].includes(mp.sequence.stage[x.i]!));
  for (const x of structure) if (x.i !== right.i) assert.ok(mp.sequence.rank[x.i]! < mp.sequence.rank[right.i]!, `${x.b.name} is in before the right side closes the carcass`);
  // Every joint's low-side board (left, underneath) is in before the board on its high side: nothing goes between two fixed boards.
  for (const c of mp.joints) {
    const [first, then] = c.joint.side > 0 ? [c.joint.face, c.joint.edge] : [c.joint.edge, c.joint.face];
    assert.ok(mp.sequence.rank[first]! < mp.sequence.rank[then]!, `${mp.boards[first]!.name} before ${mp.boards[then]!.name}`);
  }
  // Within a step the film brings the boards in in that order.
  for (const s of mp.steps.filter(s => ['carcass', 'partitions', 'top'].includes(s.stage))) {
    s.boards.slice(1).forEach((b, k) => assert.ok(tl.boardStart[b]! >= tl.boardStart[s.boards[k]!]!, 'in build order'));
  }
  const shelves = at('Shelf').sort((p, q) => p.b.x0 - q.b.x0 || p.b.y0 - q.b.y0);
  shelves.slice(1).forEach((x, k) => { if (Math.abs(x.b.x0 - shelves[k]!.b.x0) < .01) assert.ok(mp.sequence.rank[x.i]! > mp.sequence.rank[shelves[k]!.i]!, 'lower shelves of a bay first'); });
});

/** A glued connector (joint-methods.ts `making`) or one set in a slot in each board (a Clamex half: its entry's
 * `rules.slotted`) goes into the end of the board lying on the floor first. */
const intoEnd = (kind: string) => (JOINT_SYSTEMS as readonly string[]).includes(kind) && (jointMaking(kind).glued || !!hardware(kind)?.rules.slotted);

test('each joint is fixed in its own time, its fittings going in one after another, through a board that is there', () => {
  for (const joints of JOINT_SYSTEMS) for (const [name, design] of Object.entries(designs)) {
    const mp = make({ ...design, construction: { joints, back: 'nailed' } }), tl = assemblyTimeline(mp), staged = stagingLayout(mp);
    tl.steps.forEach((s, k) => {
      s.fixes.forEach((fix, j) => {
        const before = s.fixes[j - 1];
        assert.ok(!before || before.at[1] <= fix.at[0] + 1e-9, `${name}: joints of step ${k + 1} one after another`);
        assert.ok(fix.before ? s.drill[1] <= fix.at[0] && fix.at[1] <= s.place[0] + 1e-9 : s.place[1] <= fix.at[0] && fix.at[1] <= s.end, `${name}: a joint in its phase`);
        assert.ok(!fix.lying || fix.before, `${name}: only what goes in before the boards meet goes into a board on the floor`);
        let last = -Infinity;
        for (const i of fix.items) {
          const [shown, go, home] = tl.itemTime[i]!, e = entryOf(mp, i)!;
          assert.ok(shown === fix.at[0] && go > shown && home > go && home < fix.at[1], `${name}: ${mp.fittings[i]!.kind} goes in within its joint`);
          assert.ok(go > last, `${name}: one after another`);
          last = go;
          assert.equal(fittedAt(tl, playhead(tl, (shown + go) / 2), i, mp.fittings[i]!.kind), 0, 'it waits at the end of its line first');
          if (e.board === null) continue;
          const there = arrivalAt(tl, playhead(tl, go), e.board);
          assert.equal(there, fix.lying ? 0 : 1, `${name}: the ${mp.fittings[i]!.kind} goes in through a board ${fix.lying ? 'lying where it waits' : 'in place'}`);
          // Into a board on the floor from above (a bolt, a hinge cup) or into its end (a dowel, a loose tenon, a biscuit,
          // a Clamex half), never from under the floor.
          if (fix.lying) assert.ok(lyingDir(staged[e.board]!, e.dir)[1] < 1e-9, `${name}: a ${mp.fittings[i]!.kind} goes into its board lying from above or its end`);
          if (fix.lying && !intoEnd(mp.fittings[i]!.kind)) assert.ok(lyingDir(staged[e.board]!, e.dir)[1] < -.99, `${name}: a ${mp.fittings[i]!.kind} from above`);
        }
      });
    });
    mp.fittings.forEach((f, i) => {
      // The screws that hold a piece of hardware go in with it, and a set bought whole goes on by its maker's template:
      // the film shows the hardware and its step, not each of those screws.
      if (FITTED_FIRST.has(f.kind) || f.kind === 'runner' || f.purpose === 'fixing' || f.purpose === 'wall-fixing' || entryOf(mp, i) === null) return;
      assert.ok(tl.itemTime[i], `${name}: the ${f.kind} ${i} is fixed in a joint of its own step`);
    });
  }
});

test('a point of a board lying flat is where that board lies, turned as it is', () => {
  const mp = make(wardrobe), staged = stagingLayout(mp);
  mp.boards.forEach((b, i) => {
    const s = staged[i]!, c: [number, number, number] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];
    assert.deepEqual(lyingPoint(b, s, c), s.at, `${b.name}: its middle where it waits`);
    const lo = lyingPoint(b, s, [b.x0, b.y0, b.z0]), hi = lyingPoint(b, s, [b.x1, b.y1, b.z1]);
    [0, 1, 2].forEach(a => assert.ok(Math.abs(Math.abs(hi[a]! - lo[a]!) - s.size[a]!) < 1e-6, `${b.name}: lies within its own footprint`));
  });
});

test('a sloped top is screwed straight down into every upright under it, and lies flat levelled while it waits', () => {
  const mp = make(sloped), top = mp.boards.findIndex(b => b.name === 'Top'), b = mp.boards[top]!, staged = stagingLayout(mp)[top]!;
  const uprights = mp.boards.map((u, i) => ({ u, i })).filter(({ u }) => u.stock === 'carcass' && u.x1 - u.x0 < 2 && u.y1 > 100);
  assert.equal(mp.steps.find(s => s.boards.includes(top))!.stage, 'top', 'it goes on in the top step');
  for (const { u, i } of uprights) {
    const screws = mp.fittings.map((f, k) => ({ f, k })).filter(({ f }) => f.boards.includes(top) && f.boards.includes(i));
    assert.equal(screws.length, 3, `${u.name} at ${u.x0}: three screws down into it`);
    for (const { f, k } of screws) {
      const through = mp.holes.find(h => h.of === k && h.board === top)!, pilot = mp.holes.find(h => h.of === k && h.board === i)!;
      assert.ok(f.at[0] > u.x0 && f.at[0] < u.x1, 'in the upright\'s thickness');
      assert.deepEqual([through.axis, through.sign, pilot.axis, pilot.sign], [1, -1, 1, -1], 'straight down');
      assert.ok(through.at[1] > pilot.at[1] && through.at[1] - pilot.at[1] < b.cut.thickness * 2, 'through the top onto the upright');
    }
  }
  assert.deepEqual(lyingDir(staged, [Math.cos(tiltOf(b)), Math.sin(tiltOf(b)), 0]).map(v => Math.round(v * 1e6) / 1e6 + 0), [1, 0, 0], 'levelled');
  assert.ok(Math.abs(staged.size[0] - b.cut.length) < 1e-9 && Math.abs(staged.size[1] - b.cut.thickness) < 1e-9, 'as long as its slope, as thick as it is');
  assert.equal(mp.findings.filter(f => f.board === top).length, 0, 'its drilling checks out');
});

test('a cam joint is a bolt put into the face board before the other board goes on over it, then a cam turned to grip it', () => {
  const mp = make({ ...wardrobe, construction: { joints: 'cam', back: 'nailed' } }), tl = assemblyTimeline(mp);
  const bolts = mp.fittings.map((f, i) => ({ f, i })).filter(({ f }) => f.kind === 'bolt'), cams = mp.fittings.filter(f => f.kind === 'cam');
  assert.ok(bolts.length > 0 && bolts.length === cams.length, 'a bolt for every cam');
  for (const { f, i } of bolts) {
    const [face, edge] = f.boards, cam = mp.fittings.findIndex((c, k) => c.kind === 'cam' && c.boards[0] === face && c.boards[1] === edge && Math.abs(c.at[f.axis]! - f.at[f.axis]!) < 4 && k > i);
    const [, boltIn] = tl.itemTime[i]!, [, camIn] = tl.itemTime[cam]!;
    assert.ok(boltIn < tl.steps[tl.itemStep[i]!]!.place[0], 'the bolt is in before the boards come together');
    assert.ok(camIn > tl.steps[tl.itemStep[cam]!]!.place[1], 'the cam goes in once the board is on');
    assert.equal(arrivalAt(tl, playhead(tl, camIn), edge!), 1);
  }
});

test('the doors are hung in a chapter of their own and then adjusted: side, height and depth, set true in turn', () => {
  const mp = make(wardrobe), tl = assemblyTimeline(mp), k = mp.steps.findIndex(s => s.stage === 'doors'), s = tl.steps[k]!;
  assert.ok(k >= 0 && mp.steps.slice(k + 1).every(x => x.stage === 'wall'), 'the doors come last, before fixing to the wall');
  assert.ok(s.adjust[1] > s.adjust[0] && s.fix[1] <= s.adjust[0] && s.adjust[1] < s.end, 'adjusted after the hinges are clipped, then held');
  tl.steps.forEach((x, j) => j !== k && assert.equal(x.adjust[1], x.adjust[0], 'no other step adjusts'));
  assert.equal(make({ ...wardrobe, doors: 'none' }).steps.filter(x => x.stage === 'doors').length, 0, 'no doors, no doors chapter');
  const door = mp.boards.findIndex(b => b.stock === 'door'), at = (t: number) => playhead(tl, t);
  assert.ok(door >= 0);
  assert.deepEqual(doorNudge(tl, at(s.adjust[0] - .01), door), CLIPPED_ON, 'clipped on slightly out of true');
  assert.equal(Math.hypot(...doorNudge(tl, at(s.adjust[1]), door)), 0, 'true once adjusted');
  assert.equal(Math.hypot(...doorNudge(tl, at(tl.duration), door)), 0, 'true at the end');
  assert.deepEqual([.1, .5, .9].map(f => adjustingNow(tl, at(s.adjust[0] + f * (s.adjust[1] - s.adjust[0])))), ['side', 'height', 'depth']);
  assert.equal(adjustingNow(tl, at(s.fix[0])), null);
  // A pure function of time: the same moment reached forwards or after scrubbing back from the end shows the same door.
  const mid = s.adjust[0] + .4 * (s.adjust[1] - s.adjust[0]), forwards = doorNudge(tl, at(mid), door);
  doorNudge(tl, at(tl.duration), door);
  assert.deepEqual(doorNudge(tl, at(mid), door), forwards);
  let last = Infinity;
  for (const t of times(tl.duration).filter(t => t >= s.adjust[0] && t <= s.adjust[1])) {
    const off = Math.hypot(...doorNudge(tl, at(t), door));
    assert.ok(off <= last + 1e-9, 'a door only comes truer while it is adjusted');
    last = off;
  }
});

test('the gaps a door is adjusted to are the reveal between the doors', () => {
  const mp = make(wardrobe), gaps = doorGaps(mp), doors = mp.boards.filter(b => b.stock === 'door');
  assert.ok(doors.length >= 2 && gaps.length >= 1);
  for (const g of gaps) assert.ok(g.length > 0 && g.length < 1, `a gap of ${g.length} cm is a reveal of a few millimetres`);
  assert.deepEqual(doorGaps(make({ ...wardrobe, doors: 'none' })), []);
});

test('the hinge plates are screwed to the side panel in their own turn, after the hinges go into the doors and before the doors come', () => {
  const mp = make(wardrobe), tl = assemblyTimeline(mp), k = mp.steps.findIndex(s => s.stage === 'doors'), s = tl.steps[k]!;
  const kinds = (f: typeof s.fixes[number]) => new Set(f.items.map(i => mp.fittings[i]!.kind));
  const hinges = s.fixes.filter(f => kinds(f).has('hinge')), plates = s.fixes.filter(f => kinds(f).has('plate'));
  assert.ok(hinges.length && plates.length, 'both are fixed, each in its own turn');
  for (const f of plates) {
    assert.deepEqual([...kinds(f)], ['plate'], 'plates alone');
    assert.ok(f.before && !f.lying && f.at[1] <= s.place[0], 'before the doors come, into a board that stands');
    assert.ok(tl.boardStep[f.board!]! < k && mp.boards[f.board!]!.stock !== 'door', 'through a side panel or partition already up');
  }
  assert.ok(Math.max(...hinges.map(f => f.at[1])) <= Math.min(...plates.map(f => f.at[0])), 'the hinges into the doors first');
  assert.ok(!FITTED_FIRST.has('plate'), 'a plate is not just there: it is screwed on');
  assert.equal(mp.fittings.filter(f => f.kind === 'plate').length, plates.reduce((n, f) => n + f.items.length, 0), 'every plate');
});

test('a door is hung by clipping its hinges onto the plates: held in front, seen through, then pushed home', () => {
  const mp = make(wardrobe), tl = assemblyTimeline(mp), k = mp.steps.findIndex(s => s.stage === 'doors'), s = tl.steps[k]!, at = (t: number) => playhead(tl, t);
  const door = mp.boards.findIndex(b => b.stock === 'door'), side = mp.boards.findIndex(b => b.stock !== 'door');
  assert.ok(s.place[1] <= s.hang[0] && s.hang[1] > s.hang[0] && s.hang[1] <= s.fix[0], 'after the doors come, before their handles');
  tl.steps.forEach((x, j) => j !== k && assert.equal(x.hang[1], x.hang[0], 'only doors are hung'));
  const z = (t: number) => doorNudge(tl, at(t), door)[2];
  assert.ok(Math.abs(z(s.hang[0]) - (HANG_OUT + CLIPPED_ON[2])) < 1e-9, 'held in front of its place, hinge arms short of the plates');
  assert.ok(Math.abs(z(s.hang[1]) - CLIPPED_ON[2]) < 1e-9, 'home on its plates');
  let last = Infinity;
  for (const t of times(tl.duration).filter(t => t >= s.hang[0] && t <= s.hang[1])) { assert.ok(z(t) <= last + 1e-9, 'it only goes in'); last = z(t); }
  assert.ok(seeThrough(tl, at((s.hang[0] + s.hang[1]) / 2), door), 'seen through while the arms go onto the plates');
  assert.ok(!seeThrough(tl, at(s.hang[1]), door) && !seeThrough(tl, at(tl.duration), door), 'solid once clipped');
  assert.ok(!seeThrough(tl, at((s.hang[0] + s.hang[1]) / 2), side), 'only the doors');
});

test('built lying down, the carcass lies on its front edges until the top and back are on, then is stood up', async () => {
  const { lyingAt, tipPoint, tipDir, RAISE } = await import('../../src/build/domain/make-timeline');
  const mp = make(wardrobe), standing = assemblyTimeline(mp), tl = assemblyTimeline(mp, { lying: true });
  assert.equal(standing.raise, null, 'built standing unless the plan says lying');
  assert.equal(lyingAt(standing, 10), 0);
  const [a, b] = tl.raise!, last = Math.max(mp.steps.findIndex(s => s.stage === 'top'), mp.steps.findIndex(s => s.stage === 'back'));
  assert.ok(Math.abs(b - a - RAISE) < 1e-9);
  assert.ok(a >= tl.steps[last]!.fix[1] && b <= tl.steps[last]!.end, 'raised at the end of the later of the top and the back');
  const longer = tl.duration - standing.duration;
  assert.ok(longer >= RAISE - 1e-9 && longer < RAISE + 1, 'the film is longer by the raise and a moment to see the carcass done first');
  assert.equal(lyingAt(tl, 0), 1);
  assert.equal(lyingAt(tl, a), 1);
  assert.equal(lyingAt(tl, b), 0);
  assert.equal(lyingAt(tl, tl.duration), 0);
  assert.ok(lyingAt(tl, (a + b) / 2) > .49 && lyingAt(tl, (a + b) / 2) < .51);
  for (const s of tl.steps.slice(last + 1)) assert.equal(lyingAt(tl, s.start), 0, 'everything after is done standing');
  // Lying: the front edge is on the floor, the back is up at the piece's depth, the top end lies its height out in front.
  const { h, d } = mp.size, near = (p: readonly number[], q: readonly number[]) => p.every((v, k) => Math.abs(v - q[k]!) < 1e-9);
  assert.ok(near(tipPoint(d, 1, [10, 0, d]), [10, 0, d]), 'the bottom front edge is what it turns about');
  assert.ok(near(tipPoint(d, 1, [10, 0, 0]), [10, d, d]), 'the bottom back edge is up at the depth');
  assert.ok(near(tipPoint(d, 1, [10, h, d]), [10, 0, d + h]), 'the top front edge is on the floor, the height out in front');
  assert.ok(near(tipPoint(d, 0, [10, 50, 20]), [10, 50, 20]));
  assert.ok(near(tipDir(1, [0, -1, 0]), [0, 0, -1]), 'a screw driven down through the top is driven level while it lies');
  // No part waits where the carcass lies: across its width, from its front out to its height.
  const clear = stagingLayout(mp, 0, h), { w } = mp.size;
  for (const s of clear) {
    const across = s.at[0] + s.size[0] / 2 > 0 && s.at[0] - s.size[0] / 2 < w, under = s.at[2] + s.size[2] / 2 > d && s.at[2] - s.size[2] / 2 < d + h;
    assert.ok(!(across && under), `a part waits at x ${s.at[0]}, z ${s.at[2]}, under the lying carcass`);
  }
});
