import type { FixAction } from '../../checks/domain/rules/engine-rules';
import { METHODS } from '../../furniture/domain/construction/methods';

/**
 * A finding's fix (the change the Design check panel makes in one tap) as the actions an agent applies: the same steps a
 * person's tools stand for, on the piece by its number in the report. Null where no action makes that change (more than two
 * bay widths set together, a fitting raised): the finding's own words then say what to do.
 */
export type FixActions = readonly Readonly<Record<string, unknown>>[];
const AXES = { w: 'width', h: 'height', d: 'depth' } as const;

/** `numberOf`: another piece's number in the report, for a fix that moves several together. */
export function fixAsActions(action: FixAction, piece: number, numberOf: (id: number) => number | undefined = id => id === action.piece ? piece : undefined): FixActions | null {
  switch (action.kind) {
    // An island's cabinets are moved one after another, each straight back, so none runs into the next.
    case 'move-pieces': {
      const moves = action.to.map(({ piece: id, x, z, angle }) => ({ do: 'move', piece: numberOf(id), place: { x, z, turn: angle } }));
      return moves.every(m => m.piece !== undefined) ? moves : null;
    }
    case 'set-size': return [{ do: 'resize', piece, [AXES[action.axis]]: action.value }];
    // A report counts bays from 1, a design from 0.
    case 'thicker-shelves': return [{ do: action.kind, piece, bay: action.bay + 1 }];
    case 'split-bay': return [{ do: action.kind, piece, bay: action.bay + 1, ...(action.parts === undefined ? {} : { parts: action.parts }) }];
    case 'thicker-top': return [{ do: 'top', piece, thickness: String(action.thicknessMm) }];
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
    case 'set-bay-widths': { const { moved, widths } = action; return moved ? moved.from.map(from => ({ do: 'bay-width', piece, bay: from + 1, width: widths[from]!, from: moved.bay + 1 })) : null; }
    case 'lower-fitting': return action.items.map(item => ({ do: action.kind, piece, bay: action.bay + 1, fitting: item + 1, top: action.top }));
    case 'pull-down-rail': return [{ do: action.kind, piece, bay: action.bay + 1, fitting: action.item + 1, reach: action.reach }];
    case 'hang-at': return [{ do: 'hang-height', piece, height: action.y }];
    case 'fit-height': return [{ do: 'working-height', piece, height: action.to }];
    case 'wall-strip': return [{ do: 'filler-strip', piece, side: action.side, width: action.width }];
    // The same doors an agent reads in the report: by their opening.
    case 'hang-door': return [{ do: 'door-hinge', piece, door: action.leaf.split('.').slice(0, 2).join('.'), side: action.side }];
    case 'bay-floor': return [{ do: action.kind, piece, bay: action.bay + 1, floor: 'open' }];
    case 'fit-between-walls': return [{ do: 'fit-to-wall', piece }];
    case 'over-hob': return [{ do: 'move', piece, place: action.place, ...(action.y === undefined ? {} : { bottom: action.y }) }];
    case 'onto-worktop': return [...(action.width === undefined ? [] : [{ do: 'resize', piece, width: action.width }]), { do: 'move', piece, place: action.place }];
    default: return null;
  }
}
