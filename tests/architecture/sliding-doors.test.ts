import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import type { SlidingFronts } from '../../src/design/domain/wardrobe/front-settings';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { slidingFilm } from '../../src/build/domain/sliding-film';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { boreMeetsGroove } from '../../src/furniture/domain/boards/bore-clearance';
import { SLIDING_TRACK_ENTRY } from '../../src/catalogue/domain/hardware/sliding-hardware';
import { PANEL } from '../fixtures/platform-carcass';
import { interiorFloorOf } from '../../src/furniture/domain/wardrobe/carcass';
import { PANEL_LAYOUTS, SLIDING_SYSTEMS, offeredSlidingGear, panelHeights, panelLayoutOf, panelLayoutProblems, slidingStart, slidingHeights, slidingLeaves, slidingOpener, slidingOpenShift, slidingProblem, slidingSetup, trackGrooves } from '../../src/furniture/domain/wardrobe/sliding-doors';
import { slidingAccess, slidingRemedies, type SlidingRemedy } from '../../src/furniture/domain/geometry/wardrobe-rules/sliding-access';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformPort = studioContext(platformCatalog());

/**
 * Sliding wardrobe doors as a fitted wardrobe is made: the tracks let into grooves routed in the top and base, flush, so
 * with the doors shut nothing of the gear shows; Make routes those grooves and keeps every connector clear of them; the
 * access check says which pull-outs the doors keep shut and how to free them.
 */

function wardrobe(sliding: SlidingFronts, change: Partial<EditorDesign> = {}) {
  const state = createEditorState(platformPort);
  Object.assign(state, { w: 240, h: 240, d: 64, n: 3, wt: [1, 1, 1, 1, 1, 1], dividers: [], doors: 'hinged', secs: [[], [], [], [], [], []] }, change);
  state.fronts = { ...state.fronts, sliding };
  return state;
}
const SETS: readonly SlidingFronts[] = [{}, { carriage: 'top' }, { leaves: 3, tracks: 3 }, { carriage: 'top', leaves: 3, tracks: 3, softClose: false },
  { build: 'aluminium', panels: { '0': { at: [80, 160] } } }];

test('every gear is concealed: its tracks are let in flush, and its grooves leave the top and base their strength', () => {
  for (const v of SLIDING_TRACK_ENTRY.variants ?? []) {
    const t = v.track!;
    assert.equal(t.headMm, 0, `${v.key}: the head track stands below the top`);
    assert.equal(t.floorMm, 0, `${v.key}: the bottom track stands on the base`);
    assert.ok(t.leafTopMm <= 6 && t.leafBottomMm <= 6, `${v.key}: running gaps of ${t.leafTopMm} and ${t.leafBottomMm} mm`);
    for (const g of [t.headGroove, t.floorGroove]) assert.ok(PANEL * 10 - g.depthMm >= t.minBoardUnderMm, `${v.key}: a ${g.depthMm} mm groove in a ${PANEL * 10} mm board`);
  }
});

test('the leaves close the front from the base to the top, with only their running gaps', () => {
  for (const set of SETS) {
    const d = wardrobe(set), { y0, y1 } = slidingHeights(PLATFORM_STUDIO, d, slidingSetup(PLATFORM_STUDIO, d)), floor = interiorFloorOf(PLATFORM_STUDIO, d), top = d.h - PANEL;
    assert.ok(y0 - floor > 0 && y0 - floor <= .6, `${JSON.stringify(set)}: ${(y0 - floor) * 10} mm above the base`);
    assert.ok(top - y1 > 0 && top - y1 <= .6, `${JSON.stringify(set)}: ${(top - y1) * 10} mm under the top`);
  }
});

test('one groove under the top and one in the base for each track, on its leaves\' plane', () => {
  for (const set of SETS) {
    const d = wardrobe(set), { system } = slidingSetup(PLATFORM_STUDIO, d), cuts = trackGrooves(PLATFORM_STUDIO, d);
    assert.equal(cuts.length, 2 * system.tracks);
    for (const leaf of slidingLeaves(PLATFORM_STUDIO, d)) for (const at of ['head', 'floor'] as const) {
      const g = cuts.find(c => c.at === at && c.track === leaf.track)!;
      assert.ok(leaf.z > g.z0 && leaf.z < g.z1, `${JSON.stringify(set)}: leaf ${leaf.index} runs over its ${at} groove`);
    }
  }
});

