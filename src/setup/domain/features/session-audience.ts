import type { FeatureAudience } from './feature-on';

/** B39 hook: returns 'clients' until business staff sign in. The page and the Worker ask the same (B06). */
export function sessionAudience(_session: unknown): FeatureAudience {
  return 'clients';
}

/** The audience the server checks features for: `sessionAudience`'s, which is `'clients'` until B39 signs staff in. */
export const API_AUDIENCE = sessionAudience(null);
