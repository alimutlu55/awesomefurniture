// The port became the studio context (studio-context.ts). These names stay only while callers move to it.
import { studioContext, type CatalogForStudio, type StudioContext } from './studio-context';

/** @deprecated Use StudioContext. */
export type CatalogPort = StudioContext;
/** @deprecated Use CatalogForStudio. */
export type CatalogForPort = CatalogForStudio;
/** @deprecated Use studioContext. */
export const catalogPort = studioContext;
