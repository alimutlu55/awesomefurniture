import type { TrackEvent } from '../../usage/application/analytics-port';
import { DesignImageUserError } from './design-image-errors';
import type { ImageStyle } from './generate-image-dialog';

export interface DesignImageAnalytics {
  track: TrackEvent;
  /** The furniture in the design now, by count only. */
  summary(): { product: 'wardrobe' | 'kitchen'; pieces: number };
}

/** The AI image funnel: opened, started, completed or failed (and how long it took), saved. */
export function imageFunnel(analytics: DesignImageAnalytics | null | undefined) {
  let runs = 0;
  const track: TrackEvent = analytics?.track ?? (() => {});
  return {
    opened(hasResult: boolean) {
      const s = analytics?.summary();
      if (s) track('ai_image_dialog_opened', { category: s.product, piece_count: s.pieces, has_previous_result: hasResult });
    },
    /** An image was asked for; what is answered notes how it ended. */
    started(style: ImageStyle, category: 'wardrobe' | 'kitchen') {
      const at = Date.now();
      track('ai_image_generation_started', { style, category, is_retry: runs++ > 0 });
      return {
        completed() { track('ai_image_generation_completed', { style, category, latency_ms: Date.now() - at }); },
        failed(error: unknown) {
          track('ai_image_generation_failed', { style, outcome: error instanceof DesignImageUserError && error.code ? error.code.toLowerCase() : 'unknown', elapsed_ms: Date.now() - at });
        },
      };
    },
    downloaded(style: ImageStyle) {
      const s = analytics?.summary();
      if (s) track('ai_image_downloaded', { style, category: s.product });
    },
  };
}
