import { isOff } from '../../furniture/domain/construction/parameter-limits';
import { allows, limitEnds, limitText, type ParameterLimit } from './construction/parameter-limit';
import type { ParameterDesign } from '../../furniture/domain/construction/parameter-registry';
import type { StudioSettings } from '../../setup/domain/business-profile';
import type { ResolvedParameters } from '../../setup/domain/parameters-section';

import type { StudioContext } from './studio-context';
import { resolvingContext } from './resolving-context';
/** Why a value may not be set on a piece: the piece cannot be built with any value, or with this one (the hardware's
 * limits, today's messages), or the business does not allow it (its range or list, named with the studio). */
export type LimitRefusal = {
  readonly reason: 'nothing-buildable' | 'cannot-be-built' | 'not-offered';
  /** The hardware entry at the end the value lies beyond, when the hardware set it. */
  readonly limitedBy?: string;
  readonly message: string;
};

/**
 * What a business allows a setting to be on a piece (B69): every command that sets a business-limited parameter asks
 * `refusal` before it assigns, so a client's edit keeps to the business's range or list as the stamp of a new piece does.
 * Built from one catalog by `parameterLimits`, and carried on its `StudioContext` as `limits`.
 */
export interface ParameterLimits {
  limitFor(studioCtx: StudioContext, key: string, design: ParameterDesign): ParameterLimit;
  /** Why `value` may not be set on this piece, or undefined when it may. */
  refusal(studioCtx: StudioContext, key: string, design: ParameterDesign, value: number): LimitRefusal | undefined;
}

const TOLERANCE = 1e-9;

type LimitedBy = { readonly min?: string; readonly max?: string } | undefined;

/** The hardware holding a limit's ends, each named once: "A and B", or "A" when one entry holds both. */
const hardwareNames = (limitedBy: LimitedBy) => [...new Set([limitedBy?.min, limitedBy?.max].filter(Boolean))].join(' and ');

/** "No buildable value with A and B." */
const nothingBuildable = (limitedBy: LimitedBy): LimitRefusal => {
  const entries = hardwareNames(limitedBy);
  return { reason: 'nothing-buildable', message: 'No buildable value' + (entries ? ' with ' + entries : '') + '.' };
};

/** Allows nothing: for a caller whose commands set no setting (placing a piece fits its shape and nothing else), as
 * `NOTHING_OFFERED` offers no item. */
export const NOTHING_ALLOWED: ParameterLimits = Object.freeze({
  limitFor: (): ParameterLimit => ({ kind: 'list', values: [] }),
  refusal: (): LimitRefusal => nothingBuildable(undefined),
});

export function parameterLimits(catalog: { readonly parameters: ResolvedParameters; readonly studio?: StudioSettings | undefined }): ParameterLimits {
  // A refusal by the business starts with the catalog's studio ("FurniDraw: …", "Atelier du Bois: …"); a catalog with no
  // studio (the registries' own, in a test or a script) gives the message alone (B66).
  const named = (message: string) => catalog.studio ? `${catalog.studio.name}: ${message}` : message;
  const limitFor = (studioCtx: StudioContext, key: string, design: ParameterDesign) => catalog.parameters.get(key).limitFor(design, studioCtx);
  return Object.freeze({
    limitFor,
    refusal(studioCtx: StudioContext, key: string, design: ParameterDesign, value: number): LimitRefusal | undefined {
      const resolved = catalog.parameters.get(key), { parameter, limit: chosen } = resolved, { unit, label } = parameter;
      // The value that leaves the part out (no plinth) is buildable on every piece: only the business's own limit decides.
      if (isOff(parameter, value) && parameter.appliesTo(design, resolvingContext(studioCtx))) {
        return allows(chosen, value) ? undefined : { reason: 'not-offered', message: named(`${label} is ${limitText(chosen, unit)} here.`) };
      }
      // First the piece: a value it cannot be built with keeps today's message, whatever the business allows.
      const piece = resolved.pieceRange(design, studioCtx);
      if (piece.min > piece.max) return nothingBuildable(piece.limitedBy);
      const limit = limitFor(studioCtx, key, design), ends = limitEnds(limit);
      if (ends.min > ends.max) {
        // The piece takes other values: it is the business's own limit that leaves none of them.
        const names = hardwareNames(limit.limitedBy);
        return { reason: 'not-offered', message: named(`${label} is ${limitText(chosen, unit)} here, and this piece cannot be built with any of it`
          + (names ? ` (${names})` : '') + '.') };
      }
      if (!(value >= piece.min - TOLERANCE && value <= piece.max + TOLERANCE)) {
        const limitedBy = value < piece.min ? piece.limitedBy?.min : piece.limitedBy?.max;
        return {
          reason: 'cannot-be-built', ...(limitedBy ? { limitedBy } : {}),
          message: `Choose ${limitText(limit, unit)} here: anything else cannot be built` + (limitedBy ? ` with ${limitedBy}.` : '.'),
        };
      }
      // Then the business: a value the piece could take but its range or list leaves out.
      if (allows(limit, value)) return undefined;
      return { reason: 'not-offered', message: named(`${label} is ${limitText(limit, unit)} here.`) };
    },
  });
}
