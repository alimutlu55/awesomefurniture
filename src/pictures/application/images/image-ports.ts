import type { GeneratedImageType, ImageState, RenderStyle } from '../projects/design-image';

/** Whose image it is: the person, on the pages of one business. Nobody else, and no other business's pages, sees it. */
export interface ImageOwner { readonly userId: string; readonly business: string }

/** One image someone asked for, from the moment it is ordered until its record is removed. */
export interface ImageJob {
  readonly id: string;
  readonly owner: ImageOwner;
  /** The credits held for it, by their id in the ledger. */
  readonly spendId: string;
  readonly style: RenderStyle;
  readonly status: ImageState;
  /** Why there is no image, when it failed: a code, never a provider's words. */
  readonly failure: string | null;
  /** What kind of picture it is, once it is ready. */
  readonly mimeType: GeneratedImageType | null;
  readonly createdAt: string;
  /** When the record, and the image with it, is removed. */
  readonly expiresAt: string;
}
/** `usage`: what the provider counted, kept with the credits so the real cost of an image can be checked. */
export type ImageEnding = { readonly status: 'ready'; readonly mimeType: GeneratedImageType; readonly expiresAt: string; readonly usage: Readonly<Record<string, number>> }
  | { readonly status: 'failed'; readonly failure: string };

/** Who ordered which image, and what became of it (supabase/migrations/*_design_images.sql). */
export interface ImageRecords {
  add(job: ImageJob): Promise<void>;
  read(id: string): Promise<ImageJob | null>;
  /** The owner's images, newest first. */
  of(owner: ImageOwner): Promise<ImageJob[]>;
  /** Ends a job that is still being made and settles the credits held for it, both or neither: kept for an image that is
   * ready, given back for one that failed. The first ending stands, so repeating this changes nothing. Answers the job as
   * it now is; null when there is no such job any more. */
  end(id: string, ending: ImageEnding): Promise<ImageJob | null>;
  /** The jobs still being made that were ordered before then, the oldest first. */
  unfinished(orderedBefore: Date): Promise<ImageJob[]>;
  remove(id: string): Promise<void>;
  /** Removes the records whose time has come; answers how many. */
  removeExpired(now: Date): Promise<number>;
}

/** A stored file: the `order` the image is made from, or the `image`. Its name says until when it is kept. */
export interface ImageFileName { readonly kind: 'order' | 'image'; readonly id: string; readonly until: string }
export interface ImageFile { readonly body: ReadableStream<Uint8Array>; readonly mimeType: string }
export interface ImageFiles {
  put(name: ImageFileName, body: string | Uint8Array, mimeType: string): Promise<void>;
  open(name: ImageFileName): Promise<ImageFile | null>;
  remove(name: ImageFileName): Promise<void>;
  /** Removes every file kept long enough by its own name, whatever the records say; answers how many. */
  removeExpired(now: Date): Promise<number>;
}

export type Making = { readonly made: true; readonly mimeType: GeneratedImageType; readonly bytes: Uint8Array; readonly usage: Readonly<Record<string, number>> }
  | { readonly made: false; readonly reason: string };
/** Makes the image an order describes. A provider that refuses or fails is an answer (`made: false`), not an error. */
export type ImageMaker = (order: string, about: { readonly id: string; readonly signal: AbortSignal }) => Promise<Making>;

/** The credits held for an image (src/account/infrastructure/credits/image-charge.ts). Settling twice changes nothing. The
 * database settles them itself when it ends a job; this is for records without one, and for an order that never started. */
export interface ImageCredits {
  keep(spendId: string, usage: Readonly<Record<string, number>>): Promise<void>;
  giveBack(spendId: string, reason: string): Promise<void>;
}
