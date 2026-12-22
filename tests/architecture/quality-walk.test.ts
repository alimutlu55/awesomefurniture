// Every ready-made storage piece, every kitchen unit and a wardrobe with drawers and doors, taken through the quality levels
// and back: each level reads back as itself, is built and opens, costs more than the one before where it is built otherwise,
// and Basic gives the piece back to the digit.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { createPieceLevels } from '../../src/application/quality/piece-levels';
import { buildModel } from '../../src/domain/engine/build-model';
import { builderProfile } from '../../src/domain/engine/catalog/builder-profiles';
import { quote } from '../../src/domain/engine/catalog/quote';
import { PIECE_PRESET_IDS, presetChoice } from '../../src/domain/furniture/piece-presets';
import { fitDefects } from '../../src/domain/fit/fit-proof';
import { KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { hasCarcass } from '../../src/domain/make/board-values';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { pieceMaking } from '../../src/domain/quality/piece-making';
import { qualityWords } from '../../src/domain/quality/quality-words';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { alone } from './rule-fixtures';

const ctx = PLATFORM_STUDIO, { offered, take, read } = createPieceLevels({ studioCtx: ctx });
const [basic, good, best] = offered();
const plain = (design: EditorDesign) => JSON.stringify(design);

/** A piece as the editor adds it. */
function added(add: (scenes: ReturnType<typeof createSceneCommands>) => { state: EditorDesign } | null | undefined): EditorDesign {
  const scenes = createSceneCommands(() => scene, { studioCtx: ctx, report: () => {}, announce: () => {} }), scene = startingScene();
  const piece = add(scenes);
  assert.ok(piece);
  return structuredClone(piece.state);
}
const faults = (design: EditorDesign) => {
  const made = makePiece(ctx, alone(design), 1);
  // A sink or a hob on its own: a worktop fixture, no piece to build.
  return !made ? [] : [...verifyPiece(ctx, made), ...fitDefects(ctx, made)].map(d => d.what);
};
const profile = builderProfile('workshop')!;
const price = (design: EditorDesign) => quote(ctx, buildModel(ctx, alone(design), { construction: profile.construction }), profile, 'eur').total;

/** A wardrobe with drawers and doors, and kitchen cabinets behind doors: added open, as every one is, and closed by a person. */
const closed = (design: EditorDesign) => {
  const said: string[] = [];
  createDesignCommands(ctx, () => design as EditorState, { report: m => said.push(m) }, { fittings: undefined, items: ctx, limits: ctx.limits }).setDoors('hinged');
  assert.notEqual(design.doors, 'none', said.join());
  return design;
};
/** What a person gets besides the back. */
const words = (design: EditorDesign) => qualityWords([{ ...pieceMaking(ctx, design), back: undefined }]).lines.join();
const PIECES: readonly (readonly [string, () => EditorDesign])[] = [
  ...PIECE_PRESET_IDS.map(id => [id, () => added(s => s.addCabinet(false, 'regular', undefined, presetChoice(ctx, id)))] as const),
  ...KITCHEN_PRESETS.map(({ key }) => [`kitchen ${key}`, () => added(s => s.addKitchenUnit(key))] as const),
  ...['base', 'upper', 'tall'].map(key => [`kitchen ${key} with doors`, () => closed(added(s => s.addKitchenUnit(key)))] as const),
  ['wardrobe with drawers behind doors', () => closed(added(s => s.addCabinet(false, 'regular', undefined, presetChoice(ctx, 'dressing-drawers'))))],
];

for (const [name, make] of PIECES) test(`${name}: through the levels and back to Basic`, () => {
  const piece = make();
  assert.equal(read([piece]).at?.id, 'basic', 'a new piece is Basic');
  let last = { design: piece, eur: price(piece) };
  for (const level of [good!, best!]) {
    const taken = take(last.design, level.level);
    // A panel, a shelf or a worktop fixture on its own has no back, drawers or doors: Good is what it is already. So it is of
    // lockers, whose coats need the depth a groove would take: the level says so.
    if (hasCarcass(piece) && (taken.design !== piece || !taken.kept.length)) assert.equal(read([taken.design]).at?.id, level.id);
    else if (level === good) assert.equal(plain(taken.design), plain(piece));
    assert.deepEqual(faults(taken.design), faults(piece));
    // Dearer where a person gets more, never cheaper; the back alone costs the same here, for a workshop grooves it at every level.
    const eur = price(taken.design), more = words(taken.design) !== words(last.design);
    assert.ok(more ? eur > last.eur : eur === last.eur, `${level.label}: ${last.eur} to ${eur}`);
    if (process.env.SHOW) console.log(name, level.id, taken.changed.join(), taken.kept.map(k => k.why).join(' | '), last.eur, '->', eur);
    last = { design: taken.design, eur };
  }
  assert.equal(plain(take(last.design, basic!.level).design), plain(piece));
});
