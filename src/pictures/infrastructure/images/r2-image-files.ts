import type { ImageFileName, ImageFiles } from '../../application/images/image-ports';

/** What is used of a Cloudflare R2 bucket (`DESIGN_IMAGES` in wrangler.jsonc). It lists its objects by name, in
 * alphabetical order. */
export interface ImageBucket {
  put(key: string, value: string | Uint8Array, options: { httpMetadata: { contentType: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream<Uint8Array>; httpMetadata?: { contentType?: string } } | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options: { limit: number }): Promise<{ objects: { key: string }[]; truncated: boolean }>;
}

/** The most objects one listing answers and one delete takes. */
const PAGE = 1000;
/** The moment a file must be gone comes first in its key, so the files to remove are always the first ones listed. */
const key = ({ kind, id, until }: ImageFileName) => `${until}/${kind}/${id}`;

/** The image files in a Cloudflare R2 bucket. */
export function createR2ImageFiles(bucket: ImageBucket): ImageFiles {
  return {
    async put(name, body, mimeType) { await bucket.put(key(name), body, { httpMetadata: { contentType: mimeType } }); },
    async open(name) {
      const object = await bucket.get(key(name));
      return object && { body: object.body, mimeType: object.httpMetadata?.contentType ?? 'application/octet-stream' };
    },
    async remove(name) { await bucket.delete(key(name)); },
    async removeExpired(now) {
      let removed = 0;
      for (let more = true; more;) {
        const { objects, truncated } = await bucket.list({ limit: PAGE });
        const expired = objects.map(object => object.key).filter(name => name < now.toISOString());
        if (expired.length) await bucket.delete(expired);
        removed += expired.length;
        more = truncated && expired.length === objects.length;
      }
      return removed;
    },
  };
}
