import '../helpers/install-platform';
import test from 'node:test';
import { shelvesWalk } from './planner-carcass-cases';

for (const mm of [16, 25, 30])
  test(`shelves of their own thickness (${mm} mm) on a 19 mm carcass: 60 and 300 cm pass the live check and verifyPiece`, () => shelvesWalk(mm));
