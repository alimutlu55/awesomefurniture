// Filler strips for agents: `strips` on a wardrobe and a storage piece, the `filler-strip` step, what is read back, and
// Make's report (application/spec/). Every one is the editor's own command, refused with the editor's reason.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSpecFor } from '../../src/app/agent-design';
import { createMakeReport } from '../../src/application/spec/make-report';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import type { EditorScene } from '../../src/application/projects/editor-scene';

const S = PLATFORM_STUDIO;
const alcove = { width: 220, depth: 300, height: 250 };
type Result = ReturnType<typeof checkSpecFor>;
const check = (spec: Record<string, unknown>, onto?: EditorScene) => checkSpecFor(S, { specVersion: 1, ...spec }, onto ? { onto } : {});
const built = ({ result }: Result) => { assert.ok(result.ok, JSON.stringify(result)); return (result as unknown as { report: { wardrobes: any[]; room: any } }).report; };
const problem = ({ result }: Result) => { assert.equal(result.ok, false); return (result as unknown as { problems: { path: string; message: string }[] }).problems[0]!; };
const sceneOf = ({ project }: Result) => createEditorMapper({ studioCtx: S }).projectToScene(project!)! as EditorScene;

test('a spec\'s strips: true takes the gap or the usual width, a number that width, and the carcass is what is left between the walls', () => {
  const filled = built(check({ room: alcove, wardrobes: [{ against: 1, doors: 'hinged', height: 250, strips: { left: true, right: true, top: true } }] })).wardrobes[0];
  assert.deepEqual([filled.strips, filled.width, filled.height], [{ left: 5, right: 5, top: 5 }, 210, 245]);
  const wide = built(check({ room: alcove, storage: [{ piece: 'bookcase', against: 1, from: 6, strips: { left: true } }] })).wardrobes[0];
  assert.deepEqual([wide.strips, wide.from], [{ left: 6 }, 6]);
  const own = built(check({ room: alcove, wardrobes: [{ against: 1, from: 0, width: 150, strips: { left: 8 } }] })).wardrobes[0];
  assert.deepEqual([own.strips, own.width, own.from], [{ left: 8 }, 142, 8]);
});

test('a wardrobe that fills its stretch of wall comes out as Fit between walls makes it: the same without a width, with fill, with both strips asked for, and by fit', () => {
  const like = (spec: Record<string, unknown>, onto?: EditorScene) => {
    const made = check(spec, onto), [{ strips, width, from }] = built(made).wardrobes as [any];
    return { strips, width, from, bays: sectionWidths(S, sceneOf(made).wardrobes[0]!.state) };
  };
  const first = like({ room: alcove, wardrobes: [{ against: 1, doors: 'hinged', height: 230 }] });
  assert.deepEqual([first.strips, first.width, first.from], [{ left: 5, right: 5 }, 210, 5]);
  assert.deepEqual(like({ room: alcove, wardrobes: [{ against: 1, fill: true, doors: 'hinged', height: 230 }] }), first);
  assert.deepEqual(like({ room: alcove, wardrobes: [{ against: 1, doors: 'hinged', height: 230, strips: { left: true, right: true } }] }), first);
  const wide = sceneOf(check({ room: alcove, wardrobes: [{ against: 1, from: 0, width: 220, doors: 'hinged', height: 230 }] }));
  assert.deepEqual(like({ fit: [1] }, wide), first);
  // A neighbour at one end: no strip there.
  const beside = built(check({ room: alcove, wardrobes: [{ against: 1, from: 0, width: 80, height: 230 }, { against: 1, height: 230 }] }));
  assert.deepEqual(beside.wardrobes.map(w => [w.from, w.width, w.strips]), [[0, 80, {}], [80, 135, { right: 5 }]]);
});

test('what a spec says itself of a stretch it fills is kept: a strip\'s width, none at a side, a drawn layout\'s bays', () => {
  const one = (over: Record<string, unknown>) => { const [w] = built(check({ room: alcove, wardrobes: [{ against: 1, doors: 'hinged', height: 230, ...over }] })).wardrobes; return [w.strips, w.from, w.width]; };
  assert.deepEqual(one({ strips: { left: 8 } }), [{ left: 8, right: 5 }, 8, 207]);
  assert.deepEqual(one({ strips: { left: 0 } }), [{ right: 5 }, 0, 215]);
  assert.deepEqual(one({ strips: { left: 0, right: 0 } }), [{}, 0, 220]);
  const cell = { fill: 'shelves', count: 3, front: 'pair' }, drawn = sceneOf(check({ room: alcove, wardrobes: [{ against: 1, height: 230, layout: { axis: 'v', at: 95, a: cell, b: cell } }] })).wardrobes[0]!.state;
  assert.deepEqual([drawn.wallStrips, drawn.w, Math.round(sectionWidths(S, drawn)[0]!)], [{ left: 5, right: 5 }, 210, 94]);
});

