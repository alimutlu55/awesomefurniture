// The quality cards: what each level would make of the pieces chosen, true of these pieces, with what it costs against how
// they are now: the difference between the very totals Make shows for a piece built and fitted by a workshop.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createPieceQuotes } from '../../src/application/engine/piece-quotes';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { createQualityOffer } from '../../src/application/quality/quality-offer';
import { presetChoice } from '../../src/domain/furniture/piece-presets';

const platform = PLATFORM_STUDIO;
function room(...presets: string[]) {
  const scene = startingScene(), commands = createSceneCommands(() => scene, { studioCtx: platform, report: () => {}, checkpoint: () => {} });
  const pieces = presets.map(id => commands.addCabinet(false, 'regular', undefined, presetChoice(platform, id))!);
  const { offer, working } = createQualityOffer({ studioCtx: platform }), quotes = createPieceQuotes(platform);
  const workshop = (id: number) => quotes(scene, id, 'eur').find(q => q.profile.key === 'workshop')!.total;
  return { scene, commands, pieces, ids: pieces.map(p => p.id), offer, working, workshop };
}
const near = (a: number | undefined, b: number) => assert.ok(Math.abs(a! - b) < .01, `${a} is not ${b}`);

test('a chest: the three levels with what they give and cost against now, and after one is taken the difference is from that one', () => {
  const r = room('chest'), [id] = r.ids, before = r.workshop(id!), first = r.offer(r.scene, r.ids, 'eur');
  assert.deepEqual([first.cards.map(c => c.id), first.at, first.near], [['basic', 'good', 'best'], 'basic', undefined]);
  const [basic, good, best] = first.cards;
  assert.equal(basic!.more, 0);
  assert.ok(good!.more! > 0 && best!.more! > good!.more!);
  assert.ok(first.cards.every(c => c.lines.length && c.lines.length <= 4 && !c.sameAs));
  assert.ok(best!.kept && !good!.kept, 'too shallow for the heaviest runner: said on that card alone');

  r.commands.setQuality(r.ids, 'good');
  near(good!.more, r.workshop(id!) - before);
  const then = r.offer(r.scene, r.ids, 'eur');
  assert.equal(then.at, 'good');
  assert.equal(then.cards[1]!.more, 0);
  near(then.cards[0]!.more, -good!.more!);
  near(then.cards[2]!.more, best!.more! - good!.more!);
});

test('several pieces are priced together and described together; without a currency the cards say the same and no price', () => {
  const r = room('chest', 'bookcase'), both = r.offer(r.scene, r.ids, 'eur'), silent = r.offer(r.scene, r.ids);
  assert.ok(both.cards[1]!.more! > 0);
  assert.deepEqual(silent.cards, both.cards.map(({ more: _more, ...card }) => ({ ...card, more: undefined })));
  assert.equal(silent.at, 'basic');
});

test('a level that makes the same of a piece as the one before it says so, and the back is named where nothing else is and in no price', () => {
  const r = room('bookcase'), { cards, backs } = r.offer(r.scene, r.ids, 'eur');
  assert.deepEqual(cards.map(c => c.sameAs), [undefined, undefined, cards[1]!.label]);
  assert.notDeepEqual(cards[0]!.lines, cards[1]!.lines);
  assert.ok(backs);
  assert.deepEqual(cards.map(c => Math.round(c.more!)), [0, 0, 0]);
});

test('one choice changed by hand is a mix, and the nearest level is named', () => {
  const r = room('chest');
  r.commands.setQuality(r.ids, 'good');
  r.pieces[0]!.state.construction = { ...r.pieces[0]!.state.construction!, back: 'nailed' };
  const { at, near: closest, cards } = r.offer(r.scene, r.ids);
  assert.deepEqual([at, closest], [undefined, cards[1]!.label]);
});

test('the work comes in steps, so a whole kitchen never holds the view up', () => {
  const r = room('chest', 'chest', 'bookcase'), steps = [...r.working(r.scene, r.ids, 'eur')].length;
  assert.ok(steps >= 3 * 3 + 4, String(steps));
});