test('Make routes the track grooves, drills nothing into them and builds every gear in every joint system', () => {
  for (const set of SETS) for (const joints of JOINT_SYSTEMS) {
    const d = wardrobe(set, { construction: { joints, back: 'grooved' } } as Partial<EditorDesign>), mp = makePiece(PLATFORM_STUDIO, alone(d), 1)!;
    const name = `${JSON.stringify(set)} with ${joints}`, { system } = slidingSetup(PLATFORM_STUDIO, d);
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(f => f.what), [], name);
    const tracks = mp.grooves.filter(g => ['Top', 'Base'].includes(mp.boards[g.board]!.name) && g.lo[2] > d.d / 2);
    assert.equal(tracks.length, 2 * system.tracks, `${name}: a groove per track under the top and in the base`);
    for (const g of tracks) {
      const b = mp.boards[g.board]!, deep = (g.hi[1] - g.lo[1]) * 10;
      assert.ok(b.name === 'Top' ? Math.abs(g.lo[1] - b.y0) < 1e-9 : Math.abs(g.hi[1] - b.y1) < 1e-9, `${name}: routed in the inner face of the ${b.name}`);
      assert.ok((b.y1 - b.y0) * 10 - deep >= 10 - 1e-9, `${name}: the ${b.name} keeps 10 mm under its groove`);
      for (const h of mp.holes) assert.equal(boreMeetsGroove(b, h, g), null, `${name}: a ${h.kind} hole runs into the ${b.name}'s track groove`);
    }
    assert.ok(!mp.findings.some(f => f.kind === 'groove'), name);
    const gear = mp.fittings.filter(f => f.kind === 'slidingTrack');
    assert.equal(gear.length, 1, name);
    const leafBoards = mp.boards.flatMap((b, i) => b.name.startsWith('Sliding door') ? [i] : []);
    assert.ok(leafBoards.length && leafBoards.every(i => gear[0]!.boards.includes(i)), `${name}: the gear carries every leaf`);
    assert.ok(!mp.holes.some(h => h.of !== undefined && mp.fittings[h.of]?.kind === 'slidingTrack'), `${name}: nothing is drilled for a track let into its groove`);
  }
});

test('a drawer on the base passes over a flush track: nothing to catch', () => {
  const d = wardrobe({}, { secs: [[{ k: 'drawer', h: 22 }], [], [], [], [], []] } as Partial<EditorDesign>);
  const a = slidingAccess(PLATFORM_STUDIO, d)!;
  assert.ok(a.pullouts.length > 0);
  assert.ok(a.pullouts.every(p => p.overTrack === 0), 'no track stands on the base');
});

test('a drawer the doors keep shut gets a remedy that frees it', () => {
  const apply = (d: EditorDesign, r: SlidingRemedy): EditorDesign => {
    const next = structuredClone(d);
    if (r.kind === 'bay-widths') next.wt = [...r.widths, ...next.wt.slice(r.widths.length)];
    else if (r.kind === 'leaves') next.fronts = { ...next.fronts, sliding: { ...next.fronts?.sliding, leaves: r.leaves } };
    else next.secs[r.bay]![r.item]!.y = (next.secs[r.bay]![r.item]!.y ?? 0) + r.by;
    return next;
  };
  let checked = 0;
  for (const n of [2, 3]) for (const leaves of [2, 3]) {
    const d = wardrobe({ leaves }, { n, secs: Array.from({ length: 6 }, (_, i) => i < n ? [{ k: 'drawer', h: 22 }] : []) } as Partial<EditorDesign>);
    if (slidingProblem(PLATFORM_STUDIO, d)) continue;
    for (const p of slidingAccess(PLATFORM_STUDIO, d)!.pullouts.filter(q => !q.opens)) {
      const remedies = slidingRemedies(PLATFORM_STUDIO, d, p);
      assert.ok(remedies.length > 0, `${n} bays, ${leaves} leaves: bay ${p.bay} has no remedy`);
      const after = slidingAccess(PLATFORM_STUDIO, apply(d, remedies[0]!))!.pullouts.find(q => q.bay === p.bay && q.item === p.item);
      assert.ok(after?.opens, `${n} bays, ${leaves} leaves: "${remedies[0]!.label}" leaves bay ${p.bay}'s drawer shut`);
      checked++;
    }
  }
  assert.ok(checked > 0, 'some layout keeps a drawer shut');
});

