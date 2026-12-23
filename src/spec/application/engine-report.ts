import type { DrawingInput } from '../../furniture/domain/placed-piece';
import type { CreditCurrency } from '../../catalogue/domain/credits/credit-catalog';
import { inspect } from '../../checks/domain/inspect';
import type { Severity } from '../../checks/domain/rules/engine-rules';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { fixAsActions, type FixActions } from './fix-actions';
import { createOfferedFixes } from '../../checks/application/offered-fixes';

/**
 * The engine's answer as plain JSON, for agents and other programs (the agent API's `inspect`, a server, an export):
 * whether the design can be built, every finding, the passport's numbers and the price under each builder profile.
 * Versioned like the design spec's report; fields are only ever added.
 */
export interface EngineReport {
  readonly reportVersion: 1;
  readonly ready: boolean;
  readonly counts: Readonly<Record<Severity, number>>;
  readonly findings: readonly { readonly severity: Severity; readonly area: string; readonly title: string; readonly why: string;
    /** The piece it is about, by its number in the design's report. */
    readonly piece?: number;
    /** Every piece it is about, where that is more than one. */
    readonly pieces?: readonly number[];
    readonly measured?: string; readonly limit?: string; readonly fixes: readonly string[];
    /** With `asActions`: each fix an agent can make itself, as the actions `apply` takes. */
    readonly apply?: readonly { readonly fix: string; readonly actions: FixActions }[] }[];
  readonly passport: { readonly parts: number; readonly boards: number; readonly sheets: number; readonly yieldPercent: number; readonly edgeBandingM: number;
    readonly holes: number; readonly hardwareItems: number; readonly emptyKg: number; readonly contentsKg: number; readonly assemblyHours: number };
  readonly prices: readonly { readonly profile: string; readonly label: string; readonly currency: CreditCurrency; readonly total: number;
    readonly ownHours: number; readonly groups: Readonly<Record<string, number>> }[];
  readonly pricesAsOf: string;
}

const hours = (minutes: number) => Math.round(minutes / 6) / 10;

/** What a design is when built, reported under the studio's items. */
export function createEngineReport({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createEngineReport');
  const { offered } = createOfferedFixes({ studioCtx });

  function engineReport(
    input: DrawingInput, currency: CreditCurrency = 'eur',
    { includePrices = true, asActions = false }: { readonly includePrices?: boolean; readonly asActions?: boolean } = {},
  ): EngineReport {
    const { evaluation: found, passport: p, quotes } = inspect(studioCtx, input, includePrices ? { currency } : { currency, profiles: [] }), evaluation = offered(input, found);
    const numberOf = (id: number | undefined) => { const at = id === undefined ? -1 : input.pieces.findIndex(piece => piece.id === id); return at < 0 ? {} as { piece?: number } : { piece: at + 1 }; };
    const applied = (f: typeof evaluation.findings[number]) => {
      const number = numberOf(f.piece).piece, made = !asActions || number === undefined ? []
        : f.fixes.flatMap(x => { const actions = fixAsActions(x.action, number, id => numberOf(id).piece); return actions ? [{ fix: x.label, actions }] : []; });
      return made.length ? { apply: made } : {};
    };
    return {
      reportVersion: 1, ready: evaluation.ready, counts: evaluation.counts,
      findings: evaluation.findings.map(f => ({ severity: f.severity, area: f.pack, title: f.title, why: f.why, ...numberOf(f.piece),
        ...(f.pieces ? { pieces: f.pieces.flatMap(id => numberOf(id).piece ?? []) } : {}),
        ...(f.measured ? { measured: f.measured.value + ' ' + f.measured.unit } : {}), ...(f.limit ? { limit: f.limit.value + ' ' + f.limit.unit } : {}),
        fixes: f.fixes.filter(x => x.action.kind !== 'select-piece').map(x => x.label), ...applied(f) })),
      passport: { parts: p.parts, boards: p.boards, sheets: p.sheets, yieldPercent: Math.round(p.yield * 100), edgeBandingM: p.edgeBandingM, holes: p.holes,
        hardwareItems: p.hardwareCount, emptyKg: Math.round(p.kg), contentsKg: Math.round(p.contentsKg), assemblyHours: hours(p.assemblyMinutes) },
      prices: quotes.map(q => ({ profile: q.profile.key, label: q.profile.label, currency: q.currency, total: Math.round(q.total), ownHours: hours(q.ownMinutes),
        groups: Object.fromEntries(Object.entries(q.groups).map(([k, v]) => [k, Math.round(v)])) })),
      pricesAsOf: quotes[0]?.asOf ?? '',
    };
  }
  return { engineReport };
}
