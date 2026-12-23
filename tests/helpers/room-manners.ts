import type { StudioContext } from '../../src/catalogue/domain/studio-context';
import type { EngineFinding } from '../../src/checks/domain/rules/engine-rules';
import { COMFORT } from '../../src/furniture/domain/ergonomics/comfort';
import { hangsOnWall } from '../../src/design/domain/furniture/piece-stand';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { interiorFloorOf, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { doorsEqual, equalDoors } from '../../src/furniture/domain/wardrobe/equal-doors';
import { fitting } from '../../src/design/domain/wardrobe/fittings';
import { openFloorsOf } from '../../src/furniture/domain/wardrobe/open-floor';

/** How high over the room's floor (cm) the board over the knees is where a person sits at it: from a small child's table (a
 * lower one is a bench, sat on) to a desk; a higher one is stood at. */
const TABLE = { least: 50, most: 85 } as const;

/** The bays of a piece a person sits at that have a floor board where the feet go, from 1: wide enough for the knees, open
 * at the front, with nothing in them up to a board at a table's height. */
export function seatsOnABoard(studioCtx: StudioContext, design: EditorDesign): number[] {
  if (hangsOnWall(design)) return [];
  const geometry = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null })), widths = geometry.widths() as number[];
  const floor = interiorFloorOf(studioCtx, design), open = openFloorsOf(design), top = design.h - wardrobePanelThickness(studioCtx, design);
  const shut = new Set(cabinetDoors(studioCtx, design, widths).filter(d => d.of > 0).flatMap(d => d.openings.filter(o => o.y0 < TABLE.least).map(o => o.bay)));
  return widths.flatMap((width, bay) => {
    if (open.has(bay) || shut.has(bay) || width < COMFORT.knees.width - .05) return [];
    const places = geometry.computeLayout(bay) as { y0: number }[], things = design.secs[bay]!.flatMap((item, j) => fitting(item.k)?.nature === 'space' ? [] : [places[j]!.y0]);
    const boards = (geometry.sectionDividers(bay) as EditorDesign['dividers']).map(board => floor + (geometry.dividerRect(board) as { y0: number }).y0);
    const over = Math.min(top, ...things, ...boards);
    return over >= TABLE.least && over <= TABLE.most ? [bay + 1] : [];
  });
}

/** What is wrong with the widths of a piece's hinged doors side by side: that the app would make them equal in one tap, or
 * why it cannot. Nothing where they are equal, or no two stand so. */
function unevenDoors(studioCtx: StudioContext, design: EditorDesign): { readonly refused: string | null } | null {
  const made = doorsEqual(studioCtx, design) === false ? equalDoors(studioCtx, design) : null;
  return made && { refused: 'refused' in made ? made.refused : null };
}

/** What a ready-made room is held to besides being built: the doors of a piece as wide as each other, no floor board where
 * a person's feet go, every height right for who uses it, room to walk past. `uneven`: why the app cannot make the doors
 * of a piece here equal, by the piece's number from 1. */
export function roomFaults(studioCtx: StudioContext, pieces: readonly { readonly state: EditorDesign }[], findings: readonly EngineFinding[], uneven: Readonly<Record<number, string>> = {}): string[] {
  return [
    ...pieces.flatMap(({ state }, k) => {
      const piece = k + 1, doors = unevenDoors(studioCtx, state), known = piece in uneven;
      return [
        ...doors && !doors.refused ? [`piece ${piece}: its doors are not equally wide: give it the step "equal-doors"`] : [],
        ...doors?.refused && !known ? [`piece ${piece}: ${doors.refused}`] : [],
        ...known && !doors?.refused ? [`piece ${piece}: its doors can be equally wide: take it out of the exceptions`] : [],
        ...seatsOnABoard(studioCtx, state).map(bay => `piece ${piece}: section ${bay} is sat at and has a floor board: give its space "floor": "open"`),
      ];
    }),
    ...findings.filter(f => f.pack === 'comfort' || f.id.startsWith('walking:')).map(f => f.title),
  ];
}
