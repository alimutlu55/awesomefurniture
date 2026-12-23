import { catalogFromSource, type CatalogSource } from '../setup/domain/catalog-source';
import type { Catalog } from '../setup/domain/resolve-catalog';

type Message<Job> = { origin: CatalogSource } | { id: number } & Job;

/** The inside of a background thread (background-thread.ts): its first message is the origin it resolves its catalog from,
 * each later one a job. A job is answered null before there is a catalog, and where it fails. */
export function answerJobs<Job extends object>(answer: (catalog: Catalog, job: Job) => unknown): void {
  const scope = globalThis as unknown as { onmessage: ((e: MessageEvent<Message<Job>>) => void) | null; postMessage(message: unknown): void };
  let catalog: Catalog | undefined;
  scope.onmessage = ({ data }) => {
    if ('origin' in data) {
      catalog = catalogFromSource(data.origin);
      return;
    }
    try {
      scope.postMessage({ id: data.id, result: catalog ? answer(catalog, data) : null });
    } catch { scope.postMessage({ id: data.id, result: null }); /* No answer: the page does the job in place, or says that it failed. */ }
  };
}
