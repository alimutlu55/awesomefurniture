import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { JOINT_SYSTEMS } from '../../src/domain/make/make-construction';
import { boreMeetsGroove } from '../../src/domain/make/bore-clearance';
import { SLIDING_TRACK_ENTRY } from '../../src/domain/hardware/sliding-hardware';
import { PANEL } from '../../src/domain/wardrobe/catalog.js';
import { interiorFloorOf } from '../../src/domain/wardrobe/carcass';
import { SLIDING_SYSTEMS, slidingHeights, slidingLeaves, slidingProblem, slidingSetup, trackGrooves } from '../../src/domain/wardrobe/sliding-doors';
import { slidingAccess, slidingRemedies, type SlidingRemedy } from '../../src/domain/geometry/wardrobe-rules/sliding-access';
import type { SlidingFronts } from '../../src/domain/wardrobe/front-styles';
import { alone } from './rule-fixtures';
import { assemblyTimeline, playhead } from '../../src/domain/make/make-timeline';
import { leafGroups } from '../../src/domain/make/make-sliding';
import { hangWindow, leafCount, slidingPose } from '../../src/domain/make/sliding-film';

/**
 * Sliding wardrobe doors as a fitted wardrobe is made: the tracks let into grooves routed in the top and base, flush, so
 * with the doors shut nothing of the gear shows; Make routes those grooves and keeps every connector clear of them; the
 * access check says which pull-outs the doors keep shut and how to free them.
 */

function wardrobe(sliding: SlidingFronts, change: Partial<EditorState> = {}) {
  const state = createEditorState();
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
    const d = wardrobe(set), { y0, y1 } = slidingHeights(d, slidingSetup(d)), floor = interiorFloorOf(d), top = d.h - PANEL;
    assert.ok(y0 - floor > 0 && y0 - floor <= .6, `${JSON.stringify(set)}: ${(y0 - floor) * 10} mm above the base`);
    assert.ok(top - y1 > 0 && top - y1 <= .6, `${JSON.stringify(set)}: ${(top - y1) * 10} mm under the top`);
  }
});

test('one groove under the top and one in the base for each track, on its leaves\' plane', () => {
  for (const set of SETS) {
    const d = wardrobe(set), { system } = slidingSetup(d), cuts = trackGrooves(d);
    assert.equal(cuts.length, 2 * system.tracks);
    for (const leaf of slidingLeaves(d)) for (const at of ['head', 'floor'] as const) {
      const g = cuts.find(c => c.at === at && c.track === leaf.track)!;
      assert.ok(leaf.z > g.z0 && leaf.z < g.z1, `${JSON.stringify(set)}: leaf ${leaf.index} runs over its ${at} groove`);
    }
  }
});

test('Make routes the track grooves, drills nothing into them and builds every gear in every joint system', () => {
  for (const set of SETS) for (const joints of JOINT_SYSTEMS) {
    const d = wardrobe(set, { construction: { joints, back: 'grooved' } } as Partial<EditorState>), mp = makePiece(alone(d), 1)!;
    const name = `${JSON.stringify(set)} with ${joints}`, { system } = slidingSetup(d);
    assert.deepEqual(verifyPiece(mp).map(f => f.what), [], name);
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
  const d = wardrobe({}, { secs: [[{ k: 'drawer', h: 22 }], [], [], [], [], []] } as Partial<EditorState>);
  const a = slidingAccess(d)!;
  assert.ok(a.pullouts.length > 0);
  assert.ok(a.pullouts.every(p => p.overTrack === 0), 'no track stands on the base');
});

test('a drawer the doors keep shut gets a remedy that frees it', () => {
  const apply = (d: EditorState, r: SlidingRemedy): EditorState => {
    const next = structuredClone(d);
    if (r.kind === 'bay-widths') next.wt = [...r.widths, ...next.wt.slice(r.widths.length)];
    else if (r.kind === 'leaves') next.fronts = { ...next.fronts, sliding: { ...next.fronts?.sliding, leaves: r.leaves } };
    else next.secs[r.bay]![r.item]!.y = (next.secs[r.bay]![r.item]!.y ?? 0) + r.by;
    return next;
  };
  let checked = 0;
  for (const n of [2, 3]) for (const leaves of [2, 3]) {
    const d = wardrobe({ leaves }, { n, secs: Array.from({ length: 6 }, (_, i) => i < n ? [{ k: 'drawer', h: 22 }] : []) } as Partial<EditorState>);
    if (slidingProblem(d)) continue;
    for (const p of slidingAccess(d)!.pullouts.filter(q => !q.opens)) {
      const remedies = slidingRemedies(d, p);
      assert.ok(remedies.length > 0, `${n} bays, ${leaves} leaves: bay ${p.bay} has no remedy`);
      const after = slidingAccess(apply(d, remedies[0]!))!.pullouts.find(q => q.bay === p.bay && q.item === p.item);
      assert.ok(after?.opens, `${n} bays, ${leaves} leaves: "${remedies[0]!.label}" leaves bay ${p.bay}'s drawer shut`);
      checked++;
    }
  }
  assert.ok(checked > 0, 'some layout keeps a drawer shut');
});

test('every system in the registry is offered', () => {
  assert.equal(SLIDING_SYSTEMS.length, (SLIDING_TRACK_ENTRY.variants ?? []).length);
});

test('Make hangs sliding doors as a fitter does: tracks into their grooves, each leaf built on the floor, then hung back track first', () => {
  for (const set of SETS) {
    const d = wardrobe(set), mp = makePiece(alone(d), 1)!, name = JSON.stringify(set), stages = mp.steps.map(s => s.stage);
    const at = (s: string) => stages.indexOf(s as typeof stages[number]);
    assert.ok(at('sliding-tracks') > at('back') && at('sliding-leaves') > at('sliding-tracks') && at('sliding-hang') > at('sliding-leaves'), `${name}: ${stages.join(', ')}`);
    const leaves = mp.steps[at('sliding-leaves')]!;
    assert.ok(leaves.boards.length && leaves.boards.every(i => mp.boards[i]!.name.startsWith('Sliding door')), `${name}: the leaves are built in their own step`);
    assert.ok(mp.steps[at('sliding-tracks')]!.items.some(i => mp.fittings[i]!.kind === 'slidingTrack'), `${name}: the tracks go in first`);
    const tl = assemblyTimeline(mp), hang = tl.steps[at('sliding-hang')]!, order = leafGroups(mp.boards);
    assert.equal(leafCount(mp), slidingSetup(d).leaves, name);
    assert.ok(hang.place[1] - hang.place[0] >= order.length * 4, `${name}: each leaf has its own turn to be hung`);
    // Back track first: no leaf is hung before one behind it.
    const z = (g: number[]) => mp.boards[g[0]!]!.z0;
    order.forEach((g, k) => assert.ok(k === 0 || z(order[k - 1]!) <= z(g) + 1e-9, `${name}: leaf ${k} hung before one behind it`));
    order.forEach((g, k) => {
      const [a, b] = hangWindow(mp, tl, k)!;
      const lying = slidingPose(mp, tl, playhead(tl, a - .01), g[0]!)!, hung = slidingPose(mp, tl, playhead(tl, b + .01), g[0]!)!;
      assert.ok(Math.abs(lying.angle + Math.PI / 2) < 1e-9 && lying.at[2] > d.d, `${name}: leaf ${k} lies face up in front of the piece until its turn`);
      assert.deepEqual([hung.angle, ...hung.at], [0, 0, 0, 0], `${name}: leaf ${k} is on its tracks once hung`);
    });
  }
});
