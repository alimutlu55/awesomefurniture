import type { ImageJob, ImageRecords } from '../../application/images/image-ports';

/** The image records in memory, with the rules of supabase/migrations/*_design_images.sql, for tests and local
 * development. JavaScript runs one call at a time, so each method is as undivided as the statement it mirrors. */
export function createMemoryImageRecords(): ImageRecords {
  const jobs = new Map<string, ImageJob>();
  return {
    async add(job) { jobs.set(job.id, job); },
    async read(id) { return jobs.get(id) ?? null; },
    async of(owner) {
      return [...jobs.values()].filter(job => job.owner.userId === owner.userId && job.owner.business === owner.business)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async end(id, ending) {
      const job = jobs.get(id);
      if (job?.status === 'making') jobs.set(id, { ...job, ...ending });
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
