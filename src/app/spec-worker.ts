import { buildFromSpec } from '../spec/application/build-from-spec';
import { specOffer } from '../spec/application/spec-offer';
import type { SpecJob } from '../spec/presentation/spec-worker-client';
import { answerJobs } from './answer-jobs';

/** Builds a design from its spec off the page's thread: Auto design plans each wardrobe here, so the welcome's
 * build, and a ready-made set added to the design shown (`onto`), never freeze the page. The same builder an agent's
 * spec uses. */
answerJobs<SpecJob>((catalog, { spec, onto, source }) =>
  buildFromSpec(spec, source ?? 'welcome', { offer: specOffer(catalog), ...(onto ? { onto } : {}) }));
