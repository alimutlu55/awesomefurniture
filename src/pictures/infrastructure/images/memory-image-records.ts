import type { FeatureCharge } from '../../../account/infrastructure/credits/image-charge';
import type { ImageJob, ImageRecords } from '../../application/images/image-ports';

/** The image records in memory (`jobs`), with the rules of supabase/migrations/*_design_images.sql, for tests and local
 * development. One rule only the database has: an image whose credits the ledger gave back in the meantime ends as failed. */
export function createMemoryImageRecords(credits: Pick<FeatureCharge, 'keep' | 'giveBack'>, jobs = new Map<string, ImageJob>()): ImageRecords {
  return {
    async add(job) { jobs.set(job.id, job); },
    async read(id) { return jobs.get(id) ?? null; },
    async paidBy(spendId) { return [...jobs.values()].find(job => job.spendId === spendId) ?? null; },
    async of(owner) {
      return [...jobs.values()].filter(job => job.owner.userId === owner.userId && job.owner.business === owner.business)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async end(id, ending) {
      const job = jobs.get(id);
      if (job?.status !== 'making') return job ?? null;
      const ready = ending.status === 'ready';
      jobs.set(id, ready ? { ...job, status: 'ready', mimeType: ending.mimeType, expiresAt: ending.expiresAt } : { ...job, status: 'failed', failure: ending.failure });
      try {
        await (ready ? credits.keep(job.spendId, ending.usage) : credits.giveBack(job.spendId, ending.failure));
      } catch (error) { jobs.set(id, job); throw error; }
      return jobs.get(id) ?? null;
    },
    async unfinished(orderedBefore) {
      return [...jobs.values()].filter(job => job.status === 'making' && job.createdAt < orderedBefore.toISOString());
    },
    async remove(id) { jobs.delete(id); },
    async removeExpired(now) {
      const expired = [...jobs.values()].filter(job => job.expiresAt < now.toISOString());
      expired.forEach(({ id }) => jobs.delete(id));
      return expired.length;
    },
  };
}
