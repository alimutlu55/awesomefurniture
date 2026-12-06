import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../domain/spec/design-spec';

export const WARDROBE_EXAMPLE_SIZE = { width: 240, height: 240, depth: 60 };
export type WardrobePlannerSize = typeof WARDROBE_EXAMPLE_SIZE;

const EXAMPLE_STORAGE = { short: 24, long: 6, pants: 12, folded: 30, shoes: 8, small: 30 };

/** Use the same starting wardrobe for the page, the live preview, and the Studio handoff. */
export function wardrobePlannerSpec(size: WardrobePlannerSize, withLayout = true): DesignSpec {
  return {
    specVersion: DESIGN_SPEC_VERSION,
    name: 'My fitted wardrobe',
    wardrobes: [{ ...size, ...(withLayout ? { for: EXAMPLE_STORAGE } : {}) }],
  };
}

export function wardrobePlannerHref(lang: string, spec: DesignSpec): string {
  return '/editor/?' + new URLSearchParams({ lang }) + '#spec=' + encodeURIComponent(JSON.stringify(spec));
}
