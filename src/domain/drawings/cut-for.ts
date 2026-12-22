/**
 * What of the design a board was cut for, written where it is cut and read by whoever has to name the board: one of the
 * piece's fronts (its place in `piecefronts`, and the panel of a split sliding leaf), a fitting ([bay, index]) and the door
 * it stands behind, a loose board (its index), or the upright between a bay and the next. Never worked out from where the
 * board stands: a drawer's front stands where the door over it does.
 */
export interface CutFor {
  readonly front?: number; readonly panel?: number;
  readonly item?: readonly [number, number]; readonly behind?: string;
  readonly divider?: number; readonly afterBay?: number;
}
