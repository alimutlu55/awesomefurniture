import { methodLimitBreach } from '../../construction/parameter-limits';
import { PARAMETERS, param } from '../../construction/parameters';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { KnownItems } from '../../catalog/known-items';
/**
 * B32: a piece's saved settings stay within what its methods and hardware can build (`methodLimitBreach`: each method's
 * own limit, then its hardware's height, B85). A joinery wardrobe saved at a 16 cm plinth on Sockel 120 (100–150 mm)
 * cannot be built, whatever the business's own range allows. Only those limits: board thickness is `hardwareThickness`'s,
 * board by board, and the platform's and the business's ranges bind edits, not saved designs (D3). The registry walks
 * itself: every parameter that applies to the piece is asked, none is named here. The value is in the parameter's own
 * unit, so the finding carries no `limit` or `measured` (those are millimetres).
 */
export const methodLimits: Rule = (_input, pieces, known: KnownItems) => pieces.flatMap(piece => {
  if (piece.fixture) return [];
  const { design, mark } = piece;
  return PARAMETERS.flatMap((parameter): ManufacturingFinding[] => {
    if (!parameter.appliesTo(design, known)) return [];
    const breach = methodLimitBreach(design, parameter, param(design, parameter.key, known), known);
    return breach ? [{ id: `method-limit:${mark}:${parameter.key}`, severity: 'critical', area: 'assembly', marks: [mark],
      message: `${mark} ${parameter.label} ${breach.text}`, rule: 'A setting stays within what the piece\'s methods and hardware can build' }] : [];
  });
});
