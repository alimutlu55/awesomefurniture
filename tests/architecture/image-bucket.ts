import type { ImageBucket } from '../../src/pictures/infrastructure/images/r2-image-files';

/** A bucket as Cloudflare lists one: by name, in alphabetical order, `page` objects at a time. */
export function imageBucket(page = 1000) {
  const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  let lists = 0;
  const fake: ImageBucket = {
    async put(key, value, options) {
      objects.set(key, { bytes: typeof value === 'string' ? new TextEncoder().encode(value) : value, contentType: options.httpMetadata.contentType });
    },
    async get(key) {
      const found = objects.get(key);
      return found ? { body: new Blob([new Uint8Array(found.bytes)]).stream(), httpMetadata: { contentType: found.contentType } } : null;
    },
    async delete(keys) { for (const key of [keys].flat()) objects.delete(key); },
    async list({ limit }) {
      lists++;
      const keys = [...objects.keys()].sort(), size = Math.min(limit, page);
      return { objects: keys.slice(0, size).map(key => ({ key })), truncated: keys.length > size };
    },
  };
  return { fake, objects, lists: () => lists };
}
