import { BACK_FIXINGS } from '../../src/catalogue/domain/construction/back-methods';
import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readInk, type InkOptions } from '../../src/ideas/domain/sketch/ink/ink-read';
import type { InkPoint } from '../../src/ideas/domain/sketch/ink/ink-shape';
import { markFront, markSpace, movePanel, stretchPanel, T, type SketchDrawing } from '../../src/ideas/domain/sketch/sketch-panels';
import { drawingFromSketch, recognize, tidyFrame } from '../../src/ideas/domain/sketch/sketch-recognize';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { resizeFrame } from '../../src/furniture/domain/sketch/sketch-edits';
import { sketchProblems } from '../../src/furniture/domain/sketch/sketch-rules';
import { newSketch } from '../../src/design/domain/sketch/sketch';
import { sketchCanvasMarkup } from '../../src/ideas/presentation/sketch/sketch-canvas';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { alone } from './rule-fixtures';
import { PLATFORM_OFFER } from './platform-offer';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import strokes from '../helpers/hand-strokes.cjs';

const materials = studioContext(platformCatalog()).offered('materials').map(entry => entry.item);
type Px = { x: number; y: number };
const { hand } = strokes as { hand(points: Px[], options?: Record<string, unknown>): Px[] };

const PHONE = { name: 'phone', scale: .75, touch: true, hz: 60 };
const DESKTOP = { name: 'desktop', scale: .4, touch: false, hz: 125 };
const toWorld = (pts: Px[], scale: number): InkPoint[] => pts.map(p => ({ x: p.x * scale, y: -p.y * scale }));
const inkOpts = (s: typeof PHONE): InkOptions => ({ scale: s.scale, touch: s.touch, frame: { w: [20, 600], h: [40, 300] } });

function assertBuildable(d: SketchDrawing, why: string) {
  const seen = recognize(d);
  assert.ok(seen.sketch, `${why}: recognized as a piece`);
  assert.deepEqual(seen.problems, [], `${why}: no drawing problems`);
  assert.deepEqual([...seen.roles.values()].filter(r => r === 'loose'), [], `${why}: no loose boards`);
  const { design, leaves } = sketchToDesign(PLATFORM_STUDIO, seen.sketch, PLATFORM_OFFER.offersFitting, undefined, materials);
  assert.deepEqual(sketchProblems(PLATFORM_STUDIO, seen.sketch, design, PLATFORM_OFFER.offersFitting, leaves), [], `${why}: no sketch problems`);
  for (const joints of JOINT_SYSTEMS) for (const back of BACK_FIXINGS) {
    const mp = makePiece(PLATFORM_STUDIO, alone({ ...design, construction: { joints, back } }), 1);
    assert.ok(mp, `${why}: makePiece ${joints}/${back}`);
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(f => `${f.kind}: ${f.what}`), [], `${why}: verifyPiece ${joints}/${back}`);
  }
  return { seen, design };
}

test('L-corner made by shortening boards (the screenshot) is valid, tidy, and buildable in every joint system', () => {
  const base = drawingFromSketch(newSketch(240, 240, 60));
  const box = recognize(base).box!, inL = box.x0 + T, inB = recognize(base).cells[0]!.rect.y0;
  // Horizontal shelf from left side to upright, upright from base up under shelf (matching screenshot geometry).
  const drawn: SketchDrawing = {
    ...base,
    panels: [
      ...base.panels,
      { id: 'h1', axis: 'h', at: inB + 60, from: inL, to: inL + 95 },
      { id: 'v1', axis: 'v', at: inL + 95, from: inB, to: inB + 60 - T / 2 },
    ],
  };
  const tidied = tidyFrame(drawn);
  const { seen } = assertBuildable(tidied, 'L-corner from handles');
  assert.equal(seen.cells.length, 3, 'three open rooms: bottom-left cubby, bottom-right, upper space');
  assert.equal(seen.roles.get('h1'), 'inner');
  assert.equal(seen.roles.get('v1'), 'inner');
  // Reopening the built 3D design keeps the L-corner intact.
  const built = sketchToDesign(PLATFORM_STUDIO, seen.sketch!, PLATFORM_OFFER.offersFitting, undefined, materials).design;
  const read = designToSketch(PLATFORM_STUDIO, built, PLATFORM_OFFER.offersFitting);
  assert.ok(read.ok);
  assertBuildable(drawingFromSketch(read.sketch), 'reopened L-corner');
});

