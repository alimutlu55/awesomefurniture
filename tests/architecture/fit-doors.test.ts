import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { projectToScene } from '../../src/application/projects/editor-mapper';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { type MakePiece, makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { fitting, startingPurpose } from '../../src/domain/wardrobe/fittings';
import { withFrontOverlay } from '../../src/domain/wardrobe/front-styles';
import { parseDesignSpec } from '../../src/infrastructure/serialization/design-spec-codec';
import { PLATFORM_OFFER } from './platform-offer';

/** Every kind of door a wardrobe is offered, over what stands behind it: each stands shut, opens and shuts again, because
 * the fitting, its depth or the strips beside it make the room (wider cases: `npm run check:fit`). */
const platform = catalogPort(platformCatalog());
const it = (k: string) => ({ k, h: fitting(k)!.height, purpose: startingPurpose(k as never, false) });
const wardrobe = (w: number, bays: string[][], change: object = {}): EditorDesign => ({ ...createEditorState(platform), w, h: 240, d: 60, n: bays.length, doors: 'hinged',
  secs: Array.from({ length: 6 }, (_, i) => (bays[i] ?? []).map(it)), ...change }) as unknown as EditorDesign;
const make = (design: EditorDesign): MakePiece => makePiece({ pieces: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, design }] }, 1, PLATFORM_KNOWN)!;
const wrong = (design: EditorDesign) => verifyPiece(make(design), PLATFORM_KNOWN).map(d => d.what);
const PULLS = ['drawer', 'sdrawer', 'shoepull', 'basket', 'pants'];

test('a glass door opens past the drawers behind it: its hinges leave it standing in the opening, so they get strips', () => {
  for (const w of [45, 60, 100]) for (const kind of PULLS) assert.deepEqual(wrong(wardrobe(w, [[kind]], { doors: 'glass' })), [], `${kind}, ${w} cm wide`);
});

test('an inset door has the fittings, and a pull-out frame, set back behind it', () => {
  for (const w of [60, 100]) for (const kind of [...PULLS, 'cargo', 'pantry']) for (const overlay of ['inset', 'half'])
    assert.deepEqual(wrong(withFrontOverlay(wardrobe(w, [[kind]]), overlay, PLATFORM_KNOWN)), [], `${kind}, ${overlay}, ${w} cm wide`);
});

test('an inset door\'s hinges and handle are on the door, not on the drawer front behind it', () => {
  const mp = make(withFrontOverlay(wardrobe(60, [['drawer']]), 'inset', PLATFORM_KNOWN)), on = (kind: string) => new Set(mp.fittings.filter(f => f.kind === kind).map(f => mp.boards[f.boards[0]!]!.name));
  assert.deepEqual([...on('hinge')], ['Door']);
});

test('sliding doors stand over anything that pulls out, and as many as four slide', () => {
  for (const w of [140, 200, 300]) for (const kind of PULLS) assert.deepEqual(wrong(wardrobe(w, [[kind], [kind]], { fronts: { sliding: {} } })), [], `${kind}, ${w} cm wide`);
  for (const w of [240, 260, 280, 300]) assert.deepEqual(wrong(wardrobe(w, [[], []], { fronts: { sliding: { leaves: 4 } } })), [], `four leaves, ${w} cm wide`);
});

test('a rail put under a sloped top brings a shelf that stays clear of the slope', () => {
  for (const [shape, width] of [['sloped', 220], ['sloped', 240], ['sloped', 300], ['attic', 220]] as const) {
    const built = buildFromSpec(parseDesignSpec({ specVersion: 1, wardrobes: [{ width, height: 220, shape, doors: 'hinged', steps: [{ do: 'add-fitting', bay: 1, kind: 'long' }] }] }, platformKnownItems()), 'x', { offer: PLATFORM_OFFER });
    assert.ok(built.ok, `${shape} ${width}: ${JSON.stringify(built)}`);
    assert.deepEqual(wrong(projectToScene(built.project, PLATFORM_KNOWN)!.wardrobes[0]!.state), [], `${shape} ${width} cm wide`);
  }
});

test('a door beside a step in the top ends at the low side of it, with room there for its hinges', () => {
  for (const [shape, width, height, kind] of [['window', 300, 240, 'pants'], ['window', 320, 220, 'pants'], ['window', 340, 240, 'drawer'], ['stepped', 220, 230, 'drawer'], ['alcove', 220, 230, 'drawer']] as const) {
    const built = buildFromSpec(parseDesignSpec({ specVersion: 1, wardrobes: [{ width, height, shape, doors: 'hinged', steps: [{ do: 'add-fitting', bay: 2, kind }] }] }, platformKnownItems()), 'x', { offer: PLATFORM_OFFER });
    assert.ok(built.ok, `${shape} ${width} × ${height}: ${JSON.stringify(built)}`);
    const mp = make(projectToScene(built.project, PLATFORM_KNOWN)!.wardrobes[0]!.state), at = `${shape} ${width} × ${height} cm, ${kind}`;
    assert.deepEqual(verifyPiece(mp, PLATFORM_KNOWN).map(d => d.what), [], at);
    for (const door of mp.boards.filter(b => b.stock === 'door')) assert.equal(door.outline, undefined, `${at}: every door is square, none keeps a strip up beside the riser`);
  }
});
