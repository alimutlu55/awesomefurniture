import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { piecePresetArt } from '../../src/presentation/editor/piece-preset-art';

/** The drawing's outline: the front, the top drawn 6 above it and the side 10 to its right, against the card's viewBox. */
function outline(svg: string) {
  const [, W, H] = svg.match(/viewBox="0 0 (\d+) (\d+)"/)!.map(Number);
  const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(k => Number(svg.match(new RegExp(`<rect\\b[^>]*\\s${k}="(-?[\\d.]+)"`))![1]));
  return { W: W!, H: H!, left: x!, top: y! - 6, right: x! + w! + 10, bottom: y! + h! };
}

test('storage pieces · every card drawing stays inside its picture, the tall dressing units too', () => {
  const sizes = [...PIECE_PRESETS.map(p => [p.id, p.size] as const), ['tall', { w: 100, h: 260, d: 60 }] as const, ['wide', { w: 300, h: 60, d: 40 }] as const];
  for (const [id, size] of sizes) {
    const o = outline(piecePresetArt({ size, look: 'doors' }, size));
    assert.ok(o.left >= 0 && o.top >= 0 && o.right <= o.W && o.bottom <= o.H, `${id} (${size.w}×${size.h}) is drawn outside its picture: ${JSON.stringify(o)}`);
  }
});

test('storage pieces · a piece up to 130 cm tall keeps its drawing to scale with the others', () => {
  const low = outline(piecePresetArt({ size: { w: 60, h: 65, d: 45 }, look: 'drawers' })), high = outline(piecePresetArt({ size: { w: 60, h: 130, d: 45 }, look: 'drawers' }));
  assert.ok(Math.abs((high.bottom - high.top - 6) - 2 * (low.bottom - low.top - 6)) < .5, 'twice as tall, drawn twice as tall');
});
