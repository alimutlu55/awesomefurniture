import '../helpers/install-platform';
import test from 'node:test';
import { shelvesWalk } from './planner-carcass-cases';

test('shelves of their own thickness (16 mm) on a 19 mm carcass: 60 to 300 cm pass the live check and verifyPiece', () => shelvesWalk(16));
