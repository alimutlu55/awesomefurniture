import type { MakePiece } from '../../../build/domain/make-parts';
import { bayAt } from '../../../furniture/domain/strength/contents';
import type { LoadCheck } from './structure';
import { type TopBend, topBends } from '../../../furniture/domain/strength/top-bending';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A piece's top under what stands or sits on it (top-loads.ts), as load checks: how far it bends, and for a seat whether it
 * breaks when someone sits down, each at the run where it is worst. What is on a top is said by the person or guessed from
 * what the piece is for, never certain: it never blocks manufacture (`LoadCheck.sure` is absent).
 */
export function topChecks(studioCtx: StudioContext, make: MakePiece): LoadCheck[] {
  const design = make.piece.design, bends = topBends(studioCtx, design, make.boards, make.piece.y);
  const worst = (use: (b: TopBend) => number) => bends.reduce<TopBend | undefined>((most, b) => use(b) > (most ? use(most) : 0) ? b : most, undefined);
  const at = ({ board, run }: TopBend) => ({ board, bay: bayAt(studioCtx, design, (run.x0 + run.x1) / 2) });
  const sag = worst(b => b.sag / b.limit), lands = worst(b => b.landing ? b.landing.kg / b.landing.limit : 0);
  return [
    ...sag ? [{ kind: 'top-sag', ...at(sag), utilisation: sag.sag / sag.limit, measured: sag.sag, limit: sag.limit, unit: 'mm', kg: sag.kg } as const] : [],
    ...lands?.landing ? [{ kind: 'top-strength', ...at(lands), utilisation: lands.landing.kg / lands.landing.limit, measured: lands.landing.kg, limit: lands.landing.limit, unit: 'kg', kg: lands.kg } as const] : [],
  ];
}
