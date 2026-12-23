import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import assert from 'node:assert/strict';
import test from 'node:test';
import { type PartRef, partActions } from '../../src/assistants/app/agent-actions';
import { type AgentAction, changeSpec } from '../../src/assistants/app/agent-apply';
import { checkSpecFor } from '../../src/assistants/app/agent-design';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { createPieceView } from '../../src/spec/application/piece-view';
import { createDesignReader, wholeDesign } from '../../src/spec/application/read-design';
import { placedOnce } from '../../src/layout/domain/room-pieces';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { doorSpaces } from '../../src/furniture/domain/wardrobe/door-layout';
import { leafKey } from '../../src/furniture/domain/wardrobe/front-styles';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { type PracticeDesign, practiceDesign } from '../helpers/practice-designs';

/**
 * An agent has no eyes but the text, so nothing it can change may leave the text as it was. Every action is taken on a
 * corner, a drawer cabinet and a wardrobe, and on the room they stand in, one at a time; what the design is after it must
 * read differently. An action that writes down what was so already (a default, a width it had) changes nothing.
 */
const offer = createSpecOffer(S), mapper = createEditorMapper({ studioCtx: S }), view = createPieceView({ studioCtx: S }), reader = createDesignReader({ studioCtx: S });
/** How many values of one choice are tried, and which of the designs' pieces. */
const VALUES = 3, PIECES: Readonly<Partial<Record<PracticeDesign, readonly number[]>>> = { 'l-kitchen': [1], 'u-kitchen': [5], 'bedroom-wall': [2] };

const read = (scene: EditorScene, piece?: number) => JSON.stringify(piece ? view.viewPiece(scene, piece) : [view.viewRoom(scene), wholeDesign(reader.readDesign(scene))]);
/** Everything as it stands and is cut; a room's door that says nothing of its own hangs on the left and opens in. */
const built = (scene: EditorScene) => {
  const pieces = placedOnce(S, drawingInputOf(scene)), openings = scene.studio?.openings.map(o => ({ ...o, hinge: o.hinge ?? 'left', swing: o.swing ?? 'in' }));
  return JSON.stringify([{ ...scene.studio, openings }, pieces.map(p => [p.x, p.y, p.z, p.angle, pieceBoards(S, p, pieces)])]);
};
type Tree = Readonly<Record<string, unknown>>;
/** The saved values two designs differ in, a length to a hundredth of a millimetre. */
function differing(a: unknown, b: unknown, at = ''): { at: string; written: boolean }[] {
  if (a === b || typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < .001) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object') return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => differing((a as Tree)[k], (b as Tree)[k], `${at}.${k}`));
  return [{ at, written: a === undefined || b === undefined }];
}
const saved = (scene: EditorScene) => JSON.parse(JSON.stringify([scene.wardrobes, scene.studio]));

function partsOf(scene: EditorScene, pieces: readonly number[]): PartRef[] {
  const inside = pieces.flatMap((piece): PartRef[] => {
    const { state } = scene.wardrobes[piece - 1]!, bays = Array.from({ length: state.n }, (_, i) => i + 1);
    return [{ piece }, ...bays.map(bay => ({ piece, bay })), ...bays.flatMap(bay => state.secs[bay - 1]!.map((_, j) => ({ piece, bay, fitting: j + 1 }))), ...state.dividers.map((_, i) => ({ piece, board: i + 1 })),
      ...doorSpaces(S, state, createWardrobeGeometry(S, () => state).widths()).map(d => ({ piece, door: leafKey(d.bay, d.row) }))];
  });
  const studio = scene.studio!, number = ({ id }: { id: string }) => Number(id.slice(1));
  return [...inside, {}, { wall: number(studio.walls[0]!) }, ...studio.openings.map(o => ({ opening: number(o) }))];
}
/** The example of an action, and the same with each of a choice's first values. */
const taken = ({ example, fields }: { readonly example: object; readonly fields: Readonly<Record<string, object | string>> }) => [example,
  ...Object.entries(fields).flatMap(([name, field]) => typeof field === 'object' && 'values' in field && Array.isArray(field.values) ? field.values.slice(0, VALUES).map(value => ({ ...example, [name]: value })) : [])];

for (const [name, pieces] of Object.entries(PIECES) as [PracticeDesign, readonly number[]][]) test(`${name}: whatever an agent changes reads differently after it`, async () => {
  const { scene } = await practiceDesign(name), was = mapper.projectToScene(checkSpecFor(S, { specVersion: 1 }, { onto: scene }).project!)!, before = new Map<number | undefined, string>(), unseen: string[] = [];
  const asBuilt = built(was), asSaved = saved(was);
  let changed = 0;
  for (const part of partsOf(scene, pieces)) {
    if (!before.has(part.piece)) before.set(part.piece, read(was, part.piece));
    for (const action of new Map(partActions(scene, part, offer)!.actions.flatMap(a => taken(a as never)).map(a => [JSON.stringify(a), a as AgentAction])).values()) {
      const change = changeSpec([action]);
      if ('problems' in change) continue;
      const { result, project } = checkSpecFor(S, change.spec, { onto: scene });
      if (!result.ok || !project) continue;
      const is = mapper.projectToScene(project)!, apart = differing(asSaved, saved(is));
      if (!apart.length) continue;
      changed++;
      const same = part.piece && !is.wardrobes[part.piece - 1] ? false : read(is, part.piece) === before.get(part.piece);
      if (same && !(apart.every(d => d.written) && built(is) === asBuilt)) unseen.push(`${JSON.stringify(action)}: ${apart.map(d => d.at).join(', ')}`);
    }
  }
  assert.ok(changed > 40, `${changed} changes made`);
  assert.deepEqual(unseen, []);
});

test('every value an agent may choose says what it is, there or in the catalog topic it names', async () => {
  const unsaid = new Set<string>();
  for (const [name, pieces] of Object.entries(PIECES) as [PracticeDesign, readonly number[]][]) {
    const { scene } = await practiceDesign(name);
    for (const part of partsOf(scene, pieces)) for (const action of partActions(scene, part, offer)!.actions) for (const [field, f] of Object.entries(action.fields as Readonly<Record<string, any>>)) {
      if (f.type !== 'choice' || f.catalog) continue;
      for (const value of f.values ?? Object.values(f.by ?? {}).flatMap((by: any) => Object.values(by).flat())) if (Number.isNaN(Number(value)) && !f.means?.[value as string]) unsaid.add(`${action.do}.${field}: ${value}`);
    }
  }
  assert.deepEqual([...unsaid], []);
});