test('every system in the registry is offered', () => {
  assert.equal(SLIDING_SYSTEMS.length, (SLIDING_TRACK_ENTRY.variants ?? []).length);
});

test('normal Make runs the sliding mechanism stages after fixing the cabinet to the wall', () => {
  for (const carriage of ['top', 'bottom'] as const) {
    const mp = makePiece(PLATFORM_STUDIO, alone(wardrobe({ carriage, leaves: 2, build: 'aluminium', panels: { '0': { at: [50, 100, 150] } } })), 1)!;
    const stages = mp.steps.map(step => step.stage);
    assert.deepEqual(stages.slice(stages.indexOf('wall')), [
      'wall', 'sliding-tracks', 'sliding-leaves', 'sliding-hang', 'sliding-adjust', 'sliding-test',
    ]);
    assert.ok(!stages.includes('doors'), 'sliding leaves are never put on with hinge motions or instructions');
    for (const fit of ['slidingTrack', 'slidingProfile', 'slidingDamper'] as const) {
      assert.ok(mp.steps.some(step => step.stage.startsWith('sliding-') && step.fittings.some(f => f.kind === fit)));
    }
  }
});

test('sliding leaves are preassembled, lifted rear first and move within the stops of their own lane', () => {
  for (const set of SETS) {
    const mp = makePiece(PLATFORM_STUDIO, alone(wardrobe(set)), 1)!;
    const assembly = mp.sliding!;
    const afterTracks = slidingFilm(assembly, 'sliding-tracks', 1);
    assert.ok(afterTracks.rails.every(p => p === 1));
    assert.ok(afterTracks.leaves.every(leaf => leaf.infill.every(p => p === 0)));
    const prepped = slidingFilm(assembly, 'sliding-leaves', 1);
    assert.deepEqual(prepped, slidingFilm(assembly, 'sliding-hang', 0));
    assert.ok(prepped.leaves.every(leaf => leaf.infill.every(p => p === 1) && leaf.gear === 1));
    const first = slidingFilm(assembly, 'sliding-hang', 1 / assembly.leaves.length);
    assert.equal(first.leaves.filter(leaf => leaf.engagement === 1).length, 1);
    assert.equal(assembly.leaves[first.leaves.findIndex(leaf => leaf.engagement === 1)]!.track,
      Math.max(...assembly.leaves.map(leaf => leaf.track)));
    const seated = slidingFilm(assembly, 'sliding-hang', 1);
    assert.deepEqual(seated, slidingFilm(assembly, 'sliding-adjust', 0));
    seated.leaves.forEach((state, i) => {
      assert.equal(state.engagement, 1);
      assert.ok(Math.abs(state.pose.angle) < 1e-8);
      assert.ok(Math.abs(state.pose.at[1] - assembly.leaves[i]!.y1) < 1e-8);
      assert.ok(Math.abs(state.pose.at[2] - assembly.leaves[i]!.z) < 1e-8);
    });
    let moving = false;
    for (let j = 0; j <= 100; j++) {
      const film = slidingFilm(assembly, 'sliding-test', j / 100);
      assert.ok(film.leaves.filter(l => Math.abs(l.shift) > 1e-8).length <= 1);
      film.leaves.forEach((state, i) => {
        const [left, right] = assembly.leaves[i]!.limits;
        moving ||= Math.abs(state.shift) > 1;
        assert.ok(state.shift >= left - 1e-8 && state.shift <= right + 1e-8);
        assert.equal(state.pose.at[2], seated.leaves[i]!.pose.at[2]);
      });
    }
    assert.ok(moving);
    assert.deepEqual(slidingFilm(assembly, 'sliding-test', 0), slidingFilm(assembly, 'sliding-test', 1));
  }
});

