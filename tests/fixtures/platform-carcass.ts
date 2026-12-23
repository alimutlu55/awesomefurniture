import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { plinthOf, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';

/** The platform's carcass for tests, in centimetres, read through carcass.ts on a piece with no saved values: the
 * carcass board (1.8) and the plinth (8). The source has no such constants (B17): a piece reads its own. */
export const PANEL = wardrobePanelThickness(PLATFORM_STUDIO, {});
export const PLINTH = plinthOf({});
