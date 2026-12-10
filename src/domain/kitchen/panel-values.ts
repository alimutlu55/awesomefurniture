import { wardrobePanelThickness, type PanelStockDesign } from '../wardrobe/carcass';

/**
 * A kitchen unit's end panels as set on the unit: whether a side has a panel, and how wide it is, in centimetres. A leaf:
 * it imports only the carcass board and types, so the runs (`kitchen-runs.ts`), the derived panels (`end-panels.ts`) and
 * the parameters can all ask it without a cycle.
 */
/** What a unit's panel settings are read from: a side's own width, the older both-sides fields, the carcass stock. */
export type PanelSideConfig = PanelStockDesign & {
  readonly leftPanelThickness?: number | undefined; readonly rightPanelThickness?: number | undefined;
  readonly endPanelThickness?: number | undefined; readonly endPanelSides?: readonly (-1 | 1)[] | undefined;
};

/** A side's panel width: its own, else the older `endPanelSides` / `endPanelThickness`, else 0 (no panel). */
export const sidePanelThickness = (d: PanelSideConfig, side: -1 | 1) =>
  (side < 0 ? d.leftPanelThickness : d.rightPanelThickness)
  ?? (d.endPanelSides ? (d.endPanelSides.includes(side) ? d.endPanelThickness ?? wardrobePanelThickness(d) : 0) : d.endPanelThickness ?? 0);
/** The older "both sides" reading. */
export const endPanelThickness = (d: PanelSideConfig) =>
  d.endPanelThickness ?? Math.max(d.leftPanelThickness ?? 0, d.rightPanelThickness ?? 0);
/** A side's panel width, and whether the width was set (an explicit side, or a listed side with its thickness). */
export function panelAtSide(d: PanelSideConfig, side: -1 | 1) {
  const explicit = side < 0 ? d.leftPanelThickness : d.rightPanelThickness;
  if (explicit !== undefined) return { width: explicit, configured: explicit > 0 };
  const has = Boolean(d.endPanelSides?.includes(side));
  const width = has ? d.endPanelThickness ?? wardrobePanelThickness(d) : 0;
  return { width, configured: has && width > 0 && d.endPanelThickness !== undefined };
}
