import test from 'node:test';
import assert from 'node:assert/strict';
import { createRedraws } from '../../src/editing/application/redraws';

test('whoever draws hears what is to be drawn again, until it stops listening', () => {
  const redraws = createRedraws(), drawn: string[] = [];
  const stop = redraws.listen(only => { drawn.push(only ?? 'everything'); });
  redraws.tell(); redraws.tell('room');
  stop(); redraws.tell();
  assert.deepEqual(drawn, ['everything', 'room']);
});
