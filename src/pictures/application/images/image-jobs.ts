import { IMAGE_DAYS, type RenderStyle } from '../projects/design-image';
import type { ImageCredits, ImageEnding, ImageFile, ImageFileName, ImageFiles, ImageJob, ImageMaker, ImageOwner, ImageRecords, Making } from './image-ports';

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
/** The longest one image may take; usually it is about a minute. */
const MAKING_LIMIT = 5 * MINUTE;
/** After this a job is given up on. It leaves room for `MAKING_LIMIT` and every repeated part, and is shorter than the
 * 15 minutes after which the ledger gives any forgotten hold back, so credits never return while an image may still come. */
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
  readonly credits: ImageCredits;
  readonly make: ImageMaker;
  /** Starts `run` for a job in the background and answers at once. */
  readonly start: (id: string) => Promise<void>;
  readonly now?: () => Date;
}

/**
 * The AI images people order. An order is stored and answered at once; the image is made in the background, so leaving
 * the page cannot stop it. A finished image is kept `IMAGE_DAYS` days for its owner and its credits are spent; one that
 * cannot be made gives them back.
 */
export function createImageJobs({ records, files, credits, make, start, now = () => new Date() }: Ports) {
  const later = (ms: number) => new Date(now().getTime() + ms).toISOString();

  /** Takes an order whose credits are held. When it cannot be started nothing of it is left and the credits go back. */
  async function order(input: { owner: ImageOwner; spendId: string; style: RenderStyle; order: string }): Promise<ImageJob> {
    const job: ImageJob = { id: crypto.randomUUID(), owner: input.owner, spendId: input.spendId, style: input.style,
      status: 'making', failure: null, mimeType: null, createdAt: now().toISOString(), expiresAt: later(IMAGE_DAYS * DAY) };
    try {
      await files.put(orderFile(job), input.order, 'application/json');
      await records.add(job);
      await start(job.id);
    } catch (error) {
      await Promise.allSettled([records.remove(job.id), files.remove(orderFile(job)), credits.giveBack(job.spendId, 'NOT_STARTED')]);
      throw error;
    }
    return job;
  }

  /** Makes the image and stores it; answers what the last part needs to know. */
  async function makeAndStore(job: ImageJob): Promise<ImageEnding & { usage: Readonly<Record<string, number>> }> {
    const order = await files.open(orderFile(job));
    if (!order) throw new Error('The order is gone.');
    const making: Making = await make(await new Response(order.body).text(), { id: job.id, signal: AbortSignal.timeout(MAKING_LIMIT) });
    if (!making.made) return { status: 'failed', failure: making.reason, usage: {} };
    const expiresAt = later(IMAGE_DAYS * DAY), store = () => files.put(imageFile(job, expiresAt), making.bytes, making.mimeType);
    // The provider is paid by now: one failed try at storing does not lose the image.
    await store().catch(store);
    return { status: 'ready', mimeType: making.mimeType, expiresAt, usage: making.usage };
  }

  /** Notes how a job ended and settles its credits. What was noted first stands: a job already given up on is not charged
   * for an image that comes after all, and repeating this changes nothing. */
  async function end(job: ImageJob, ending: ImageEnding, usage: Readonly<Record<string, number>> = {}) {
    const ended = await records.end(job.id, ending);
    if (ending.status === 'ready' && ended?.status === 'ready') await credits.keep(job.spendId, usage);
    if (ending.status === 'failed' && ended?.status === 'failed') await credits.giveBack(job.spendId, ending.failure);
    if (ending.status === 'ready' && ended?.status !== 'ready') await files.remove(imageFile(job, ending.expiresAt));
    await files.remove(orderFile(job));
  }

  /** Makes one image, from its order to its settled credits. */
  async function run(id: string, step: Step = inOneGo): Promise<void> {
    const job = await step({ name: 'read', tries: 4 }, () => records.read(id));
    if (job?.status !== 'making') return;
    // Making an image costs money, so it is tried once; every other part may be repeated.
    const { usage, ...ending } = await step({ name: 'make', tries: 1, limit: MAKING_LIMIT + MINUTE }, () => makeAndStore(job)).catch((error: unknown) => {
      console.error(JSON.stringify({ event: 'design_image_interrupted', imageId: id, error: error instanceof Error ? error.name : 'unknown' }));
      return { status: 'failed', failure: 'GENERATION_FAILED', usage: {} } as const;
    });
    await step({ name: 'hand over', tries: 5 }, () => end(job, ending, usage));
  }

  /** The owner's job; null for anyone else, as if there were none. */
  async function find(owner: ImageOwner, id: string): Promise<ImageJob | null> {
    const job = await records.read(id);
    return job && job.owner.userId === owner.userId && job.owner.business === owner.business ? job : null;
  }

  return {
    order, run, find,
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
    /** The schedule: gives up on jobs that never ended; answers how many. */
    async endOverdue(): Promise<number> {
      const overdue = await records.unfinished(new Date(now().getTime() - GIVEN_UP_AFTER));
      for (const job of overdue) await end(job, { status: 'failed', failure: 'TIMEOUT' });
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
