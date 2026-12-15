import * as THREE from 'three';

/** How many scans no board uses any more stay on the GPU, so switching back and forth between decors costs no upload. */
const KEEP_UNUSED = 6;
/** The most pixels those kept scans may hold together: about three sharp ones, some 40 MB on the GPU. */
const KEEP_PIXELS = 8e6;

/**
 * Manufacturer scans, one decoded image and one GPU texture per scan for the whole editor: every board of every piece
 * in the same decor shares it. Each call is one user of the scan; `dispose()` on what it returns lets go of it. A scan
 * nobody uses is kept for a while (KEEP_UNUSED), then its GPU texture is freed. Uploading the same 1024 px scan for each
 * board of a wardrobe made every change of decor slow. `anisotropy` keeps the grain sharp on boards seen at an angle.
 */
export function createDecorTextureLoader(document: Document, anisotropy = 1) {
  interface Scan { texture: THREE.Texture | null; users: number; failed: boolean; waiting: Set<{ ready: (t: THREE.Texture) => void; failed?: (() => void) | undefined }> }
  const scans = new Map<string, Scan>(), unused: string[] = [];
  function load(url: string): Scan {
    const scan: Scan = { texture: null, users: 0, failed: false, waiting: new Set() };
    scans.set(url, scan);
    const image = new document.defaultView!.Image();
    image.decoding = 'async';
    image.onload = () => {
      if (scans.get(url) !== scan) return;
      const texture = new THREE.Texture(image);
      texture.colorSpace = THREE.SRGBColorSpace;
      // Manufacturer sample crops are not seamless tiles. Mirror the boundary so
      // larger panels retain continuous grain instead of rectangular cut lines.
      texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
      scan.texture = texture;
      for (const w of scan.waiting) w.ready(texture);
      scan.waiting.clear();
    };
    image.onerror = () => { scan.failed = true; for (const w of scan.waiting) w.failed?.(); scan.waiting.clear(); };
    image.src = url;
    return scan;
  }
  const pixels = (url: string) => { const image = scans.get(url)?.texture?.image as { width?: number; height?: number } | undefined; return (image?.width || 0) * (image?.height || 0); };
  function forget(url: string) {
    const scan = scans.get(url);
    if (!scan || scan.users > 0) return;
    scan.texture?.dispose();
    scans.delete(url);
  }
  /** `ready` runs when the scan has arrived (at once when it already has); `failed` when it cannot be shown. */
  return (url: string, ready: (texture: THREE.Texture) => void, failed?: () => void): { dispose(): void } => {
    const scan = scans.get(url) ?? load(url);
    scan.users++;
    const kept = unused.indexOf(url);
    if (kept >= 0) unused.splice(kept, 1);
    const user = { ready, failed };
    let live = true;
    if (scan.texture) queueMicrotask(() => { if (live) ready(scan.texture!); });
    else if (scan.failed) queueMicrotask(() => { if (live) failed?.(); });
    else scan.waiting.add(user);
    return {
      dispose() {
        if (!live) return;
        live = false;
        scan.waiting.delete(user);
        if (--scan.users > 0 || scans.get(url) !== scan) return;
        unused.push(url);
        while (unused.length > KEEP_UNUSED || unused.reduce((sum, kept) => sum + pixels(kept), 0) > KEEP_PIXELS) forget(unused.shift()!);
      },
    };
  };
}
