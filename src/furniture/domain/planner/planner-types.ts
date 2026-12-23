/**
 * What Auto design is given and what it gives back: the configuration it plans from, a bay's fittings, a plan and its
 * measurements. The numerical engine (wardrobe-planner.js) is typed with these by wardrobe-planner.d.ts.
 */
import type { EditorItem } from '../../../design/domain/wardrobe/editor-design';
export interface LayoutPosition { x0: number; x1: number; y0: number; y1: number; w: number; h: number; off: number }
export interface PlannerSection { width: number; items: EditorItem[]; role?: string }
export interface PlannerMetrics {
  valid: boolean; errors: string[]; warnings: string[]; reachIssues: unknown[];
  capacities: Record<string, number>; coverage: Record<string, number>; shortfalls: { key: string; needed: number; capacity: number; missing: number }[]; overage: number;
  cost: number; ergo: number; doubleHang: number; usedHeight: number; usableHeight: number;
  utilization: number; highStorageLitres: number; unassignedLitres: number; maxDailyAccess: number; liftCount: number;
  seasonal: { targetBoxes: number; allocatedBoxes: number; coverage: number; zoneCount: number; fill: boolean };
}
/** A plan as the numerical engine gives it; Auto design adds what it weighed (planner-proposal.ts). */
export interface EnginePlan {
  id: string; title: string; summary: string; sections: PlannerSection[];
  /** For each shelf possession asked for (handbags...): how many were asked for and how many the plan holds. */
  held?: Record<string,{requested:number;placed:number}> | undefined;
  metrics: PlannerMetrics; cost: number; score: number; coverage: Record<string, number>; reasons: string[]; warnings: string[];
}
/** The preserved numerical engine accepts partial configurations and normalizes defaults. A configuration is never changed
 * in place: bank-analysis.ts and selection-config.ts remember their answers by it. */
export type PlannerConfig = Record<string, unknown> & {
  piecePreset?: string | undefined;
  /** The piece's board thickness and interior floor; the platform's when absent (planner-carcass.ts). */
  carcass?: import('./planner-carcass').PlannerCarcass | undefined;
  /** The fitting kinds Auto design may place (a business's offer, B23); absent, every kind (planner-fittings.ts). */
  fittings?: readonly import('../../../design/domain/wardrobe/fittings').FittingKind[] | undefined;
};
