import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createSizingCommands } from '../../src/furniture/application/commands/sizing-commands';
import { parameter } from '../../src/furniture/domain/construction/parameters';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { railsBehindDoors } from './interior-probe';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platform = studioContext(platformCatalog());

/** B14 review: re-facing a rail (a resize, a new hanging depth) never removes it. A fixed rail faces front where the clear
 * depth is short and it is wide enough (railFacing); else it keeps hanging side-facing. A resize removes it only where it
 * did before B14. */

type Doors = 'open' | 'hinged' | 'sliding';
/** Four bays of hanging, side-facing as Auto design and saved designs have them. */
function hanging(w: number, d: number, doors: Doors): EditorDesign {
  return Object.assign(createEditorState(platform), {
    w, d, n: 4, wt: [1, 1, 1, 1, 1, 1], doors: doors === 'open' ? 'none' : 'hinged',
    ...(doors === 'sliding' ? { fronts: { sliding: {} } } : {}),
    secs: [[{ k: 'long', h: 160 }], [{ k: 'short', h: 106 }], [{ k: 'short', h: 106 }], [{ k: 'long', h: 160 }], [], []],
  }) as EditorDesign;
}
/** A resize that does not touch the depth: 2 cm lower, then the sizing commands' refit. What is left, bay by bay. */
function refit(design: EditorDesign) {
  const rules = createWardrobeGeometry(PLATFORM_STUDIO, () => design as never);
  const effects = { report: () => {}, milestone: () => {}, changed: () => {} };
  design.h -= 2;
  createSizingCommands({ studioCtx: PLATFORM_STUDIO, getDesign: () => design as never, effects, rules: rules as never }).refitAfterSize();
  return design.secs.slice(0, 4).map(bay => bay.map(it => `${it.k}:${it.front ? 'front' : 'side'}`).join(' '));
}
const bayWidth = (design: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => design as never).widths()[0]!;

test('refit · behind sliding doors a resize keeps every rail: side-facing in narrow bays, front-facing in wide ones', () => {
  for (const [w, d, facing] of [
    [200, 55, 'side'], [200, 60, 'side'], [200, 63, 'side'], [200, 66, 'side'],
    [240, 55, 'front'], [240, 60, 'front'], [240, 63, 'front'], [240, 66, 'side'],
  ] as const) {
    const design = hanging(w, d, 'sliding');
    assert.deepEqual(refit(design), [`long:${facing}`, `short:${facing}`, `short:${facing}`, `long:${facing}`], `${w} wide, ${d} deep (bays ${bayWidth(design).toFixed(1)})`);
  }
});

test('refit · open and hinged pieces keep, face and remove rails exactly as before B14', () => {
  // Before B14: a rail faced front under 55 cm deep, where it needed a 55 cm wide bay; else it needed 55 cm of depth.
  const before = (d: number, bay: number) => d < 55 ? (bay >= 55 ? 'front' : null) : 'side';
  for (const doors of ['open', 'hinged'] as const) for (const w of [200, 240]) for (const d of [50, 54, 55, 60]) {
    const design = hanging(w, d, doors), facing = before(d, bayWidth(design));
    const want = facing ? [`long:${facing}`, `short:${facing}`, `short:${facing}`, `long:${facing}`] : ['', '', '', ''];
    assert.deepEqual(refit(design), want, `${doors}, ${w} wide, ${d} deep`);
  }
});

test('refit · minHangingDepth faces rails front only where they are wide enough, and a resize then keeps them', () => {
  const faced = (w: number) => {
    const design = parameter('minHangingDepth').assign!(Object.assign(railsBehindDoors(createEditorState(platform)), { w }), 600, PLATFORM_STUDIO) as EditorDesign;
    return design.secs.slice(0, 2).map(bay => bay.map(it => `${it.k}:${it.front ? 'front' : 'side'}`).join(' '));
  };
  assert.deepEqual(faced(100), ['short:side', 'long:side'], '100 cm: bays of 47.3 cm are too narrow to face front');
  assert.deepEqual(faced(120), ['short:front', 'long:front'], '120 cm: bays of 57.3 cm');
  const narrow = parameter('minHangingDepth').assign!(railsBehindDoors(createEditorState(platform)), 600, PLATFORM_STUDIO) as EditorDesign;
  const rules = createWardrobeGeometry(PLATFORM_STUDIO, () => narrow as never);
  narrow.h -= 2;
  createSizingCommands({ studioCtx: PLATFORM_STUDIO, getDesign: () => narrow as never, effects: { report: () => {}, milestone: () => {}, changed: () => {} }, rules: rules as never }).refitAfterSize();
  assert.deepEqual(narrow.secs.slice(0, 2).map(bay => bay.map(it => `${it.k}:${it.front ? 'front' : 'side'}`).join(' ')), ['short:side', 'long:side'], 'kept after a resize');
});
