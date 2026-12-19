import test from 'node:test';
import { walkMaterialLimits } from './material-limit-walk';

test('material limits · platform: every material choice on a new design of each kind is unchanged by the check', () => walkMaterialLimits(0, 1));
