import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../domain/spec/design-spec';
import type { Sketch } from '../../domain/sketch/sketch';

/** The size the wardrobe designer page starts at, in centimetres. */
export const WARDROBE_START = { w: 240, h: 240, d: 60 } as const;

/** The piece drawn on the page, as the design the editor opens with: the same boards, spaces and doors. */
export function wardrobeSketchSpec(sketch: Sketch): DesignSpec {
  return { specVersion: DESIGN_SPEC_VERSION, name: 'My fitted wardrobe', wardrobes: [{ width: sketch.w, height: sketch.h, depth: sketch.d, layout: sketch.root }] };
}

export function wardrobePlannerHref(lang: string, spec: DesignSpec): string {
  return '/editor/?' + new URLSearchParams({ lang }) + '#spec=' + encodeURIComponent(JSON.stringify(spec));
}
