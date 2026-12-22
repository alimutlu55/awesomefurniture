import assert from 'node:assert/strict';
import test from 'node:test';
import { DOOR_LIMITS } from '../../src/domain/wardrobe/door-layout';
import { MIN_CUT_BOARD } from '../../src/domain/wardrobe/shape/angle-cut';
import { practiceAgent } from '../helpers/practice-designs';

/**
 * What the review of the agents' bigger steps found on 2026-12-22, each an answer that said ok where the design was not:
 * a row run across the room's door, a shelf of less than nothing, doors too tall to hang, an open piece called empty.
 */
const start = async (spec: object) => {
  const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, ...spec } });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const apply = (...actions: object[]) => agent.call('apply', { design: made.design, revision: made.revision, actions });
  return { agent, made, apply, view: () => agent.call('view_design', { design: made.design }), check: () => agent.call('check', { design: made.design }) };
};
const unit = (kind: string, from: number, width: number) => ({ unit: kind, against: 1, from, width });
const spans = (design: any, kind: string) => design.pieces.filter((p: any) => p.kind === kind).map((p: any) => [p.from, p.to]).sort((a: number[], b: number[]) => a[0]! - b[0]!);
const wide = (openings: object[]) => ({ width: 400, depth: 340, height: 255, openings });

test('a row made as long as its wall stops before the room’s door', async () => {
  const { apply, view } = await start({ room: wide([{ kind: 'door', wall: 1, from: 260, width: 80 }]), kitchen: [unit('base', 0, 80), unit('base', 80, 80)] });
  const done = await apply({ do: 'fit-to-wall', piece: 1 });
  assert.equal(done.ok, true, JSON.stringify(done.problems));
  const row = spans(await view(), 'kitchen:base');
  assert.ok(row.at(-1)![1] <= 260 && row.at(-1)![1] > 240, JSON.stringify(row));
  assert.equal(done.review?.found.some((f: any) => /door/.test(f.says)) ?? false, false, JSON.stringify(done.review));
});
test('a row that ends at the door has nothing to be fitted to', async () => {
  const { apply } = await start({ room: wide([{ kind: 'door', wall: 1, from: 170, width: 80 }]), kitchen: [unit('base', 0, 80), unit('base', 80, 83)] });
  const done = await apply({ do: 'fit-to-wall', piece: 1 });
  assert.equal(done.ok, false, JSON.stringify(done.changed)); assert.match(done.problems[0].message, /door or window/);
});
test('under a window the row runs on, and no wall cabinet is hung across it', async () => {
  const { apply, view } = await start({ room: wide([{ kind: 'window', wall: 1, from: 200, width: 100, sill: 110, height: 100 }]),
    kitchen: [unit('base', 0, 80), unit('base', 80, 80), unit('upper', 0, 80), unit('upper', 80, 80)] });
  const done = await apply({ do: 'fit-to-wall', piece: 1 });
  assert.equal(done.ok, true, JSON.stringify(done.problems));
  const now = await view(), across = spans(now, 'kitchen:upper').filter(([a, b]: number[]) => b! > 200 && a! < 300);
  assert.deepEqual(across, [], JSON.stringify(spans(now, 'kitchen:upper')));
  assert.ok(spans(now, 'kitchen:base').at(-1)![1] >= 190, JSON.stringify(spans(now, 'kitchen:base')));
});

const parted = { room: { width: 300, depth: 340, height: 255 }, wardrobes: [{ against: 1, from: 0, width: 200, height: 220, steps: [
  { do: 'bays', count: 2 }, { do: 'place-partition', bay: 1, at: 70 }, { do: 'place-shelf', bay: 1, at: 100, left: 70.9, width: 26.4 }] }] };
const shelves = (piece: any) => piece.boards.filter((b: any) => b.kind === 'shelf').map((b: any) => b.across[1] - b.across[0]);
for (const action of [{ do: 'bay-width', bay: 1, width: 60 }, { do: 'bay-width', bay: 1, width: 75 }, { do: 'resize', width: 149 }, { do: 'resize', width: 152 }]) {
  test(`${action.do} to ${action.width} that leaves a shelf no room is refused, and nothing changes`, async () => {
    const { agent, made, apply } = await start(parted), view = () => agent.call('view_design', { design: made.design, piece: 1 }), before = await view();
    const done = await apply({ piece: 1, ...action });
    assert.equal(done.ok, false, JSON.stringify(shelves(await view()))); assert.match(done.problems[0].message, /in the way|move it/);
    assert.deepEqual(await view(), before);
  });
}
test('any width a parted wardrobe or its bay is given, what it answers ok to has shelves that can be cut and uprights inside their bay', async () => {
  for (const action of [...[55, 70, 80, 88, 95, 120].map(width => ({ do: 'bay-width', bay: 1, width })), ...[140, 160, 175, 185, 230, 300].map(width => ({ do: 'resize', width }))]) {
    const { agent, made, apply } = await start(parted), done = await apply({ piece: 1, ...action });
    if (!done.ok) continue;
    const piece = await agent.call('view_design', { design: made.design, piece: 1 });
    assert.ok(shelves(piece).every((w: number) => w >= MIN_CUT_BOARD - .1), JSON.stringify([action, shelves(piece)]));
    for (const p of piece.boards.filter((b: any) => b.kind === 'partition')) assert.ok(p.across[1] <= piece.bays[0][1] + .1 || p.across[0] >= piece.bays[0][1] - .1, JSON.stringify([action, p.across, piece.bays]));
  }
});

