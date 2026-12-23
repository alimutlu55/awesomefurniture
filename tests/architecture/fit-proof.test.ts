import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { FITTING_BODIES } from '../../src/furniture/domain/fit/fitting-bodies';
import { fitDefects } from '../../src/build/domain/fit/fit-proof';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { type MakePiece, makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { cargoFrame } from '../../src/furniture/domain/kitchen/cargo-sizes';
import { WASTE_BINS_ENTRY } from '../../src/catalogue/domain/hardware/waste-bin-hardware';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { FITTING_KINDS, fitting } from '../../src/design/domain/wardrobe/fittings';

/**
 * The fit proof (build/domain/fit/fit-proof.ts) itself: that it finds each of the four faults when a piece has one, and nothing
 * on a piece that has none. That everything the app offers passes it is `npm run check:fit`, which every build runs.
 */
const platform = studioContext(platformCatalog());
const make = (design: EditorDesign): MakePiece => makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, design }] }, 1)!;
const rules = (mp: MakePiece) => [...new Set(fitDefects(PLATFORM_STUDIO, mp).map(d => d.rule))];
type Board = MakePiece['boards'][number];
const moved = (mp: MakePiece, at: (b: Board) => boolean, by: Partial<Record<'x' | 'y' | 'z', number>>): MakePiece => ({ ...mp,
  boards: mp.boards.map(b => at(b) ? { ...b, x0: b.x0 + (by.x ?? 0), x1: b.x1 + (by.x ?? 0), y0: b.y0 + (by.y ?? 0), y1: b.y1 + (by.y ?? 0), z0: b.z0 + (by.z ?? 0), z1: b.z1 + (by.z ?? 0) } : b) });

test('every fitting has a body, and no body is for a fitting that does not exist', () => {
  assert.deepEqual(Object.keys(FITTING_BODIES).sort(), [...FITTING_KINDS].sort());
  for (const [kind, body] of Object.entries(FITTING_BODIES)) assert.ok('solids' in body || Object.values(body).every(v => typeof v !== 'string' || v.length > 10), `${kind} says what it is made of`);
});

test('a pull-out stands shut, opens all the way and shuts again at every width it is offered in', () => {
  const { basketsMm, slideMm } = cargoFrame(), least = Math.ceil(basketsMm[0]! + slideMm) / 10;
  assert.equal(fitting('cargo')!.fits.minWidth, least, 'its least width is its smallest basket and the slide beside it');
  assert.ok(fitting('pantry')!.fits.minWidth >= least, 'a pantry on the same frame is never offered narrower');
  for (let w = 15; w <= 60.001; w += .5) assert.deepEqual(fitDefects(PLATFORM_STUDIO, make({ ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'cargo'), w })), [], `${w} cm wide`);
});

test('waste bins take the room the maker\'s sets need: the narrowest to the widest, the shallowest and the lowest', () => {
  const sets = WASTE_BINS_ENTRY.variants!.map(v => v.set!), least = (sizes: number[]) => Math.min(...sizes) / 10, bins = fitting('bins')!;
  assert.deepEqual(bins.fits, { minWidth: least(sets.map(s => s.insideMm.min)), maxWidth: Math.max(...sets.map(s => s.insideMm.max)) / 10,
    minDepth: least(sets.map(s => s.insideDepthMm)), ownFront: true });
  assert.equal(bins.min, least(sets.map(s => s.heightMm)));
});

test('shut: a part standing in another is found, with how far', () => {
  const good = make(createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers')), shelfIntoSide = moved(make(createKitchenDesign(PLATFORM_STUDIO, 'base')), b => b.name === 'Base', { x: -1 });
  assert.deepEqual(fitDefects(PLATFORM_STUDIO, good), []);
  const found = fitDefects(PLATFORM_STUDIO, shelfIntoSide).filter(d => d.rule === 'shut');
  assert.ok(found.some(d => Math.abs(d.measured - 10) < .11), `10 mm into the side: ${found.map(d => d.what).join('; ')}`);
});

test('opens: a front with something in its way is found, and how far it gets', () => {
  const mp = make(createKitchenDesign(PLATFORM_STUDIO, 'base', 'cargo')), front = mp.boards.find(b => b.name === 'Cargo front')!;
  const post: Board = { ...mp.boards.find(b => b.name === 'Side')!, name: 'Post', x0: front.x0 + 2, x1: front.x0 + 4, y0: front.y0 + 10, y1: front.y1 - 10, z0: front.z1 + 15, z1: front.z1 + 17 };
  const found = fitDefects(PLATFORM_STUDIO, { ...mp, boards: [...mp.boards, post] });
  assert.ok(found.some(d => d.rule === 'opens' && /opens only 1\d\d(\.\d)? of \d+/.test(d.what)), found.map(d => d.what).join('; '));
});

test('held: a runner with no board against it is found', () => {
  const mp = make(createKitchenDesign(PLATFORM_STUDIO, 'tall', 'cargo-tall')), guide = mp.boards.find(b => b.name === 'Shelf' && b.note === 'fixed');
  assert.ok(guide, 'the frame brings the board its guide is screwed to');
  assert.deepEqual(rules(mp), []);
  assert.deepEqual(rules({ ...mp, boards: mp.boards.map(b => b === guide ? { ...b, y0: b.y0 + 20, y1: b.y1 + 20 } : b) }), ['held']);
});

test('Make refuses to build what does not fit: the fit proof is part of the one check behind Make, the drawings, the agents and Assembly', () => {
  const mp = make({ ...createEditorState(platform, 'drinks-cabinet'), h: 60 });
  const fit = fitDefects(PLATFORM_STUDIO, mp), said = verifyPiece(PLATFORM_STUDIO, mp).filter(d => d.kind === 'fit');
  assert.ok(fit.length > 0, 'two hinges need the same place on a door 14 cm tall');
  assert.deepEqual(said.map(d => d.what), fit.map(d => d.what));
});
