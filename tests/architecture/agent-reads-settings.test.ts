import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneDescriber } from '../../src/application/spec/describe-scene';
import type { PieceDress } from '../../src/application/spec/describe-piece';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { practiceAgent } from '../helpers/practice-designs';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';

/**
 * What an assistant sets on a piece it can read back: in view_design of the piece, in the whole design at once, and in
 * what the change itself answers. A step whose value nobody can see is a step an assistant sets again and again.
 */
const WARDROBE = 1, DESK = 2, CHEST = 3;
async function furnished() {
  const agent = practiceAgent();
  let { design, revision } = await agent.call('start_design', { spec: { specVersion: 1, room: { width: 500, depth: 400 },
    storage: [{ piece: 'desk', against: 1, from: 100 }, { piece: 'chest', against: 3, from: 100 }], wardrobes: [{ against: 2, from: 5, width: 150, height: 220, depth: 60 }] } });
  assert.ok(design);
  const view = (args: object) => agent.call('view_design', { design, ...args });
  const apply = async (...actions: object[]) => {
    const said = await agent.call('apply', { design, revision, actions });
    assert.equal(said.problems, undefined, JSON.stringify(said.problems));
    revision = said.revision;
    return said;
  };
  return { agent, view, apply };
}
/** Every part of a piece's dress: one the report gains does not compile here until it is named. */
const DRESS = Object.keys({ finishes: 1, handle: 1, metal: 1, fronts: 1, stand: 1, drawerFronts: 1, strips: 1, drawerSizing: 1, equalDoors: 1, drawerRunner: 1, quality: 1, settings: 1 } satisfies Record<keyof PieceDress, 1>);
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

test('every part of how a piece is dressed is read back: of the piece by itself and of the design in one answer', async () => {
  const { agent, view, apply } = await furnished();
  await apply({ do: 'quality', piece: CHEST, level: 'best' });
  const scene = createEditorMapper({ studioCtx: S }).projectToScene(agent.document())!;
  const all = await view({ part: 'all' });
  for (const [i, piece] of createSceneDescriber({ studioCtx: S }).describeScene(scene).wardrobes.entries()) {
    const report = plain(piece), dress = Object.fromEntries(DRESS.map(part => [part, report[part]])), read = (await view({ piece: i + 1 })).dress;
    assert.deepEqual(read, dress, piece.name);
    for (const [part, value] of Object.entries(dress)) {
      const group = all.dress[part]?.find((g: any) => g.pieces === 'all' || g.pieces.includes(i + 1));
      assert.ok(group, `${part} of ${piece.name} is in the whole`);
      const { pieces: _pieces, ...rest } = group;
      assert.deepEqual('value' in rest ? rest.value : rest, value, `${part} of ${piece.name}`);
    }
  }
});

/** One change each: the action, the piece, and where its answer is read. `short`: said in the design in short too. */
const CHANGES: readonly { readonly does: { readonly do: string; readonly [field: string]: unknown }; readonly piece: number; readonly reads: (piece: any) => unknown; readonly is: unknown; readonly short?: string }[] = [
  { does: { do: 'used-by', who: 'child', height: 140 }, piece: DESK, reads: p => p.usedBy, is: { key: 'child', height: 140 }, short: 'usedBy' },
  { does: { do: 'on-top', what: 'television' }, piece: CHEST, reads: p => p.onTop, is: 'television' },
  { does: { do: 'top', thickness: '25' }, piece: CHEST, reads: p => p.topBoard?.thicknessMm, is: 25 },
  { does: { do: 'stand', stand: 'legs', legs: 'square-leg', height: '15' }, piece: CHEST, reads: p => [p.dress.stand, !!p.legs], is: ['legs', true] },
  { does: { do: 'drawer-runner', runner: 'hidden-mount' }, piece: CHEST, reads: p => p.dress.drawerRunner?.id, is: 'hidden-mount' },
  { does: { do: 'quality', level: 'best' }, piece: CHEST, reads: p => [p.dress.quality.level, p.dress.quality.notTaken?.length], is: ['best', 1] },
  { does: { do: 'filler-strip', side: 'left' }, piece: WARDROBE, reads: p => p.dress.strips.left, is: 5 },
  { does: { do: 'cable-hole', bay: 2, in: 'back' }, piece: DESK, reads: p => p.cableHoles?.map((h: any) => [h.bay, h.in]), is: [[2, 'back']] },
  { does: { do: 'bay-floor', bay: 2, floor: 'board' }, piece: DESK, reads: p => p.openFloor ?? 'none', is: 'none' },
  { does: { do: 'change-fitting', bay: 1, fitting: 4, insert: 'cutlery' }, piece: CHEST, reads: p => p.inside[3].insert, is: 'cutlery' },
];
for (const { does, piece, reads, is, short } of CHANGES) test(`what ${does.do} sets is read back in the piece, in the whole and in the answer to the change`, async () => {
  const { view, apply } = await furnished(), before = plain(reads(await view({ piece })) ?? null);
  assert.notDeepEqual(before, is, 'it was not so before');
  const { changed } = await apply({ ...does, piece });
  assert.deepEqual(plain(reads(await view({ piece }))), is, 'in the piece');
  const all = await view({ part: 'all' }), whole = all.pieces.find((p: any) => p.piece === piece);
  const dress = Object.fromEntries(Object.entries<any[]>(all.dress).flatMap(([part, groups]) => groups.filter(g => g.pieces === 'all' || g.pieces.includes(piece)).map(({ pieces: _pieces, ...rest }) => [part, 'value' in rest ? rest.value : rest])));
  assert.deepEqual(plain(reads({ ...whole, dress })), is, 'in the whole');
  assert.deepEqual(plain(changed.pieces.find((p: any) => p.piece === piece) && true), true, 'the change says the piece reads differently');
  if (short) assert.ok((await view({})).pieces.find((p: any) => p.piece === piece)[short], 'in short');
});
