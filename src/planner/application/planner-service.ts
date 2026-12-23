import type { PlannerConfig } from '../../furniture/domain/planner/planner-types';
import type { PlannerProposal } from '../domain/planner-proposal';
import { generateDesignedLayouts } from '../domain/wardrobe-composer';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import type { StudioContext } from '../../catalogue/domain/studio-context';
/** Per-editor bounded proposal cache; replay configuration on hits. */
export function createPlannerService(studioCtx: StudioContext) {
    const GEN_CACHE = new Map<string,PlannerProposal[]>();
    const genKey = (cfg:PlannerConfig) => JSON.stringify(cfg, (k, v) => k === 'engaged' || k === 'reachStd' ? undefined : v); // fields the planner never reads
    function generateCached(cfg:PlannerConfig) {
        const key = genKey(cfg), hit = GEN_CACHE.get(key);
        if (hit) {
            GEN_CACHE.delete(key);
            GEN_CACHE.set(key, hit);
            WardrobePlanner.configure(cfg);
            return hit;
        }
        const out = generateDesignedLayouts(studioCtx, cfg);
        GEN_CACHE.set(key, out);
        if (GEN_CACHE.size > 8) {
            GEN_CACHE.delete(GEN_CACHE.keys().next().value!);
        }
        return out;
    }
    /** Keeps layouts planned elsewhere (in a background worker) for this configuration. */
    function store(cfg:PlannerConfig, proposals:PlannerProposal[]) {
        GEN_CACHE.set(genKey(cfg), proposals);
        if (GEN_CACHE.size > 8) {
            GEN_CACHE.delete(GEN_CACHE.keys().next().value!);
        }
    }
    return { generate: generateCached, store, has: (cfg:PlannerConfig) => GEN_CACHE.has(genKey(cfg)) };
}