test('one-stroke L-corners, U-bridges, C-niches, Z-steps, and closed corner boxes are understood across screens and paces', () => {
  const start = drawingFromSketch(newSketch(240, 240, 60));
  const box = recognize(start).box!;
  for (const s of [PHONE, DESKTOP]) {
    const pt = (u: number, v: number): Px => ({ x: (box.x0 + u * (box.x1 - box.x0)) / s.scale, y: -(box.y0 + v * (box.y1 - box.y0)) / s.scale });
    const shapes: [string, number, Px[]][] = [
      ['L bottom-left', 6, [pt(.02, .28), pt(.42, .28), pt(.42, .04)]],
      ['L bottom-left reversed', 6, [pt(.42, .04), pt(.42, .28), pt(.02, .28)]],
      ['L top-right', 6, [pt(.58, .96), pt(.58, .72), pt(.98, .72)]],
      ['U bridge', 7, [pt(.25, .04), pt(.25, .30), pt(.75, .30), pt(.75, .04)]],
      ['C niche', 7, [pt(.02, .30), pt(.42, .30), pt(.42, .65), pt(.02, .65)]],
      ['Z stepped', 7, [pt(.02, .62), pt(.48, .62), pt(.48, .30), pt(.98, .30)]],
      ['closed corner box', 6, [pt(.02, .04), pt(.02, .30), pt(.42, .30), pt(.42, .04), pt(.02, .04)]],
    ];
    for (const [name, wantPanels, pts] of shapes) {
      for (const pace of ['steady', 'quick'] as const) {
        const why = `${s.name} ${pace} ${name}`;
        const m = readInk(toWorld(hand(pts, { seed: 5, pace, hz: s.hz, wobble: s.touch ? 1.8 : 1.2 }), s.scale), start, inkOpts(s));
        assert.equal(m.kind, 'drawing', `${why}: ${m.said}`);
        const d = tidyFrame((m as { drawing: SketchDrawing }).drawing);
        assert.equal(d.panels.length, wantPanels, why);
        assertBuildable(d, why);
      }
    }
  }
});

test('two-stroke L-corners, deliberate partial boards, and extending a partial board work naturally', () => {
  const start = drawingFromSketch(newSketch(240, 240, 60));
  const box = recognize(start).box!;
  const pt = (u: number, v: number): Px => ({ x: (box.x0 + u * (box.x1 - box.x0)) / PHONE.scale, y: -(box.y0 + v * (box.y1 - box.y0)) / PHONE.scale });
  const stroke = (pts: Px[], d: SketchDrawing, seed: number) => readInk(toWorld(hand(pts, { seed, pace: 'steady', hz: PHONE.hz }), PHONE.scale), d, inkOpts(PHONE));
  // Shelf first (short partial shelf from left wall), then upright meeting its end.
  const m1 = stroke([pt(.02, .28), pt(.42, .28)], start, 1);
  assert.equal(m1.kind, 'drawing');
  const d1 = tidyFrame((m1 as { drawing: SketchDrawing }).drawing);
  assertBuildable(d1, 'partial shelf from left wall');
  const m2 = stroke([pt(.42, .04), pt(.42, .28)], d1, 2);
  assert.equal(m2.kind, 'drawing');
  const d2 = tidyFrame((m2 as { drawing: SketchDrawing }).drawing);
  assert.equal(d2.panels.length, 6);
  assertBuildable(d2, '2-stroke L (shelf then upright)');
  // Drawing a shelf inside the bottom-left L-cubby snaps across the cubby.
  const m3 = stroke([pt(.06, .15), pt(.38, .15)], d2, 3);
  assert.equal(m3.kind, 'drawing');
  const d3 = tidyFrame((m3 as { drawing: SketchDrawing }).drawing);
  assert.equal(d3.panels.length, 7);
  assertBuildable(d3, 'shelf inside L-cubby');
  // Extending the partial shelf across the rest of the wardrobe works instead of refusing.
  const ext = stroke([pt(.20, .28), pt(.98, .28)], d1, 4);
  assert.equal(ext.kind, 'drawing');
  const dExt = tidyFrame((ext as { drawing: SketchDrawing }).drawing);
  assert.equal(dExt.panels.length, 5);
  assert.equal(recognize(dExt).cells.length, 2, 'extended shelf splits full width into 2 spaces');
  assertBuildable(dExt, 'extended partial shelf');
});

test('pinwheel and crossing partial boards are valid and buildable in every joint system', () => {
  const base = drawingFromSketch(newSketch(240, 240, 60));
  const box = recognize(base).box!, inL = box.x0 + T, inR = box.x1 - T, inB = recognize(base).cells[0]!.rect.y0, inT = box.y1 - T;
  const pinwheel: SketchDrawing = {
    ...base,
    panels: [
      ...base.panels,
      { id: 'v1', axis: 'v', at: inL + 80, from: inB, to: inB + 140 + T / 2 },
      { id: 'h1', axis: 'h', at: inB + 140, from: inL, to: inL + 80 - T / 2 },
      { id: 'v2', axis: 'v', at: inL + 150, from: inB + 80 - T / 2, to: inT },
      { id: 'h2', axis: 'h', at: inB + 80, from: inL + 80 + T / 2, to: inR },
    ],
  };
  assertBuildable(pinwheel, 'pinwheel layout');
  // Crossing partial boards (+) inside the space split cleanly at the upright's faces.
  const cross: SketchDrawing = {
    ...base,
    panels: [
      ...base.panels,
      { id: 'v1', axis: 'v', at: inL + 80, from: inB, to: inB + 140 },
      { id: 'h1', axis: 'h', at: inB + 70, from: inL, to: inL + 150 },
    ],
  };
  assertBuildable(cross, 'crossing partial boards');
});

