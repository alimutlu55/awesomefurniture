import assert from 'node:assert/strict';
import test from 'node:test';
import type { Vector3 } from 'three';
import { createDoorDimensions } from '../../src/view-3d/presentation/door-dimensions';
import { doorFace } from '../../src/furniture/domain/drawings/fronts';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { pieceOf } from '../helpers/worked';
import type { EditorCabinet } from '../../src/editing/application/projects/editor-scene';

type Drawn = { text: string; length: number };
const chosenDoor = (doors: 'hinged' | 'sliding', key: string, shut = true) => {
  const design = { ...createInitialDesign(), doors: 'hinged', ...(doors === 'sliding' ? { fronts: { sliding: {} } } : {}) } as unknown as EditorDesign, drawn: Drawn[] = [], labs: { visible?: boolean }[] = [];
  const dimLine = (a: Vector3, b: Vector3, text: string) => {
    drawn.push({ text, length: a.distanceTo(b) }); labs.push({});
    return { classList: { add() {} }, dataset: {}, setAttribute() {} } as unknown as HTMLElement;
  };
  const selectionState = { focusOn: true, deep: true, leaf: { wardrobe: 1, bay: 0, key } } as never;
  const marked = createDoorDimensions({ studioCtx: PLATFORM_STUDIO, dimLine, selectionState,
    renderState: { labs, frontMotion: { label: () => shut ? 'Open' : 'Close' } as never } })({ id: 1, ...pieceOf(design) } as EditorCabinet);
  return { design, drawn, labs, marked };
};

for (const doors of ['hinged', 'sliding'] as const) test(`a chosen ${doors} door is marked with its own width and height`, () => {
  const keys = doors === 'sliding' ? ['sliding:0'] : ['0.0', '0.0.0'];
  const { design, drawn, marked } = keys.map(key => chosenDoor(doors, key)).find(r => r.marked)!;
  const face = keys.map(key => doorFace(PLATFORM_STUDIO, design, key)).find(Boolean)!;
  assert.equal(marked, true);
  assert.deepEqual(drawn.map(d => d.text[0]), ['W', 'H']);
  assert.ok(Math.abs(drawn[0]!.length - (face.x1 - face.x0)) < 1e-9);
  assert.ok(Math.abs(drawn[1]!.length - (face.y1 - face.y0)) < 1e-9);
});

test('the marks go while the door stands open, and no door chosen draws none', () => {
  assert.deepEqual(chosenDoor('sliding', 'sliding:0').labs.map(l => l.visible), [true, true]);
  assert.deepEqual(chosenDoor('sliding', 'sliding:0', false).labs.map(l => l.visible), [false, false]);
  assert.equal(chosenDoor('sliding', 'sliding:99').marked, false);
});
