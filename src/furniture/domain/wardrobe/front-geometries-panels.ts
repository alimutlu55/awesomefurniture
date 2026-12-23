/**
 * Framed fronts with a shaped panel (front-geometries.ts): raised and fielded (a frame round a panel whose field stands
 * up from a bevelled border), and arched or cathedral (a frame whose top rail is curved).
 */
import { FRAME_FIELD, RECESS_FIELD, choice, frameFits, framed, frontChoice, frontNumber, mm, type FrontGeometryDef, type FrontManufacturingSpec } from './front-geometry-fields';

export const PANEL_GEOMETRIES = [
  {
    key: 'raised', name: 'Raised and fielded', description: 'A frame round a centre panel that rises in the middle: the traditional raised and fielded front.',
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
    manufacture: (leaf, n, thicknessMm): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10);
      const f = frontNumber(n, 'frameMm'), recess = frontNumber(n, 'recessMm'), raise = frontNumber(n, 'raiseMm');
      return {
        buildMode: 'assembled', hardware: [],
        subParts: [
          { role: 'stile', name: 'Frame stile', qty: 2, lengthMm: H, widthMm: f, thicknessMm, edges: 'L1 W2' },
          { role: 'rail', name: 'Frame rail', qty: 2, lengthMm: Math.max(20, W - 2 * f + 20), widthMm: f, thicknessMm, edges: 'L1' },
          {
            role: 'panel', name: 'Raised centre panel', qty: 1,
            lengthMm: Math.max(20, H - 2 * f + 18), widthMm: Math.max(20, W - 2 * f + 18),
            thicknessMm: Math.max(12, thicknessMm - 2), edges: '—', note: `${raise} mm ${frontChoice(n, 'panelEdge')} raised field`,
          },
        ],
        faceOps: [{ kind: 'pocket', x0Mm: f, y0Mm: f, x1Mm: W - f, y1Mm: H - f, depthMm: recess, purpose: 'panel-recess', profile: frontChoice(n, 'panelEdge') }],
      };
    },
  },
  {
    key: 'arched', name: 'Arched', description: 'A frame and panel front whose top rail curves up in an arch.',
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
    manufacture: (leaf, n, thicknessMm): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10);
      const f = frontNumber(n, 'frameMm'), recess = frontNumber(n, 'recessMm'), arch = frontNumber(n, 'archMm');
      return {
        buildMode: 'assembled', hardware: [],
        subParts: [
          { role: 'stile', name: 'Frame stile', qty: 2, lengthMm: H, widthMm: f, thicknessMm, edges: 'L1 W2' },
          { role: 'rail', name: 'Arched top rail', qty: 1, lengthMm: Math.max(20, W - 2 * f + 20), widthMm: f + arch, thicknessMm, edges: 'L1', note: `CNC arched inner edge (${arch} mm rise)` },
          { role: 'rail', name: 'Bottom rail', qty: 1, lengthMm: Math.max(20, W - 2 * f + 20), widthMm: f, thicknessMm, edges: 'L1' },
          {
            role: 'panel', name: 'Arched centre panel', qty: 1,
            lengthMm: Math.max(20, H - 2 * f + 18), widthMm: Math.max(20, W - 2 * f + 18),
            thicknessMm: Math.max(6, thicknessMm - recess), edges: '—', note: `CNC arched top (${arch} mm rise)`,
          },
        ],
        faceOps: [{ kind: 'pocket', x0Mm: f, y0Mm: f, x1Mm: W - f, y1Mm: H - f, depthMm: recess, purpose: 'panel-recess', archMm: arch }],
      };
    },
  },
] as const satisfies readonly FrontGeometryDef[];
