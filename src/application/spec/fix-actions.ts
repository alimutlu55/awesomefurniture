import type { FixAction } from '../../domain/engine/rules/engine-rules';
import { METHODS } from '../../domain/construction/methods';

/**
 * A finding's fix (the change the Design check panel makes in one tap) as the actions an agent applies: the same steps a
 * person's tools stand for, on the piece by its number in the report. Null where no action makes that change (bay widths
 * set together, a fitting raised): the finding's own words then say what to do.
 */
export type FixActions = readonly Readonly<Record<string, unknown>>[];
const AXES = { w: 'width', h: 'height', d: 'depth' } as const;

export function fixAsActions(action: FixAction, piece: number): FixActions | null {
  switch (action.kind) {
    case 'set-size': return [{ do: 'resize', piece, [AXES[action.axis]]: action.value }];
    // A report counts bays from 1, a design from 0.
    case 'thicker-shelves': case 'split-bay': return [{ do: action.kind, piece, bay: action.bay + 1 }];
    case 'set-sliding': {
      const { leaves, tracks, carriage, build, softClose } = action.sliding;
      return [{ do: 'sliding', piece, ...(leaves !== undefined ? { leaves } : {}), ...(tracks !== undefined ? { tracks: String(tracks) } : {}),
        ...(carriage !== undefined ? { carriage } : {}), ...(build !== undefined ? { build } : {}), ...(softClose !== undefined ? { softClose: softClose ? 'yes' : 'no' } : {}) }];
    }
    case 'set-construction': {
      // One build-method per family it changes; a change that is not a method (a board thickness) has no action.
      const changes = Object.entries(action.construction).filter(([, value]) => value !== undefined);
      const families = new Set(METHODS.families.filter(family => family.inMake).map(family => family.key));
      if (!changes.length || changes.some(([key, value]) => !families.has(key) || typeof value !== 'string')) return null;
      return changes.map(([family, method]) => ({ do: 'build-method', piece, family, method }));
    }
    case 'onto-worktop': return [{ do: 'move', piece, place: action.place }];
    default: return null;
  }
}
