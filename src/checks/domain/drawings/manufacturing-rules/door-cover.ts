import { pieceBoards } from '../../../../furniture/domain/boards/piece-boards';
import { fittingsShowFronts } from '../../../../design/domain/furniture/furniture-traits';

import { closedByOwnFront, doorContents } from '../../../../furniture/domain/wardrobe/door-contents';
import { cabinetDoorLeaves, cabinetDoors } from '../../../../furniture/domain/wardrobe/door-layout';
import { sectionWidths } from '../../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { interiorOf } from '../../../../furniture/domain/interior/interior';
import { isFrontBoard } from '../../../../furniture/domain/drawings/fronts';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * A door over drawers alone: every opening is closed once, and a space that holds only drawers is closed by their own
 * fronts (wardrobe/door-contents.ts). The editor hangs no door there; this reports one a design already has (an older
 * design, or a door whose space was later given to drawers). Advice, not a defect: the piece builds, with a front too
 * many. A kitchen unit's doors are its fittings' own fronts, one to an opening by construction.
 */
export const doorCover: Rule = (studioCtx: StudioContext, _input, pieces) => {
  const out: ManufacturingFinding[] = [];
  for (const p of pieces) {
    if (p.fixture || fittingsShowFronts(p.design) || p.design.doors === 'none') continue;
    const widths = sectionWidths(studioCtx, p.design), doors = cabinetDoors(studioCtx, p.design, widths).filter(d => d.of > 0);
    if (!doors.length) continue;
    const built = interiorOf(studioCtx, p.design), leaves = cabinetDoorLeaves(studioCtx, p.design, widths), boards = pieceBoards(studioCtx, p, pieces);
    for (const door of doors) {
      const contents = doorContents(studioCtx, p.design, widths, door.openings, built), [at] = contents.ownFronts;
      if (!closedByOwnFront(contents) || !at) continue;
      const leaf = leaves.find(l => l.bay === door.bay && l.row === door.row);
      const board = leaf ? boards.findIndex(b => b.stock === 'door' && isFrontBoard(leaf, b)) : -1;
      out.push({ id: 'door-cover:' + p.mark + ':' + door.bay + '.' + door.row, severity: 'warning', area: 'assembly', marks: [p.mark],
        message: p.mark + ' section ' + (door.bay + 1) + ': a door closes a space that holds drawers alone, which their own fronts close already',
        rule: 'A door closes a compartment (shelves, a rail, open room); drawers alone are closed by their own fronts',
        fix: 'Take the door off', at: { mark: p.mark, ...(board >= 0 ? { board } : {}) } });
    }
  }
  return out;
};
