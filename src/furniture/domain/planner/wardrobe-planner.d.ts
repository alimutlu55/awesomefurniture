import type { EditorItem } from '../../../design/domain/wardrobe/editor-design';
import type { LayoutPosition, PlannerConfig, PlannerMetrics, PlannerProposal, PlannerSection } from './planner-types';
export const WardrobePlanner: {
  generate(config: PlannerConfig): PlannerProposal[];
  analyze(sections: readonly PlannerSection[] | { sections: readonly PlannerSection[] }, config: PlannerConfig): PlannerMetrics;
  fitSection(width: number, config: PlannerConfig, index?: number): PlannerSection | null;
  layoutSection(items: readonly EditorItem[], width: number): LayoutPosition[];
  itemWidth(item: EditorItem, width: number): number;
  configure(config: PlannerConfig): void;
  longMin(drop: number): number;
  seasonalAllowance(config: PlannerConfig): number;
  zoneOf(height: number): string;
  accessInfo(item: EditorItem, bottom: number, config: PlannerConfig): {
    height: number; railHeight: number | null; handleHeight?: number; type: string;
    withinReach: boolean; aboveReach?: boolean; limit?: number; label: string;
  };
  placeItem(input: { bw: number; H: number; w: number; h: number; want: { x: number; y: number }; others?: { x0: number; x1: number; y0: number; y1: number }[]; snap?: boolean; tol?: number; grid?: number }): { x: number; y: number; pushed: boolean; snapX: string | null; snapY: string | null } | null;
  geo: {
    foldStacks(width: number, drawer: boolean): number;
    hangCount(width: number, front: boolean, depth: number, kind: string): number;
    spacing(kind: string): number; foldW(): number; shoeW(): number;
    pantsCount(width: number): number; shoePairs(width: number): number;
    smallCount(width: number, depth: number, height: number): number;
  };
};
