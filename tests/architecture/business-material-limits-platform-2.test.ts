import test from 'node:test';
import { walkMaterialLimits } from './material-limit-walk';

test('material limits · platform: every material choice on every new design is unchanged by the check (part 2 of 3)', () => walkMaterialLimits(1, 3));
