import { IMAGE_DAYS, type RenderStyle } from '../projects/design-image';
import type { ImageEnding, ImageFile, ImageFileName, ImageFiles, ImageJob, ImageMaker, ImageOwner, ImageRecords, Making } from './image-ports';

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
/** The longest one image may take; usually it is about a minute. */
const MAKING_LIMIT = 5 * MINUTE;
/** After this a job is given up on. It leaves room for `MAKING_LIMIT` and is shorter than the 15 minutes after which the
 * ledger gives any forgotten hold back. An image that comes later still is thrown away: its credits went back. */
const GIVEN_UP_AFTER = 12 * MINUTE;
/** The design an image is made from is removed once it is made; this is the longest it is kept when that fails. */
const ORDER_KEPT = DAY;

/** One part of a job, and how often it may be tried. */
export interface Part { readonly name: string; readonly tries: number; readonly limit?: number }
/** Runs the parts of a job. The server remembers what a finished part answered, so a job it has to take up again goes on
 * after it (src/app/design-image-workflow.ts): a part answers plain data only. */
export type Step = <T>(part: Part, work: () => Promise<T>) => Promise<T>;
/** A job done in one go, where nothing takes it up again: tests and local development. */
export const inOneGo: Step = (_part, work) => work();

const orderFile = (job: ImageJob): ImageFileName => ({ kind: 'order', id: job.id, until: new Date(Date.parse(job.createdAt) + ORDER_KEPT).toISOString() });
const imageFile = ({ id }: ImageJob, until: string): ImageFileName => ({ kind: 'image', id, until });

interface Ports {
  readonly records: ImageRecords;
  readonly files: ImageFiles;
  readonly make: ImageMaker;
  /** Starts `run` for a job in the background and answers at once. */
  readonly start: (id: string) => Promise<void>;
  readonly now?: () => Date;
}

/**
 * The AI images people order. An order is stored and answered at once; the image is made in the background, so leaving
 * the page cannot stop it. A finished image is kept `IMAGE_DAYS` days for its owner and its credits are spent; one that
 * cannot be made gives them back (`ImageRecords.end` does both).
 */
export function createImageJobs({ records, files, make, start, now = () => new Date() }: Ports) {
  const later = (ms: number) => new Date(now().getTime() + ms).toISOString();

  /** Takes an order whose credits are held. When it cannot be started nothing of it is left: whoever held them gives them back. */
  async function order(input: { owner: ImageOwner; spendId: string; style: RenderStyle; designId?: string | null; order: string }): Promise<ImageJob> {
    const job: ImageJob = { id: crypto.randomUUID(), owner: input.owner, spendId: input.spendId, style: input.style, designId: input.designId ?? null,
      status: 'making', failure: null, mimeType: null, createdAt: now().toISOString(), expiresAt: later(IMAGE_DAYS * DAY) };
    try {
      await files.put(orderFile(job), input.order, 'application/json');
      await records.add(job);
      await start(job.id);
    } catch (error) {
      await Promise.allSettled([records.remove(job.id), files.remove(orderFile(job))]);
      throw error;
    }
    return job;
  }

  /** Makes the image and stores it; answers what the last part needs to know. */
  async function makeAndStore(job: ImageJob): Promise<ImageEnding> {
    const order = await files.open(orderFile(job));
    if (!order) throw new Error('The order is gone.');
    const making: Making = await make(await new Response(order.body).text(), { id: job.id, signal: AbortSignal.timeout(MAKING_LIMIT) });
    if (!making.made) return { status: 'failed', failure: making.reason };
    const expiresAt = later(IMAGE_DAYS * DAY), store = () => files.put(imageFile(job, expiresAt), making.bytes, making.mimeType);
    // The provider is paid by now: one failed try at storing does not lose the image.
    await store().catch(store);
    return { status: 'ready', mimeType: making.mimeType, expiresAt, usage: making.usage };
  }

  /** Ends a job and settles its credits, then clears up: the order, and an image nobody has when the job had already ended
   * otherwise. Repeating this changes nothing. */
  async function end(job: ImageJob, ending: ImageEnding) {
    const ended = await records.end(job.id, ending);
    if (ending.status === 'ready' && ended?.status !== 'ready') await files.remove(imageFile(job, ending.expiresAt));
    await files.remove(orderFile(job));
  }

  /** Makes one image, from its order to its settled credits. */
  async function run(id: string, step: Step = inOneGo): Promise<void> {
    const job = await step({ name: 'read', tries: 4 }, () => records.read(id));
    if (job?.status !== 'making') return;
    // Making an image costs money, so a try that fails is not repeated; every other part is. Only a server that stops in the
    // middle of it may make it again: the person then gets the image all the same, and pays once.
    const ending = await step({ name: 'make', tries: 1, limit: MAKING_LIMIT + MINUTE }, () => makeAndStore(job)).catch((error: unknown): ImageEnding => {
      console.error(JSON.stringify({ event: 'design_image_interrupted', imageId: id, error: error instanceof Error ? error.name : 'unknown' }));
      return { status: 'failed', failure: 'GENERATION_FAILED' };
    });
    await step({ name: 'hand over', tries: 5 }, () => end(job, ending));
  }

  /** The owner's job; null for anyone else, as if there were none. */
  async function find(owner: ImageOwner, id: string): Promise<ImageJob | null> {
    const job = await records.read(id);
    return job && job.owner.userId === owner.userId && job.owner.business === owner.business ? job : null;
  }

  return {
    order, run,
    /** The job an order started that is sent again; null while it is not written down, or when it could not be started. */
    ordered: (spendId: string): Promise<ImageJob | null> => records.paidBy(spendId),
    list: (owner: ImageOwner): Promise<ImageJob[]> => records.of(owner),
    async open(owner: ImageOwner, id: string): Promise<ImageFile | null> {
      const job = await find(owner, id);
      return job?.status === 'ready' ? files.open(imageFile(job, job.expiresAt)) : null;
    },
    /** Deletes an image before its time. One still being made stays: it is already being paid for. */
    async remove(owner: ImageOwner, id: string): Promise<boolean> {
      const job = await find(owner, id);
      if (!job || job.status === 'making') return false;
      await files.remove(imageFile(job, job.expiresAt));
      await records.remove(id);
      return true;
    },
    /** The schedule: gives up on jobs that never ended, each on its own; answers how many. */
    async endOverdue(): Promise<number> {
      const overdue = await records.unfinished(new Date(now().getTime() - GIVEN_UP_AFTER));
      const ended = await Promise.allSettled(overdue.map(job => end(job, { status: 'failed', failure: 'TIMEOUT' })));
      for (const one of ended) if (one.status === 'rejected') throw one.reason;
      return overdue.length;
    },
    /** The schedule: removes the files and the records whose time has come, each by its own date; answers how many images. */
    async removeExpired(): Promise<number> {
      await files.removeExpired(now());
      return records.removeExpired(now());
    },
  };
}
export type ImageJobs = ReturnType<typeof createImageJobs>;
