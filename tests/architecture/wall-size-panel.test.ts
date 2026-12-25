import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Window } from 'happy-dom';
import { renderShapeInputs } from '../../src/room/presentation/surface-shape-inputs';
import type { ShapeField } from '../../src/room/presentation/surface-shape-fields';

/** A wall's sizes: how far it is off the floor stands folded under its own heading. */
const sizes = (floor: number): ShapeField[] => [{ key: 'height', label: 'Height', value: 60 },
  { key: 'floor', label: 'From the floor', value: floor, fold: { title: 'Raised wall', note: 'What it does', open: floor > 0 } },
  { key: 'thickness', label: 'Thickness', value: 12 }];

test('a raised wall opens its own row, a standing one keeps it closed, and a person\'s own choice stands', () => {
  const document = new Window().document as unknown as Document;
  const root = document.createElement('div'), fields = document.createElement('div');
  root.append(fields); document.body.append(root);
  const fold = () => fields.querySelector('details')!;
  renderShapeInputs(root, fields, 'a', sizes(0));
  assert.equal(fold().open, false, 'closed on a wall that stands on the floor');
  assert.equal(fields.lastElementChild, fold(), 'after the sizes every wall has');
  fold().open = true;
  renderShapeInputs(root, fields, 'a', sizes(0));
  assert.equal(fold().open, true, 'opened by hand, it stays open');
  renderShapeInputs(root, fields, 'b', sizes(0));
  assert.equal(fold().open, false, 'the next standing wall has it closed');
  renderShapeInputs(root, fields, 'b', sizes(200));
  assert.equal(fold().open, true, 'raised in the drawing, it opens');
  assert.equal(fields.querySelector<HTMLInputElement>('[data-shape-field="floor"]')!.value, '200');
  fold().open = false;
  renderShapeInputs(root, fields, 'b', sizes(210));
  assert.equal(fold().open, false, 'closed by hand, it stays closed');
});
