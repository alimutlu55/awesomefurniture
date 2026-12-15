import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { panelSpan, pathSpan, rulerStep, sketchRulersMarkup } from '../../src/presentation/sketch/sketch-rulers';

test('ruler tick spacing uses 10-division graduated steps down to millimetres across cm, mm, and in', () => {
  // Centimetres: 10 divisions per major interval, scaling all the way down to 1 mm (0.1 cm) ticks when zoomed in.
  assert.deepEqual(rulerStep(40, 'cm'), { minor: .1, mid: .5, major: 1 });
  assert.deepEqual(rulerStep(10, 'cm'), { minor: .5, mid: 2.5, major: 5 });
  assert.deepEqual(rulerStep(5, 'cm'), { minor: 1, mid: 5, major: 10 });
  assert.deepEqual(rulerStep(2.5, 'cm'), { minor: 2, mid: 10, major: 20 });
  assert.deepEqual(rulerStep(1.2, 'cm'), { minor: 5, mid: 25, major: 50 });
  assert.deepEqual(rulerStep(.6, 'cm'), { minor: 10, mid: 50, major: 100 });
  // Millimetres: exact 10-division mm intervals down to 1 mm minor ticks.
  assert.deepEqual(rulerStep(46, 'mm'), { minor: 1, mid: 5, major: 10 });
  assert.deepEqual(rulerStep(2.5, 'mm'), { minor: 20, mid: 100, major: 200 });
  assert.deepEqual(rulerStep(1.5, 'mm'), { minor: 50, mid: 250, major: 500 });
  // Inches: fractional 1/8 in when zoomed in, 1 in minor ticks inside 10 in major at typical zoom.
  assert.deepEqual(rulerStep(16, 'in'), { minor: .125, mid: .5, major: 1 });
  assert.deepEqual(rulerStep(2.5, 'in'), { minor: 1, mid: 5, major: 10 });
  assert.deepEqual(rulerStep(1.0, 'in'), { minor: 2, mid: 10, major: 20 });
});

test('edge rulers start cleanly at 0 from the bottom-left corner with graduated minor/mid/major ticks, centered numerals, no negatives, and active unit', () => {
  const view = { x0: -40, x1: 280, y0: -40, y1: 280 };
  const idle = sketchRulersMarkup({ view, width: 800, height: 800, scale: 2.5, unit: 'cm' });
  assert.ok(idle.includes('class="skr-bg"'), 'renders seamless L-strip');
  assert.ok(idle.includes('x="23" y="793.5" text-anchor="start" dominant-baseline="central">0</text>'), 'bottom ruler starts cleanly at 0');
  assert.ok(idle.includes('x="72" y="793.5" text-anchor="middle" dominant-baseline="central">20</text>'), 'bottom 20 numeral is dead-centered directly under the 20 major tick at x=72');
  assert.ok(idle.includes('x="7" y="728" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 7 728)">20</text>'), 'left 20 numeral is dead-centered directly beside the 20 major tick at y=728');
  assert.ok(idle.includes('class="skr-tick"') && idle.includes('class="skr-tick is-mid"') && idle.includes('class="skr-tick is-major"'), 'renders minor, halfway mid, and major ruler ticks');
  assert.ok(!idle.includes('−') && !idle.includes('>-'), 'never renders negative tick labels');
  assert.ok(idle.includes('>cm</text>'), 'renders cm badge');
  assert.ok(!idle.includes('skr-span'), 'no active span highlight when idle');

  // Horizontal shelf stroke: 95 cm long at y = 70 (101 cm above the bottom ruler corner at botY=778).
  const shelf = pathSpan([{ x: 20, y: 70 }, { x: 115, y: 70.4 }]);
  const drawingShelf = sketchRulersMarkup({ view, width: 800, height: 800, scale: 2.5, unit: 'cm', span: shelf, active: true });
  assert.ok(drawingShelf.includes('class="skr-pill is-span"') && drawingShelf.includes('>95</text>'), 'bottom ruler shows live 95 cm drawn length');
  assert.ok(drawingShelf.includes('class="skr-pill is-pos"') && drawingShelf.includes('>101</text>'), 'left ruler shows live 101 cm position matching its ticks');

  // Millimetre mode: unit badge, mm ticks, and exact mm live readout.
  const drawingMm = sketchRulersMarkup({ view, width: 800, height: 800, scale: 2.6, unit: 'mm', span: shelf, active: true });
  assert.ok(drawingMm.includes('>mm</text>'), 'shows mm unit badge');
  assert.ok(drawingMm.includes('>200</text>') && drawingMm.includes('>400</text>'), 'shows round mm numerals');
  assert.ok(drawingMm.includes('>950</text>'), 'shows live mm drawn length');

  // Inch mode: unit badge, whole inch ticks, and exact tenth-of-inch live readout.
  const drawingIn = sketchRulersMarkup({ view, width: 800, height: 800, scale: 2.5, unit: 'in', span: shelf, active: true });
  assert.ok(drawingIn.includes('>in</text>'), 'shows in unit badge');
  assert.ok(drawingIn.includes('>10</text>') && drawingIn.includes('>20</text>') && drawingIn.includes('>60</text>'), 'shows clean whole inch numerals');
  assert.ok(drawingIn.includes('>37.4</text>'), 'shows live inch drawn length');

  // Box outline stroke: clears nearby numerals behind active pills.
  const boxStroke = pathSpan([{ x: 20, y: 10 }, { x: 20, y: 230 }, { x: 200, y: 230 }, { x: 200, y: 10 }]);
  const drawingBox = sketchRulersMarkup({ view, width: 800, height: 800, scale: 2.5, unit: 'cm', span: boxStroke, active: true });
  assert.ok(drawingBox.includes('>180</text>') && drawingBox.includes('>220</text>'), 'both rulers show live drawn width and height');
  assert.ok(!drawingBox.includes('class="skr-num" x="372"'), '140 numeral on bottom ruler clears out behind 180 pill at mid x=375');

  // Moving/stretching a vertical board highlights its vertical span and horizontal position.
  const upright = panelSpan({ axis: 'v', at: 100, from: 10, to: 150 });
  const stretching = sketchRulersMarkup({ view, width: 800, height: 800, scale: 2.5, unit: 'cm', span: upright, active: true });
  assert.ok(stretching.includes('>140</text>') && stretching.includes('>131</text>'));
});
