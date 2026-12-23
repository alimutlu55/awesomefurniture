/** Work done beside the page's own thread, so the page stays responsive. */
export interface BackgroundThread<Origin, Job extends object, Answer> {
  /** The job's answer, null where the thread could not do it; null at once where there is no thread. Rejects a job that
   * cannot be sent (it holds something that does not copy). `origin`: what the thread sets itself up from. */
  ask(origin: Origin | undefined, job: Job): Promise<Answer | null> | null;
}

/** One thread, made at its first job. A part that wants its work done beside the page is handed one made by the app, as only
 * the app knows everything a thread is built from; it does the work in place where `ask` answers null (tests, very old
 * browsers, a thread that cannot run). `failed`: told when the thread cannot run any more. */
export function backgroundThread<Origin, Job extends object, Answer>(make: () => Worker, failed: () => void = () => {}): BackgroundThread<Origin, Job, Answer> {
  let worker: Worker | null | undefined, startedWith: Origin | undefined, nextId = 0;
  const pending = new Map<number, (answer: Answer | null) => void>();

  function start(origin: Origin | undefined): Worker | null {
    if (worker !== undefined && startedWith === origin) return worker;
    // A thread sets itself up from the origin it is started with: another one starts another thread.
    worker?.terminate();
    worker = null;
    startedWith = origin;
    if (!origin || typeof Worker !== 'function') return null;
    try {
      worker = make();
      worker.postMessage({ origin });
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
    ask(origin, job) {
      const thread = start(origin);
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
