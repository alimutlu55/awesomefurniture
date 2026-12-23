/**
 * How large a piece taken apart is over all: what Make keeps where it is not its own size, else its own. The piece as
 * designed is asked of drawings/overall-size.ts, which reads its boards; this asks nothing, so Make can read it.
 */
import type { MakePiece } from './make-parts';

/** The size over all of a piece taken apart: the one it keeps where that is not its own size, else its own. */
export const overallOf = (mp: Pick<MakePiece, 'size' | 'overall'>): MakePiece['size'] => mp.overall ?? mp.size;
