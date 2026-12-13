import { defineMethod, defineMethodFamily } from './method-registry';
import { hasRoundedCorner } from '../wardrobe/shape/piece-corners';

/**
 * How a piece's carcass corners are made (docs/handoffs/rounded-corners.md, D8): `butt`, today's square corner and every
 * kind's default, so nothing is stamped and no saved design changes; and the ways woodworking factories form a rounded
 * corner, found in makers' sheets and trade guides (2026-12-13): a kerfed board bent and backed, or thin flexible layers
 * glued over a former. A ready-made moulding is the research's third way and is not built yet. Keys are permanent.
 *
 * The family applies to the kinds whose top can be shaped (`FurnitureModule.shaped`): a rounded top corner goes into the
 * top profile. It builds only on a piece that rounds a corner. See docs/rounded-corners.md.
 */
export const CORNER = defineMethodFamily({
  key: 'corner', label: 'Corners',
  appliesTo: module => module.shaped,
  builds: design => hasRoundedCorner(design),
  default: 'butt',
});

/** What a rounded method makes, by its `parts` key: the parameter that is the least radius its inner face is bent to,
 * and the curves it can make (every curve when absent). Read by `cornerRadius`'s range and the corner command. */
export interface CornerMaking { readonly leastBend: string; readonly curves?: readonly string[] | undefined }
export const CORNER_MAKING: Readonly<Record<string, CornerMaking>> = Object.freeze({
  kerfed: { leastBend: 'kerfLeastRadius' },
  laminated: { leastBend: 'laminateLeastRadius' },
});

export const CORNER_METHODS = [
  defineMethod({ family: 'corner', key: 'butt', label: 'Square corner', model3d: 'square-corner' }),
  defineMethod({
    family: 'corner', key: 'kerfed', label: 'Kerfed and bent', model3d: 'formed-corner', parts: 'kerfed',
    parameters: ['cornerRadius', 'kerfWidth', 'kerfSkin', 'kerfLeastRadius'],
  }),
  defineMethod({
    family: 'corner', key: 'laminated', label: 'Laminated over a former', model3d: 'formed-corner', parts: 'laminated',
    parameters: ['cornerRadius', 'laminateLayer', 'laminateLeastRadius'],
  }),
];
