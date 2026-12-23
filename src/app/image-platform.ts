import { createEditorLifetime } from '../kit/presentation/viewport/editor-lifetime.js';
import type { TrackEvent } from '../usage/application/analytics-port';
import { createDesignImageRequests } from '../pictures/presentation/design-image-client';
import { createYourImages } from '../pictures/presentation/your-images';
import { createYourImagesView } from '../pictures/presentation/your-images-view';
import { accountToken, type SessionPlatform } from './session-bootstrap';

/**
 * The person's AI images for as long as the page is open, and the page that shows them beside the designs. An editor lasts
 * as long as its design is open, an image is made and waited for beyond it.
 */
export function createImagePlatform({ client }: Pick<SessionPlatform, 'client'>, page: Document, track: TrackEvent) {
  const lifetime = createEditorLifetime(), leaving = new AbortController();
  const requests = createDesignImageRequests(async (more = {}) => {
    const token = await accountToken(client);
    return { ...more, ...(token ? { Authorization: 'Bearer ' + token } : {}) };
  }, leaving.signal);
  const images = createYourImages({ requests, lifetime, track });
  return { images, view: createYourImagesView({ page, lifetime, images, track }), dispose() { leaving.abort(); lifetime.dispose(); } };
}
