import type { EnginePlan } from '../../furniture/domain/planner/planner-types';
import type { EditorDivider } from '../../design/domain/wardrobe/editor-design';
import type { PlanBoard } from './board-schedule';
import type { Hero } from './design-archetypes';
import type { LayoutDNA } from './layout-dna';
import type { PlacementReason } from './layout-score';
import type { Criteria } from './selection-config';

/** An idea of Auto design: the plan, and what it was weighed by. */
export interface PlannerProposal extends EnginePlan {
  inventory?: {complete:boolean;coverage:number;weakest:number;served?:number;missing:{key:string;missing:number}[]};
  familyVariant?: boolean;
  archetype?: string;
  dna?: LayoutDNA;
  heroes?: Record<Hero,number>;
  comparison?: {hero:Hero;baseline:number;value:number;margin:number;gainPoints:number;giveUp:string};
  variations?: {archetype:string;score:number}[];
  selectionNote?: string;
  boards?: PlanBoard[];
  dividers?: EditorDivider[];
  complete?: boolean;
  breakdown?: {criteria:Criteria;weights:Criteria};
  placements?: PlacementReason[];
  structureKey?: string;
  partCount?: number;
  positionSum?: number;
  composition?: {upperTopSpread?:number;dailyQuality?:{fillerHeight:number;lowFoldedHeight:number;drawerGroups:number;penalty:number};
    upperAligned:boolean;upperBayCount:number;upperShelfHeight:number|null;alignmentSpread:number;balance:number;score:number};
}
