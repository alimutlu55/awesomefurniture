/**
 * Framed fronts with a shaped panel (front-geometries.ts): raised and fielded (a frame round a panel whose field stands
 * up from a bevelled border), and arched or cathedral (a frame whose top rail is curved).
 */
import { FRAME_FIELD, RECESS_FIELD, choice, frameFits, framed, frontChoice, frontNumber, mm, type FrontGeometryDef } from './front-geometry-fields';

export const PANEL_GEOMETRIES = [
  {
    key: 'raised', name: 'Raised and fielded',
    numbers: [FRAME_FIELD, RECESS_FIELD, mm('raiseMm', 'Raise width', 10, 80, 'The bevelled border round the panel\'s raised field.'),
      choice('panelEdge', 'Panel edge', [['bevel', 'Straight bevel'], ['ogee', 'Ogee'], ['cove', 'Cove']], 'The profile of the border the field rises from.')],
    // A frame with a panel inside it wide enough for its border on both sides and a field.
    fits: (leaf, n) => {
      const frame = frontNumber(n, 'frameMm') / 10, border = frame + frontNumber(n, 'raiseMm') / 10;
      return frameFits(leaf, frame, frame) && leaf.width > 2 * border + 2 && leaf.height > 2 * border + 2;
    },
    overlays: framed,
    grips: false,
    label: n => `${frontNumber(n, 'frameMm')}/${frontNumber(n, 'raiseMm')}`,
    describe: n => `a ${frontNumber(n, 'frameMm')}mm frame round a raised and fielded panel with a ${frontNumber(n, 'raiseMm')}mm ${frontChoice(n, 'panelEdge')} border on every door and drawer front`,
    infill: false,
  },
  {
    key: 'arched', name: 'Arched',
    numbers: [FRAME_FIELD, RECESS_FIELD, mm('archMm', 'Arch height', 20, 250, 'How far the top rail\'s inner edge curves up at its middle.')],
    // A straight-topped leaf with a frame, the arch inside the panel's height and no wider than half its width.
    fits: (leaf, n) => {
      const frame = frontNumber(n, 'frameMm') / 10, arch = frontNumber(n, 'archMm') / 10;
      return leaf.rectangular && frameFits(leaf, frame, frame) && leaf.height - 2 * frame > arch + 4 && arch <= (leaf.width - 2 * frame) / 2;
    },
    overlays: framed,
    grips: false,
    label: n => `${frontNumber(n, 'frameMm')}/${frontNumber(n, 'archMm')}`,
    describe: n => `a ${frontNumber(n, 'frameMm')}mm frame with a top rail arched ${frontNumber(n, 'archMm')}mm round a ${frontNumber(n, 'recessMm')}mm recessed panel on every door`,
    infill: false,
  },
] as const satisfies readonly FrontGeometryDef[];
