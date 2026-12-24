/** How many images each page still waits for. */
const waiting = new WeakMap<Document, number>();

/** Whether an image the view shows is still on its way: until it is there, the view is drawn (frame-renderer.js). */
export const imagesArriving = (document: Document) => !!waiting.get(document);

/** Asks for an image a surface of the view shows. Every one comes through here, so that the view is drawn as it arrives:
 * `arrived` puts it on its surface at once, or gets null where it cannot be had. */
export function loadImage(document: Document, url: string, arrived: (image: HTMLImageElement | null) => void) {
  const image = new document.defaultView!.Image(), count = (by: number) => { waiting.set(document, (waiting.get(document) ?? 0) + by); };
  const done = (loaded: HTMLImageElement | null) => { count(-1); arrived(loaded); };
  image.decoding = 'async';
  image.onload = () => done(image);
  image.onerror = () => done(null);
  count(1);
  image.src = url;
}
