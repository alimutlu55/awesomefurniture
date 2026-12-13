import { z } from 'zod';
import { parameter, type ParameterKey } from '../../domain/construction/parameters';
import { isCornerCurve } from '../../domain/wardrobe/shape/corners';
import { parameterSchema } from './parameter-schema';

/** What a saved design keeps of rounded corners (docs/rounded-corners.md). Every field is optional: every design saved
 * before has none of them. */
const construction = (key: ParameterKey) => parameterSchema(parameter(key));

/** A piece's rounded corners (piece-corners.ts): a leg on the cornerRadius parameter's platform, a curve the registry
 * knows, and which corners. */
export const cornersSchema = z.strictObject({
  r: construction('cornerRadius'), curve: z.string().refine(isCornerCurve, 'Unknown corner curve').optional(),
  topLeft: z.literal(true).optional(), topRight: z.literal(true).optional(), bottomLeft: z.literal(true).optional(), bottomRight: z.literal(true).optional(),
});

/** The piece's own numbers for making them (make-construction.ts CORNER_CONSTRUCTION_MM), in its construction. */
export const cornerConstructionSchema = {
  contourLeastRadiusMm: construction('contourLeastRadius'), kerfWidthMm: construction('kerfWidth'), kerfSkinMm: construction('kerfSkin'),
  kerfLeastRadiusMm: construction('kerfLeastRadius'), laminateLayerMm: construction('laminateLayer'),
  laminateLeastRadiusMm: construction('laminateLeastRadius'),
};