test('every platform panel layout keeps the layout rule; a crowded, low or long one is refused', () => {
  for (const layout of PANEL_LAYOUTS) assert.deepEqual(panelLayoutProblems(layout), [], layout.key);
  assert.match(panelLayoutProblems({ shares: [.3, .35] })[0]!.message, /closer than 10 %/);
  assert.match(panelLayoutProblems({ shares: [.05] })[0]!.message, /10 % to 90 %/);
  assert.match(panelLayoutProblems({ shares: Array.from({ length: 10 }, (_, k) => .1 + k * .08) })[0]!.message, /at most 9 transoms/);
});

const systems = (...keys: string[]) => SLIDING_SYSTEMS.filter(s => keys.includes(s.key));
const ALL_SYSTEMS = SLIDING_SYSTEMS.map(s => s.key);

test('offeredSlidingGear: the carriages the offered systems carry, in order, and each one\'s track counts', () => {
  const all = offeredSlidingGear(SLIDING_SYSTEMS);
  assert.deepEqual(all.carriages, ['bottom', 'top']);
  assert.deepEqual([all.tracks('bottom'), all.tracks('top')], [[2, 3], [2, 3]]);
  const top = offeredSlidingGear(systems('top-hung-double'));
  assert.deepEqual([top.carriages, top.tracks('top'), top.tracks('bottom')], [['top'], [2], []]);
});

test('slidingStart: board on the bottom-running two tracks where offered, else what is offered, else no sliding doors', () => {
  assert.deepEqual(slidingStart(['board', 'aluminium'], SLIDING_SYSTEMS), {});
  assert.deepEqual(slidingStart(['board'], systems(...ALL_SYSTEMS)), {});
  assert.deepEqual(slidingStart(['aluminium'], SLIDING_SYSTEMS), { build: 'aluminium' });
  assert.deepEqual(slidingStart(['board'], systems('top-hung-double', 'top-hung-triple')), { carriage: 'top' });
  assert.deepEqual(slidingStart(['board'], systems('triple-track', 'top-hung-double')), { carriage: 'top' });
  assert.equal(slidingStart([], SLIDING_SYSTEMS), undefined, 'no build');
  assert.equal(slidingStart(['board'], systems('triple-track', 'top-hung-triple')), undefined, 'no two-track system');
  const top = wardrobe(slidingStart(['board'], systems('top-hung-double'))!);
  assert.equal(slidingSetup(PLATFORM_STUDIO, top).system.key, 'top-hung-double');
});

test('panelHeights gives a layout\'s transoms on the leaf; panelLayoutOf tells a split\'s layout by its heights', () => {
  const d = wardrobe({ build: 'aluminium' }), { y0, y1 } = slidingHeights(PLATFORM_STUDIO, d);
  assert.deepEqual(panelHeights(PLATFORM_STUDIO, d, [.5]), [Math.round((y1 - y0) * 5) / 10]);
  const own = { key: 'b:joinery:low-rail', shares: [.3] }, layouts = [...PANEL_LAYOUTS, own];
  const split = (at: number[]) => wardrobe({ build: 'aluminium', panels: { '0': { at }, '1': { at } } });
  assert.equal(panelLayoutOf(PLATFORM_STUDIO, d, 0, layouts), 'one');
  assert.equal(panelLayoutOf(PLATFORM_STUDIO, split(panelHeights(PLATFORM_STUDIO, d, [.5])), 0, layouts), 'two');
  assert.equal(panelLayoutOf(PLATFORM_STUDIO, split(panelHeights(PLATFORM_STUDIO, d, [.3])), 1, layouts), own.key, 'one transom, told apart from Two by its height');
  assert.equal(panelLayoutOf(PLATFORM_STUDIO, split([33]), 0, layouts), undefined, 'a split no layout gives');
});

test('Open on any leaf slides one: its own, or for a leaf that stays, one that slides beside it', () => {
  for (const v of SETS) {
    const leaves = slidingLeaves(platformPort, wardrobe(v)), shift = slidingOpenShift(leaves);
    for (const { index } of leaves) {
      const slides = slidingOpener(leaves, index);
      assert.ok(shift[slides], `leaf ${index} of ${leaves.length}: something slides`);
      assert.ok(shift[index] ? slides === index : Math.abs(slides - index) === 1);
    }
  }
});