test('a stretch too narrow for the least wardrobe and its strips keeps its wardrobe as wide as it is, and the report says why', () => {
  const [w] = built(check({ room: { width: 27, depth: 300, height: 250 }, wardrobes: [{ against: 1, height: 200 }] })).wardrobes;
  assert.deepEqual([w.width, w.strips], [27, {}]);
  assert.match(w.warnings.join(), /too narrow/);
});

test('a strip that cannot be put on is refused at its path with the editor\'s reason', () => {
  const far = problem(check({ room: alcove, wardrobes: [{ against: 1, from: 50, width: 100, strips: { left: true } }] }));
  assert.equal(far.path, 'wardrobes[0].strips.left');
  assert.match(far.message, /No wall/);
  assert.equal(problem(check({ room: alcove, wardrobes: [{ against: 1, strips: { left: 20 } }] })).path, 'wardrobes.0.strips.left', 'a width no strip has: the spec\'s own check');
});

test('the filler-strip step puts one on, sets its width and takes it off; moved away by an edit, it goes and the report says so', () => {
  const start = sceneOf(check({ room: alcove, wardrobes: [{ against: 1, from: 5, width: 150 }] }));
  const step = (scene: EditorScene, ...steps: unknown[]) => check({ edit: [{ piece: 1, steps }] }, scene);
  const on = step(start, { do: 'filler-strip', side: 'left' });
  assert.deepEqual(built(on).wardrobes[0].strips, { left: 5 });
  assert.deepEqual(built(step(sceneOf(on), { do: 'filler-strip', side: 'left', width: 7 })).wardrobes[0].strips, { left: 7 });
  assert.deepEqual(built(step(sceneOf(on), { do: 'filler-strip', side: 'left' })).wardrobes[0].strips, { left: 5 }, 'asked for what it is, it is done');
  assert.deepEqual(built(step(sceneOf(on), { do: 'filler-strip', side: 'left', strip: 'off' })).wardrobes[0].strips, {});
  assert.match(problem(step(start, { do: 'filler-strip', side: 'right' })).message, /No wall/);
  const moved = built(check({ edit: [{ piece: 1, against: 1, from: 40 }] }, sceneOf(on))).wardrobes[0];
  assert.deepEqual(moved.strips, {});
  assert.match(moved.warnings.join(), /filler strip at the left wall is gone/);
  const unit = sceneOf(check({ room: alcove, kitchen: [{ unit: 'base', against: 1, from: 0 }] }));
  assert.equal(built({ result: checkSpecFor(S, { specVersion: 1, room: alcove, kitchen: [{ unit: 'base', against: 1, from: 0 }] }).result } as Result).wardrobes[0].strips, null);
  assert.match(problem(step(unit, { do: 'filler-strip', side: 'left' })).message, /takes no filler strips/);
});

test('the up-to-ceiling step makes a piece as high as it can be stood up, a strip closing the rest; asked again it is done, out of reach it says why', () => {
  const up = (height: number, over: Record<string, unknown> = {}, steps: unknown[] = [{ do: 'up-to-ceiling' }]) => check({ room: { ...alcove, height }, wardrobes: [{ against: 1, from: 5, width: 150, height: 210, depth: 60, ...over, steps }] });
  const [w] = built(up(250)).wardrobes;
  assert.ok(w.height <= 241.6 && w.height > 235, 'it still goes up: ' + w.height);
  assert.deepEqual(w.strips, { top: Math.round((250 - w.height) * 10) / 10 });
  assert.equal(built(up(250, {}, [{ do: 'up-to-ceiling' }, { do: 'up-to-ceiling' }])).wardrobes[0].height, w.height);
  const high = problem(up(400));
  assert.equal(high.path, 'wardrobes[0].steps[0]');
  assert.match(high.message, /ceiling is too high/);
  assert.match(problem(up(250, { corners: { r: 20, topLeft: true } })).message, /rounded corner/);
});

test('Make for agents lists the strips at what is cut, their battens and the step that fits them; the check finds nothing wrong with them', () => {
  const made = check({ room: alcove, wardrobes: [{ against: 1, doors: 'hinged', height: 230, strips: { left: true, right: true } }] });
  const { pieces } = createMakeReport({ studioCtx: S }).makeReport(sceneOf(made)), [piece] = pieces;
  const parts = piece!.parts.filter(p => /strip/i.test(p.name));
  assert.deepEqual(parts.map(p => [p.name, p.qty, p.width]), [['Filler strip', 2, 65], ['Strip batten', 1, 60], ['Strip batten', 1, 60]]);
  assert.ok(piece!.buildable, JSON.stringify(piece!.defects));
  assert.ok(piece!.assembly.steps.some(s => /filler strip/i.test(s.title)));
});

