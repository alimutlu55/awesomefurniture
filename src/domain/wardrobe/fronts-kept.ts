import type { StudioContext } from '../catalog/studio-context';
import { fittingFrontSpaces } from '../kitchen/fitting-fronts';
import { joinsWithin } from './door-groups';
import { cabinetDoors, doorJoinAcross, doorSpaces, type DoorArea } from './door-layout';
import type { EditorDesign } from './editor-design';
import { leafKey, parseLeafKey, resolveFronts, type LeafSettings } from './front-styles';
import { sectionWidths } from './shape/wardrobe-shape';

/**
 * The fronts of `before` on `after`, the same piece with boards put in (each board inside one space): every setting
 * moves to the lowest space now inside the space it was on (a fitting's hung front with it, numbered after the doors),
 * every door is joined again over the spaces now inside it, and a space left open stays open in each of its parts.
 */
export function frontsKept<T extends EditorDesign>(studioCtx: StudioContext, before: EditorDesign, after: T): T {
  const widths = sectionWidths(studioCtx, before), across = doorJoinAcross(studioCtx, after);
  const spaces = (d: EditorDesign) => [...doorSpaces(studioCtx, d, widths), ...fittingFrontSpaces(studioCtx, d, widths)];
  const was = spaces(before), now = spaces(after);
  const within = (o: DoorArea & { bay: number }) => now.filter(n => n.bay === o.bay && (n.x0 + n.x1) / 2 > o.x0 && (n.x0 + n.x1) / 2 < o.x1
    && (n.y0 + Math.min(n.y1, after.h)) / 2 > o.y0 && (n.y0 + Math.min(n.y1, after.h)) / 2 < o.y1).sort((a, b) => a.row - b.row);
  const { leaves: settings, openByDefault } = resolveFronts(studioCtx, before), leaves: Record<string, LeafSettings> = {};
  for (const [key, set] of Object.entries(settings)) {
    const at = parseLeafKey(key), space = at && was.find(s => s.bay === at.bay && s.row === at.row), lead = space && within(space)[0];
    if (!at || !lead) continue;
    const { join: _join, ...own } = set;
    leaves[leafKey(lead.bay, lead.row, at.leaf)] = own;
  }
  for (const door of cabinetDoors(studioCtx, before, widths)) {
    const members = door.openings.flatMap(within);
    for (const o of members) {
      const key = leafKey(o.bay, o.row), join = joinsWithin(members, o, across);
      if (door.of === 0 && !openByDefault) leaves[key] = { ...leaves[key], leaves: 0 };
      else if (door.of > 0 && join.length) leaves[key] = { ...leaves[key], join };
    }
  }
  return { ...after, fronts: { ...after.fronts, leaves } };
}
