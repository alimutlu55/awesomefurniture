import type { CatalogOrigin } from '../../catalogue/domain/studio-context';

/**
 * Work done beside the page's own thread, so the page stays responsive. The app offers its threads by name
 * (`offerThread`), as only the app knows everything a thread is built from; a part that wants one takes it by that name
 * (`backgroundThread`) and does the work in place where there is none (tests, very old browsers, a thread that cannot run).
 */
const makers = new Map<string, () => Worker>();

export function offerThread(name: string, make: () => Worker): void {
  makers.set(name, make);
}

export interface BackgroundThread<Job extends object, Answer> {
  /** The job's answer, null where the thread could not do it; null at once where there is no thread. Rejects a job that
   * cannot be sent (it holds something that does not copy). `catalog`: the source of the page's catalog
   * (`StudioContext.source`), which the thread resolves its own from. */
  ask(catalog: CatalogOrigin | undefined, job: Job): Promise<Answer | null> | null;
}

/** One thread for the page, started at its first job. `failed`: told when the thread cannot run any more. */
export function backgroundThread<Job extends object, Answer>(name: string, failed: () => void = () => {}): BackgroundThread<Job, Answer> {
  let worker: Worker | null | undefined, startedWith: CatalogOrigin | undefined, nextId = 0;
  const pending = new Map<number, (answer: Answer | null) => void>();

  function start(catalog: CatalogOrigin | undefined): Worker | null {
    if (worker !== undefined && startedWith === catalog) return worker;
    // A thread resolves its own catalog from the source it is started with: another source starts another thread.
    worker?.terminate();
    worker = null;
    startedWith = catalog;
    const make = makers.get(name);
    if (!catalog || !make || typeof Worker !== 'function') return null;
    try {
      worker = make();
      worker.postMessage({ catalog });
    } catch {
      worker?.terminate();
      return worker = null;
    }
    worker.onmessage = (e: MessageEvent<{ id: number; result: Answer | null }>) => {
      pending.get(e.data.id)?.(e.data.result);
      pending.delete(e.data.id);
    };
    // A thread that cannot run: every waiting job, and every later one, is done in place.
    worker.onerror = () => {
      worker = null;
      pending.forEach(resolve => resolve(null));
      pending.clear();
      failed();
    };
    return worker;
  }

  return {
    ask(catalog, job) {
      const thread = start(catalog);
      if (!thread) return null;
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        pending.set(id, resolve);
        try {
          thread.postMessage({ id, ...job });
        } catch (error) {
          pending.delete(id);
          reject(error);
        }
      });
    },
  };
}