for (const width of [300, 400]) {
  test(`hinged doors on a planned wardrobe ${width} wide and 262 high are none too tall to hang`, async () => {
    const { agent, made, check } = await start({ room: { width: 420, depth: 360, height: 265 },
      wardrobes: [{ against: 1, from: 0, width, height: 262, doors: 'hinged', for: { long: 10, short: 60, folded: 60, shoes: 20, small: 20 } }] });
    const { fronts } = await agent.call('view_design', { design: made.design, piece: 1 });
    assert.ok(fronts.length); assert.deepEqual(fronts.filter((f: any) => f.opens === 'side' && f.up[1] - f.up[0] > DOOR_LIMITS.height).map((f: any) => f.up), []);
    assert.equal(new Set(fronts.filter((f: any) => f.opens === 'side' && f.up[0] < 20).map((f: any) => f.up[1])).size, 1, `one line all along: ${JSON.stringify(fronts.map((f: any) => f.up))}`);
    assert.equal((await check()).ready, true);
  });
}

test('an empty kitchen cabinet, or a wardrobe closed over nothing, is a warning; a wardrobe just added, open, only a note', async () => {
  const says = async (spec: object) => (await (await start(spec)).check()).findings.filter((f: any) => /nothing in/.test(f.title)).map((f: any) => f.severity);
  const room = { width: 300, depth: 340, height: 255 }, bays = { do: 'bays', count: 2 };
  assert.deepEqual(await says({ room, wardrobes: [{ against: 1, from: 0, width: 200 }] }), ['advice']);
  assert.deepEqual(await says({ room, wardrobes: [{ against: 1, from: 0, width: 200, steps: [bays, { do: 'doors', layout: 'bay' }] }] }), ['warning']);
  assert.deepEqual(await says({ room, wardrobes: [{ against: 1, from: 0, width: 200, steps: [bays, { do: 'sliding', leaves: 2 }] }] }), ['warning']);
  // An agent's cabinet comes without a door: empty, it is unfinished all the same.
  assert.deepEqual(await says({ room, kitchen: [unit('base', 0, 60)] }), ['warning']);
  assert.deepEqual(await says({ room, kitchen: [{ ...unit('base', 0, 60), steps: [{ do: 'doors', layout: 'bay' }] }] }), ['warning']);
});

test('a piece taken out by a change is not brought back by the same change', async () => {
  const { buildFromSpec } = await import('../../src/application/spec/build-from-spec'), { PLATFORM_OFFER } = await import('./platform-offer'), { createEditorMapper } = await import('../../src/application/projects/editor-mapper');
  const { PLATFORM_STUDIO } = await import('../helpers/platform-catalog'), room = { width: 400, depth: 340, height: 255 };
  const built = buildFromSpec({ specVersion: 1, room, kitchen: [unit('base', 0, 80), unit('base', 80, 80)] } as never, 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok); const onto = createEditorMapper({ studioCtx: PLATFORM_STUDIO }).projectToScene(built.project);
  const changed = buildFromSpec({ specVersion: 1, edit: [{ piece: 1, remove: true }, { piece: 1, width: 50 }] } as never, 'p', { offer: PLATFORM_OFFER, onto }) as any;
  assert.equal(changed.ok, false); assert.match(changed.problems[0].message, /taken out by this change/);
});

test('a sink or a hob keeps nothing: filling it is refused', async () => {
  const { made, apply } = await start({ room: wide([]), kitchen: [unit('base', 0, 80), { unit: 'sink-top', against: 1, from: 10 }] });
  const sink = made.pieces.find((p: any) => p.kind === 'kitchen:sink-top').piece, done = await apply({ do: 'fill', piece: sink, bay: 1, purpose: 'utensils' });
  assert.equal(done.ok, false, JSON.stringify(done.changed)); assert.match(done.problems[0].message, /cabinet/);
});
