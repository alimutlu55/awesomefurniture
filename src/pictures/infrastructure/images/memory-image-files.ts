import type { ImageFileName, ImageFiles } from '../../application/images/image-ports';

/** The image files in memory, for tests and local development: nothing survives a restart. */
export function createMemoryImageFiles(): ImageFiles & { size(): number } {
  const files = new Map<string, { until: string; bytes: Uint8Array<ArrayBuffer>; mimeType: string }>();
  const key = ({ kind, id }: ImageFileName) => `${kind}/${id}`;
  return {
    size: () => files.size,
    async put(name, body, mimeType) {
      files.set(key(name), { until: name.until, bytes: typeof body === 'string' ? new TextEncoder().encode(body) : new Uint8Array(body), mimeType });
    },
    async open(name) {
      const file = files.get(key(name));
      return file ? { body: new Blob([file.bytes]).stream(), mimeType: file.mimeType } : null;
    },
    async remove(name) { files.delete(key(name)); },
    async removeExpired(now) {
      const expired = [...files].filter(([, { until }]) => until < now.toISOString());
      expired.forEach(([name]) => files.delete(name));
      return expired.length;
    },
  };
}
