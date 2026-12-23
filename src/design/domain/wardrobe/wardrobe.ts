import type { EditorDesign, EditorItem, EditorDivider, EditorLayout } from './editor-design';
import type { SavedAsIs } from '../design-settings';
import type { Dimensions, Vector3 } from '../../../basics/domain/geometry/types';
import type { Needs } from './possessions';
import type { Purpose } from './purposes';
import type { FittingKind } from './fittings';

/** Fitting kinds come from the fittings registry (fittings.ts). */
export type ItemKind = FittingKind;

export type StoragePurpose = Purpose;

export interface WardrobeItem {
  readonly editorItem?: EditorItem | undefined;
  readonly id: string;
  readonly kind: ItemKind;
  readonly purpose: StoragePurpose;
  readonly width: number;
  readonly height: number;
  /** Coordinates relative to the section's internal bottom-left corner. */
  readonly x: number;
  readonly y: number;
  readonly frontFacing: boolean;
  readonly boxes: number | null;
}

export interface Divider {
  readonly editorDivider?: EditorDivider | undefined;
  readonly id: string;
  readonly orientation: 'horizontal' | 'vertical';
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly thickness: number;
}

export interface Section {
  readonly id: string;
  readonly width: number;
  /** The section has no floor board: it is open down to the room's floor (open-floor.ts). Absent: it has one. */
  readonly openFloor?: true | undefined;
  readonly items: readonly WardrobeItem[];
  readonly dividers: readonly Divider[];
}

export interface WardrobePreferences {
  readonly boxWidth?: number | undefined;
  readonly boxHeight?: number | undefined;
  readonly boxDepth?: number | undefined;
  readonly composition?: 'balanced' | 'storage' | undefined;
  /** Possessions added after the first release are optional so older projects still open. */
  readonly needs: Needs;
  readonly reach: number;
  readonly longDrop: number;
  readonly upper: 'none' | 'auto' | 'more' | 'fill';
  readonly drawers: 'none' | 'auto' | 'more';
  readonly allowLift: boolean;
  readonly density: 'compact' | 'comfort' | 'spacious';
  readonly growth: number;
  readonly jackets: number;
  readonly coats: number;
  readonly accessible: boolean;
  readonly budget: number;
}

/** A piece as it is saved. The settings saved under their own names are the design's (design/design-settings.ts); the others
 * have the saved form's own shape here. */
export interface Wardrobe extends Pick<EditorDesign, SavedAsIs> {
  /** Its doors were hung reading every upright, one standing on a drawer or stopping short too (fronts-kept.ts). Saved only
   * where that makes a difference; without it such a piece was saved before, and its doors are carried over. */
  dividersPartDoors?: true | undefined;
  /** Real board selections; absent only in legacy designs. */
  materials?: import('../../../catalogue/domain/materials/configured-materials').ConfiguredMaterialsState | undefined;
  readonly editorLayout?: EditorLayout | undefined;
  readonly id: string;
  readonly name: string;
  readonly dimensions: Dimensions;
  readonly position: Vector3;
  readonly rotation: number;
  readonly finish: 'Oak' | 'White' | 'Walnut' | 'Graphite' | 'Sage';
  readonly doors: 'none' | 'solid' | 'glass';
  /** Front style, overlay, reveal and per-opening settings; absent is the default (furniture/domain/wardrobe/front-styles). */
  readonly fronts?: import('../../../furniture/domain/wardrobe/front-styles').DesignFronts | undefined;
  readonly sections: readonly Section[];
  readonly preferences: WardrobePreferences;
}
