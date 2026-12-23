import type { FeatureAudience } from '../setup/domain/features/feature-on';

/** B39 hook: returns 'clients' until business staff sign in. Kept apart from `audience.ts`, which reads the active
 * catalog, so the Worker can ask it too (B06). */
export function sessionAudience(_session: unknown): FeatureAudience {
  return 'clients';
}
