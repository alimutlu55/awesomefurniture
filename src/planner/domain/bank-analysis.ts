import type { EditorItem } from '../../design/domain/wardrobe/editor-design';
import type { PlannerConfig, PlannerMetrics } from '../../furniture/domain/planner/planner-types';
import { WardrobePlanner as planner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { selectionContext } from './selection-config';

/**
 * What a few fittings hold by themselves: the planner's analysis of a bay as wide as they are, with nothing else in it.
 *
 * Auto design asks it of every fitting of every layout it weighs, over a hundred thousand times for one wardrobe, and
 * nine times in ten of a bank it asked about before. So each answer is kept with the configuration it was given for, by
 * all that is in the bank, as the configuration's selection context is (selection-config.ts): a configuration is never
 * changed in place, and what is kept goes when it does. An answer is shared by all who ask, and frozen.
 */
type BankAnalysis = Readonly<Pick<PlannerMetrics, 'valid' | 'capacities'>>;
interface Asked { readonly banks: Map<string, BankAnalysis>; readonly wide: Map<number, PlannerConfig> }
const ASKED = new WeakMap<PlannerConfig, Asked>();

/** `items` stand where they say in height, side by side from the bay's left; `width` is the bay's clear width, cm. */
export function bankAnalysis(items: readonly EditorItem[], width: number, cfg: PlannerConfig): BankAnalysis {
  const bank = items.map(it => ({ ...it, x: 0 })), key = width + JSON.stringify(bank);
  let asked = ASKED.get(cfg);
  if (!asked) ASKED.set(cfg, asked = { banks: new Map(), wide: new Map() });
  const known = asked.banks.get(key);
  if (known) return known;
  let wide = asked.wide.get(width);
  if (!wide) asked.wide.set(width, wide = { ...cfg, w: width + selectionContext(cfg).panel / 5 });
  const { valid, capacities } = planner.analyze([{ width, items: bank }], wide);
  const answer = Object.freeze({ valid, capacities: Object.freeze(capacities) });
  asked.banks.set(key, answer);
  return answer;
}
