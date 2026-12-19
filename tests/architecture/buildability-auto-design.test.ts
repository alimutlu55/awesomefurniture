import '../helpers/install-platform';
import test from 'node:test';
import { autoDesignSweep } from './buildability-cases';

test('buildable as set out: Auto design from 60 to 300 cm, regular, with and without doors', () => autoDesignSweep('regular'));
