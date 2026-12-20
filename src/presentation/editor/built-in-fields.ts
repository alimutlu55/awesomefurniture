import type { CeilingShapeId } from '../../domain/studio/studio-ceiling';
import type { ProfileVertex } from '../../domain/geometry/profile-polygon';
import type { ShapeField } from './surface-shape-fields';

/**
 * The sizes a built-in is known by, in the order a person measures them: a sloped ceiling by its height at the wall and
 * how far it reaches, stairs by their low end, length and width, a pillar by its footprint. Each row is one of the shape
 * editor's own fields under the built-in's word for it (`low` is the shape's lowest point, set by its height from the
 * top). A flight with a landing and a stepped boxing keep every field: they are shaped point by point.
 */
const ROWS: Partial<Record<CeilingShapeId, readonly (readonly [key: string, label: string])[]>> = {
  slope: [['low', 'Height at the wall'], ['width', 'Slope reaches']],
  stairs: [['low', 'Low end height'], ['width', 'Length'], ['left', 'From the left'], ['depth', 'Stair width']],
  pillar: [['width', 'Width'], ['depth', 'Depth'], ['left', 'From the left']],
  boxing: [['width', 'Width'], ['depth', 'Depth'], ['height', 'Height'], ['left', 'From the left']],
  box: [['width', 'Width'], ['depth', 'Depth'], ['height', 'Hangs down'], ['left', 'From the left']],
};

/** Whether a built-in is sized from one view by its own few sizes. */
export const sizedByRows = (kind: CeilingShapeId) => !!ROWS[kind];

/** The built-in's rows from the whole shape's fields; the fields as they are for one shaped point by point. */
export function builtInFields(kind: CeilingShapeId, fields: readonly ShapeField[], points: readonly ProfileVertex[]): ShapeField[] {
  const rows = ROWS[kind];
  if (!rows) return [...fields];
  const low: ShapeField = { key: 'low', label: '', value: Math.min(...points.map(p => p.y)) };
  return rows.flatMap(([key, label]) => { const field = key === 'low' ? low : fields.find(f => f.key === key); return field ? [{ key: field.key, label, value: field.value }] : []; });
}
