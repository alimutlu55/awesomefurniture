import assert from 'node:assert/strict';
import test from 'node:test';
import { partActions, type PartRef } from '../../src/assistants/app/agent-actions';
import { changeSpec, type AgentAction } from '../../src/assistants/app/agent-apply';
import { checkSpecFor } from '../../src/assistants/app/agent-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';

/**
 * How a step is offered on a part: the fields that part takes, an example that can be sent as it is, or why it cannot be
 * done now. A wardrobe with a pull-out for shoes and a drawer on the left, coats on the right, and a door on each bay.
 */
const built = checkSpecFor(S, { specVersion: 1, room: { width: 400, depth: 340, height: 260 }, wardrobes: [{ against: 1, from: 5, width: 200, height: 220, depth: 60, steps: [
  { do: 'bays', count: 2 }, { do: 'add-fitting', bay: 1, kind: 'shoepull' }, { do: 'place-fitting', bay: 1, kind: 'drawer', from: 100, height: 20 },
  { do: 'place-fitting', bay: 2, kind: 'long', from: 0, height: 150 }, { do: 'doors', layout: 'bay' }] }] });
const scene = createEditorMapper({ studioCtx: S }).projectToScene(built.project!)!;
interface Offer { do: string; example: Record<string, unknown>; fields: Record<string, { values?: unknown[]; by?: Record<string, Record<string, unknown[]>>; optional?: true; count?: number; first?: unknown[] }> }
const PIECE = { piece: 1 }, SHOES = { piece: 1, bay: 1, fitting: 1 }, DRAWER = { piece: 1, bay: 1, fitting: 2 }, COATS = { piece: 1, bay: 2, fitting: 1 }, DOOR = { piece: 1, door: '0.0' };
const offered = (part: PartRef) => {
  const { actions, notNow } = partActions(scene, part, createSpecOffer(S));
  return { actions: actions as unknown as Offer[], step: (key: string) => actions.find(a => a.do === key) as unknown as Offer, why: (key: string) => notNow.find(n => n.do === key)?.why };
};

test('every example can be sent as it is, and names the part it is done to', () => {
  let sent = 0;
  for (const part of [PIECE, { piece: 1, bay: 1 }, SHOES, DRAWER, COATS, DOOR]) for (const { do: key, example } of offered(part).actions) {
    const { door, ...numbered } = part as { door?: string };
    assert.deepEqual({ ...example, ...numbered }, example, key);
    if (door && 'door' in example) assert.equal(example.door, door);
    const change = changeSpec([example as unknown as AgentAction]);
    assert.ok(!('problems' in change), `${key}: ${JSON.stringify(change)}`);
    const { result } = checkSpecFor(S, change.spec, { onto: scene });
    assert.ok(result.ok, `${JSON.stringify(example)}: ${JSON.stringify(result)}`);
    sent++;
  }
  assert.ok(sent > 50, `${sent} examples`);
});

test('an example leaves out what may be left out, and has the part\'s own sizes where it has them', () => {
  assert.deepEqual(offered(DRAWER).step('fitting-height').example, { do: 'fitting-height', piece: 1, bay: 1, fitting: 2, height: 20 });
  assert.deepEqual(offered(COATS).step('change-fitting').example, { do: 'change-fitting', piece: 1, bay: 2, fitting: 1 });
  const finish = offered(PIECE).step('finish'), { count, first } = finish.fields.decor!;
  assert.ok(count! > first!.length, 'a long list is counted and begun');
  assert.equal(finish.example.decor, first![0]);
});

test('a choice that follows another is given for each value of that one, and the example\'s two go together', () => {
  const { example, fields } = offered(PIECE).step('build-method'), methods = fields.method!.by!.family!;
  assert.deepEqual(Object.keys(methods), fields.family!.values);
  assert.equal(example.family, 'carcass');
  assert.equal(example.method, methods.carcass![0]);
  assert.equal(fields.method!.values, undefined);
  assert.ok(new Set(Object.values(methods).map(String)).size > 1);
});

test('a field is offered where the fitting has it, and a step that cannot be done now says why', () => {
  assert.ok('tray' in offered(SHOES).step('change-fitting').fields);
  assert.ok(!('tray' in offered(COATS).step('change-fitting').fields));
  assert.equal(offered(PIECE).why('sliding-panels'), 'Its doors do not slide: set them with door-kind first.');
  assert.equal(offered(COATS).why('pull-down-rail'), 'A pull-down rail does not fit there, or is not offered here.');
  assert.equal(offered(DOOR).why('door-hinge'), 'A pair of doors hinges outwards and meets in the middle: set it to one leaf (door-leaves) to choose its side.');
});
