import type { DesignSpec, SpecProblem } from '../../domain/spec/design-spec';
import { SPEC_STEPS } from './spec-steps';

/**
 * Auto design is a person's tool, never an assistant's (the owner, 2026-12-22): an assistant that designs sets a wardrobe
 * out itself, sees what it has room for, and does not wait for a search. A spec an assistant writes is checked here; one a
 * person already has (a design link, a ready-made room) still opens with what Auto design planned in it.
 */
const INSTEAD = 'Set it out yourself, in one call: "bays", then each bay from the floor up with "place-fitting" ("kind", "from", "height"). The answer says what it has room for ("roomFor"). guide {"topic": "design"} has a whole one.';
const PLANS = new Set(SPEC_STEPS.filter(step => step.plans).map(step => step.key));

export function planningProblems(spec: DesignSpec): SpecProblem[] {
  const steps = (list: string) => (spec[list as keyof DesignSpec] as readonly { readonly steps?: readonly { readonly do: string }[] }[] | undefined ?? [])
    .flatMap((piece, i) => (piece.steps ?? []).flatMap((step, j) => PLANS.has(step.do) ? [{ path: `${list}[${i}].steps[${j}].do`, message: INSTEAD }] : []));
  return [
    ...(spec.wardrobes ?? []).flatMap((w, i) => w.for ? [{ path: `wardrobes[${i}].for`, message: INSTEAD }] : w.autoDesign ? [{ path: `wardrobes[${i}].autoDesign`, message: INSTEAD }] : []),
    ...['wardrobes', 'storage', 'kitchen', 'edit'].flatMap(steps),
  ];
}