test('a cable hole in the top and a strip under the ceiling stand clear of each other, however shallow the piece', () => {
  for (const depth of [30, 40, 60]) for (const width of [60, 100]) {
    const made = check({ room: alcove, wardrobes: [{ against: 1, width, height: 245, depth, strips: { top: true }, steps: [{ do: 'cable-hole', bay: 1, in: 'top' }] }] });
    assert.deepEqual(built(made).wardrobes[0].strips, { top: 5 }, `${width} x ${depth}`);
    const { pieces, hardware } = createMakeReport({ studioCtx: S }).makeReport(sceneOf(made));
    assert.ok(pieces[0]!.buildable, `${width} x ${depth}: ${JSON.stringify(pieces[0]!.defects)}`);
    assert.match(JSON.stringify(hardware), /grommet/i, `${width} x ${depth}`);
  }
});

test('a top of the piece\'s own beside its strips: one that stands out in front leaves them, one that stands out at the sides takes theirs, with the reason', () => {
  const start = (steps: unknown[]) => check({ room: alcove, wardrobes: [{ against: 1, doors: 'hinged', height: 245, strips: { left: true, right: true, top: true }, steps }] });
  for (const thickness of [18, 25, 38]) for (const front of [0, 20]) for (const edge of ['square', 'rounded', 'slanted']) {
    const name = `${thickness} mm, ${front} out, ${edge}`, made = start([{ do: 'top', thickness, front }]);
    const shaped = check({ edit: [{ piece: 1, steps: [{ do: 'top', edge }] }] }, sceneOf(made)), kept = shaped.result.ok ? shaped : made;
    assert.deepEqual(built(kept).wardrobes[0].strips, { left: 5, right: 5, top: 5 }, name);
    const piece = createMakeReport({ studioCtx: S }).makeReport(sceneOf(kept)).pieces[0]!;
    assert.ok(piece.buildable, `${name}: ${JSON.stringify(piece.defects)}`);
  }
  const out = built(check({ edit: [{ piece: 1, steps: [{ do: 'top', sides: 20 }] }] }, sceneOf(start([])))).wardrobes[0];
  assert.deepEqual([out.strips, out.topBoard.pastSidesMm], [{ top: 5 }, 20]);
  assert.match(out.warnings.join(' '), /left wall is gone\. The top stands out past the sides here.*right wall is gone\. The top stands/);
});

test('a wall measured at three heights: the room step takes them, the wall reads them back drawn at the narrowest, and Make\'s strips are cut wider', () => {
  const steps = (...room: unknown[]) => ({ room: { width: 240, depth: 300, height: 250, steps: room }, wardrobes: [{ against: 1, doors: 'hinged', height: 230 }] });
  const measured = { do: 'wall-length', wall: 1, top: 240, middle: 239.6, bottom: 239.1 }, made = check(steps(measured)), { room, wardrobes: [w] } = built(made);
  assert.deepEqual([room.walls[0].length, room.walls[0].widths, room.walls[1].widths], [239.1, { top: 240, middle: 239.6, bottom: 239.1 }, undefined]);
  assert.deepEqual([w.width, w.strips, w.warnings ?? []], [229.1, { left: 5, right: 5 }, []]);
  const piece = createMakeReport({ studioCtx: S }).makeReport(sceneOf(made)).pieces[0]!;
  assert.deepEqual([piece.parts.filter(p => p.name === 'Filler strip').map(p => [p.qty, p.width]), piece.buildable], [[[2, 74]], true]);
  // One length makes it a wall measured once; so does another length given later, and the piece says so.
  assert.equal(built(check(steps(measured, { do: 'wall-length', wall: 1, length: 239.1 }))).room.walls[0].widths, undefined);
  const later = check({ room: { steps: [{ do: 'wall-length', wall: 1, length: 238 }] } }, sceneOf(made)), after = built(later);
  assert.deepEqual([after.room.walls[0].length, after.room.walls[0].widths, sceneOf(later).wardrobes[0]!.state.stripsWider], [238, undefined, undefined]);
  assert.match(after.wardrobes[0].warnings.join(), /three heights are gone/);
  // Refused at the step: the editor's reason, or what it needs.
  const refused = (step: Record<string, unknown>) => problem(check(steps({ do: 'wall-length', wall: 1, ...step })));
  assert.match(refused({ top: 240, middle: 239, bottom: 225 }).message, /too far apart/);
  assert.match(refused({ top: 240, middle: 239 }).message, /"top", "middle" and "bottom" together/);
  assert.match(refused({}).message, /"length"/);
  assert.equal(refused({ length: 240, top: 240, middle: 239, bottom: 239 }).path, 'room.steps[0]');
});