test('sub-rooms around an L-corner hold their own fills, doors close the bay, and moving or resizing keeps everything joined', () => {
  const base = drawingFromSketch(newSketch(240, 240, 60));
  const box = recognize(base).box!, inL = box.x0 + T, inB = recognize(base).cells[0]!.rect.y0;
  let d: SketchDrawing = tidyFrame({
    ...base,
    panels: [
      ...base.panels,
      { id: 'h1', axis: 'h', at: inB + 60, from: inL, to: inL + 95 - T / 2 },
      { id: 'v1', axis: 'v', at: inL + 95, from: inB, to: inB + 60 + T / 2 },
    ],
  });
  const cells = recognize(d).cells;
  assert.equal(cells.length, 3);
  const cubby = cells.find(c => c.rect.x1 - c.rect.x0 < 100)!;
  const upper = cells.find(c => c.rect.y0 > inB + 50)!;
  const right = cells.find(c => c.rect.x0 > inL + 90)!;
  d = markSpace(d, cubby.rect, { fill: 'drawers', count: 3 });
  d = markSpace(d, upper.rect, { fill: 'rail' });
  d = markSpace(d, right.rect, { fill: 'shelves', count: 2 });
  assertBuildable(d, 'L-corner with drawers, rail, and shelves');
  // A rail placed in the low 60 cm cubby reports its problem on the cubby's exact sub-room path.
  const badRail = markSpace(d, cubby.rect, { fill: 'rail', count: undefined });
  const badSeen = recognize(badRail);
  const badBuilt = sketchToDesign(PLATFORM_STUDIO, badSeen.sketch!, PLATFORM_OFFER.offersFitting, undefined, materials);
  const badProbs = sketchProblems(PLATFORM_STUDIO, badSeen.sketch!, badBuilt.design, PLATFORM_OFFER.offersFitting, badBuilt.leaves);
  assert.ok(badProbs.some(p => p.path === cubby.path && /rail needs/.test(p.message)), JSON.stringify(badProbs));
  // Moving the upright drags the joined horizontal shelf with it; moving the shelf drags the upright with it.
  const movedV = movePanel(d, 'v1', inL + 110, 2).drawing;
  assert.equal(movedV.panels.find(p => p.id === 'h1')!.to, Math.round((inL + 110 - T / 2) * 10) / 10);
  const movedH = movePanel(movedV, 'h1', inB + 80, 2).drawing;
  assert.equal(movedH.panels.find(p => p.id === 'v1')!.to, Math.round((inB + 80 + T / 2) * 10) / 10);
  assertBuildable(movedH, 'moved L-corner');
  // Stretching a shortened shelf back toward the upright snaps cleanly.
  const shortened = stretchPanel(d, 'h1', 'to', inL + 70, 2).drawing;
  const snapped = stretchPanel(shortened, 'h1', 'to', inL + 93.8, 2).drawing;
  assertBuildable(tidyFrame(snapped), 'stretched L-corner');
  // Resizing the frame scales partial boards and sub-rooms proportionally.
  const resized = resizeFrame(recognize(d).sketch!, { w: 200, h: 220 });
  assert.ok(resized.ok, !resized.ok ? resized.message : '');
  assertBuildable(drawingFromSketch(resized.sketch), 'resized L-corner');
  // Bay doors close the outer leaf once without losing sub-room fills.
  const withPair = markFront(d, cubby.leafRect!, { front: 'pair' });
  const seenDoor = recognize(withPair);
  const markup = sketchCanvasMarkup({ drawing: withPair, seen: seenDoor, px: .5, view: { x0: -20, x1: 260, y0: -20, y1: 260 } });
  assert.equal((markup.match(/class="skc-front"/g) ?? []).length, 2, 'one pair of door leaves over the bay, not per sub-room');
});

test('genuinely unbuildable boards are still refused: floating boards and tiny open-ended shelves', () => {
  const base = drawingFromSketch(newSketch(240, 240, 60));
  const box = recognize(base).box!, inL = box.x0 + T, inB = recognize(base).cells[0]!.rect.y0;
  // Floating shelf in mid-air touching nothing.
  const floating: SketchDrawing = { ...base, panels: [...base.panels, { id: 'f1', axis: 'h', at: inB + 100, from: inL + 40, to: inL + 120 }] };
  const rFloat = recognize(floating);
  assert.equal(rFloat.roles.get('f1'), 'loose');
  assert.ok(rFloat.problems.some(p => p.panel === 'f1'));
  // Tiny 10 cm cantilevered shelf with an unsupported open end.
  const tiny: SketchDrawing = { ...base, panels: [...base.panels, { id: 't1', axis: 'h', at: inB + 60, from: inL, to: inL + 10 }] };
  const rTiny = recognize(tiny);
  assert.equal(rTiny.roles.get('t1'), 'loose');
  assert.ok(rTiny.problems.some(p => p.panel === 't1' && /16 cm/.test(p.message)));
});
