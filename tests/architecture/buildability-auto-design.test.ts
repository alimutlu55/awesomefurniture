import '../helpers/install-platform';
import test from 'node:test';
import { autoDesignSweep } from './buildability-cases';

for (const template of ['regular', 'sloped', 'stepped'] as const)
  test(`buildable as set out: Auto design at 60 and 300 cm, ${template}, with and without doors`, () => autoDesignSweep(template));
