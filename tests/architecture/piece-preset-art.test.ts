import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { createPiecePresetArt } from '../../src/furniture/presentation/piece-preset-art';
const { piecePresetArt } = createPiecePresetArt({ studioCtx: PLATFORM_STUDIO });

/** The drawing's outline: the front, the top drawn 6 above it and the side 10 to its right, against the card's viewBox. */
function outline(svg: string) {
  const [, W, H] = svg.match(/viewBox="0 0 (\d+) (\d+)"/)!.map(Number);
  const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(k => Number(svg.match(new RegExp(`<rect\\b[^>]*\\s${k}="(-?[\\d.]+)"`))![1]));
  return { W: W!, H: H!, left: x!, top: y! - 6, right: x! + w! + 10, bottom: y! + h! };
}

test('storage pieces · every card drawing stays inside its picture, the tall dressing units too', () => {
  const sizes = [...PIECE_PRESETS.map(p => [p.id, p.size] as const), ['tall', { w: 100, h: 260, d: 60 }] as const, ['wide', { w: 300, h: 60, d: 40 }] as const];
  for (const [id, size] of sizes) {
    const preset = PIECE_PRESETS.find(p => p.id === id) ?? PIECE_PRESETS.find(p => p.id === 'shoe-cabinet')!;
    const o = outline(piecePresetArt(preset, size));
    assert.ok(o.left >= 0 && o.top >= 0 && o.right <= o.W && o.bottom <= o.H, `${id} (${size.w}×${size.h}) is drawn outside its picture: ${JSON.stringify(o)}`);
  }
});

test('storage pieces · a piece up to 130 cm tall keeps its drawing to scale with the others', () => {
  const chest = PIECE_PRESETS.find(p => p.id === 'chest')!;
  const low = outline(piecePresetArt(chest, { w: 60, h: 65 })), high = outline(piecePresetArt(chest, { w: 60, h: 130 }));
  assert.ok(Math.abs((high.bottom - high.top - 6) - 2 * (low.bottom - low.top - 6)) < .5, 'twice as tall, drawn twice as tall');
});

test('storage pieces · a card is drawn from the piece as it is built: the chest\'s four drawer fronts with their handles, the sideboard\'s doors', () => {
  const fronts = (svg: string) => [...svg.matchAll(/fill="#e3c89f"/g)].length, handles = (svg: string) => [...svg.matchAll(/stroke="#7d6040"/g)].length;
  const chest = piecePresetArt(PIECE_PRESETS.find(p => p.id === 'chest')!);
  assert.equal(fronts(chest), 4, 'four drawer fronts');
  assert.equal(handles(chest), 4, 'each with its handle');
  const sideboard = piecePresetArt(PIECE_PRESETS.find(p => p.id === 'sideboard')!);
  assert.equal(fronts(sideboard), 3 + 4, 'three drawers and two pairs of doors');
});

test('storage pieces · the desk\'s card shows the floor under its knee space', () => {
  const desk = PIECE_PRESETS.find(p => p.id === 'desk')!, svg = piecePresetArt(desk), o = outline(piecePresetArt(PIECE_PRESETS.find(p => p.id === 'chest')!, desk.size));
  const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map(m => m.slice(1).map(Number) as [number, number, number, number]);
  const scale = (o.right - 10 - o.left) / desk.size.w, at = (x: number, y: number) => rects.some(([rx, ry, w, h]) => {
    const px = o.left + x * scale, py = o.bottom - y * scale;
    return px > rx && px < rx + w && py > ry && py < ry + h;
  });
  assert.deepEqual([at(70, 5), at(70, 40), at(20, 5), at(120, 5)], [false, true, true, true], 'open at the feet, its back above them, drawers either side');
});
