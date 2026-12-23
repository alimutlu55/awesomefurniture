import type { TrackEvent } from '../../usage/application/analytics-port';
import type { RenderPromptConfig, RenderStyle } from '../application/projects/design-image';
import { DesignImageUserError } from './design-image-errors';

/** Counts the images that are ordered in one visit: each one started, then completed or failed, and how long it took. */
export function countImages(track: TrackEvent) {
  let started = 0;
  return (style: RenderStyle, category: RenderPromptConfig['category']) => {
    const at = Date.now();
    track('ai_image_generation_started', { style, category, is_retry: started++ > 0 });
    return {
      completed() { track('ai_image_generation_completed', { style, category, latency_ms: Date.now() - at }); },
      failed(error: unknown) {
        track('ai_image_generation_failed', { style, outcome: error instanceof DesignImageUserError && error.code ? error.code.toLowerCase() : 'unknown', elapsed_ms: Date.now() - at });
      },
    };
  };
}
