import { programFileName, type PartProgram } from '../part-program';
import { cutContour, roundContour, roundHoles, type CutContour } from './cut-contour';

/**
 * HOMAG WoodWOP (.mpr) CAM post-processor.
 *
 * Translates a compiled 6-sided `PartProgram` directly into standard WoodWOP 4.5+ MPR format:
 * - `[H` header & workpiece parameters (`LA`, `BR`, `DI`)
 * - `<100 \WerkStck\` workpiece definition
 * - `<102 \BohrVert\` vertical face drilling (top & bottom)
 * - `<103 \BohrHoriz\` horizontal edge drilling (all 4 edges)
 * - `<109 \Nuten\` grooves & rebates
 * - `<112 \Tasche\` rectangular pockets & cutouts
 * - `]1` contour and `<105 \Konturfraesen\` routing through the blank, for a shaped part (a side cut to a slope, a top
 *   cut to the angle, rounded corners): its cut outline (`cut-contour.ts`), the tool outside it; a further contour and
 *   routing for each round hole too wide for a bit (a cable hole), the tool inside it
 */

export interface CamProgramFile {
  readonly format: 'mpr' | 'cix';
  readonly file: string;
  readonly content: string;
}

const f = (n: number) => String(Math.round(n * 100) / 100);

/** A contour as WoodWOP's `]n` section: its start point, then each span a line (`KL`) or an arc (`KA`, `DS=1` anticlockwise,
 * with its centre). */
function contourLines(contour: CutContour, n: number): string[] {
  const out = [`]${n}`, '$E0', 'KP', `X=${f(contour.start.x)}`, `Y=${f(contour.start.y)}`, 'Z=0', 'KO=00', ''];
  contour.spans.forEach((s, i) => {
    out.push(`$E${i + 1}`, s.kind === 'line' ? 'KL' : 'KA', `X=${f(s.x)}`, `Y=${f(s.y)}`, 'Z=0');
    if (s.kind === 'arc') out.push(`DS=${s.anticlockwise ? 1 : 0}`, `I=${f(s.cx)}`, `J=${f(s.cy)}`);
    out.push('');
  });
  return out;
}

/** The routing along contour `n`, through the board `T` thick. */
const routing = (n: number, contour: CutContour, side: 'WRKL' | 'WRKR', T: number, name: string): string[] =>
  ['<105 \\Konturfraesen\\', `EA="${n}:0"`, `EE="${n}:${contour.spans.length}"`, `RK="${side}"`, `TI="${f(T + 2)}"`, `KM="${name}"`, ''];

/** Translate one `PartProgram` into HOMAG WoodWOP `.mpr` text. */
export function partProgramToMpr(program: PartProgram, filePrefix?: string): CamProgramFile {
  const L = program.datum === 'pre-edge' ? program.cutMm.length : program.finishedMm.length;
  const W = program.datum === 'pre-edge' ? program.cutMm.width : program.finishedMm.width;
  const T = program.finishedMm.thickness, outline = cutContour(program);
  // Contours are numbered as they are written: the holes first, the outline after them.
  const holes = roundHoles(program).map((op, i) => ({ n: i + 1, op, contour: roundContour(op) })), last = holes.length + 1;
  const lines: string[] = [
    '[H',
    'VERSION="4.0 Alpha"',
    'OP="1"',
    'FM="1"',
    'FW="800"',
    'INCH="0"',
    `KM="${program.partCode} ${program.name} (${program.edgeMap})"`,
    '',
    '[001',
    `LA="${f(L)}"`,
    'KM="Length (grain)"',
    `BR="${f(W)}"`,
    'KM="Width"',
    `DI="${f(T)}"`,
    'KM="Thickness"',
    '',
    ...holes.flatMap(h => contourLines(h.contour, h.n)),
    ...(outline ? contourLines(outline, last) : []),
    '<100 \\WerkStck\\',
    'LA="LA"',
    'BR="BR"',
    'DI="DI"',
    'FNX="0"',
    'FNY="0"',
    'RNX="0"',
    'RNY="0"',
    'RNZ="0"',
    '',
  ];

  for (const op of program.operations) {
    // A joint's slot is cut with the joiner at the bench (the part's note), not on the machine.
    if (op.kind === 'slot' && op.purpose === 'joint') continue;
    if (op.kind === 'drill') {
      if (op.face === 'top' || op.face === 'bottom') {
        const ti = op.through ? f(T + 2) : f(op.depthMm);
        lines.push(
          '<102 \\BohrVert\\',
          `XA="${f(op.uMm)}"`,
          `YA="${f(op.vMm)}"`,
          `BM="${op.face === 'top' ? 'LS' : 'LU'}"`,
          `TI="${ti}"`,
          `DU="${f(op.diameterMm)}"`,
          `KM="${op.purpose}"`,
          '',
        );
      } else {
        // WoodWOP horizontal boring direction: XP (+X from u0), XM (-X from u1), YP (+Y from v0), YM (-Y from v1)
        const bm = op.face === 'u0' ? 'XP' : op.face === 'u1' ? 'XM' : op.face === 'v0' ? 'YP' : 'YM';
        lines.push(
          '<103 \\BohrHoriz\\',
          `XA="${f(op.uMm)}"`,
          `YA="${f(op.vMm)}"`,
          `ZA="${f(op.zMm ?? T / 2)}"`,
          `BM="${bm}"`,
          `TI="${f(op.depthMm)}"`,
          `DU="${f(op.diameterMm)}"`,
          `KM="${op.purpose}"`,
          '',
        );
      }
    } else if (op.kind === 'groove') {
      const alongU = (op.u1Mm - op.u0Mm) >= (op.v1Mm - op.v0Mm);
      const xa = alongU ? op.u0Mm : (op.u0Mm + op.u1Mm) / 2;
      const ya = alongU ? (op.v0Mm + op.v1Mm) / 2 : op.v0Mm;
      const xe = alongU ? op.u1Mm : xa;
      const ye = alongU ? ya : op.v1Mm;
      const nb = alongU ? (op.v1Mm - op.v0Mm) : (op.u1Mm - op.u0Mm);
      lines.push(
        '<109 \\Nuten\\',
        `XA="${f(xa)}"`,
        `YA="${f(ya)}"`,
        `XE="${f(xe)}"`,
        `YE="${f(ye)}"`,
        `NB="${f(nb)}"`,
        `TI="${f(op.depthMm)}"`,
        `RK="${op.face === 'top' ? 'NOWRK' : 'BOTTOM'}"`,
        `KM="${op.grooveKind}"`,
        '',
      );
    } else if (op.kind === 'pocket') {
      const cx = (op.u0Mm + op.u1Mm) / 2, cy = (op.v0Mm + op.v1Mm) / 2;
      const la = op.u1Mm - op.u0Mm, br = op.v1Mm - op.v0Mm;
      lines.push(
        '<112 \\Tasche\\',
        `XA="${f(cx)}"`,
        `YA="${f(cy)}"`,
        `LA="${f(la)}"`,
        `BR="${f(br)}"`,
        `TI="${op.depthMm === 0 ? f(T + 2) : f(op.depthMm)}"`,
        `KM="${op.purpose}"`,
        '',
      );
    } else if (op.kind === 'slot') {
      lines.push(
        '<109 \\Nuten\\',
        `XA="${f(op.u0Mm)}"`,
        `YA="${f(op.v0Mm)}"`,
        `XE="${f(op.u1Mm)}"`,
        `YE="${f(op.v1Mm)}"`,
        `NB="${f(op.widthMm)}"`,
        `TI="${f(op.depthMm)}"`,
        `KM="${op.purpose}"`,
        '',
      );
    }
  }

  // A round hole runs anticlockwise with the tool on its left (inside the hole). The shaped part is routed out of its blank
  // last, after every hole and groove, through its thickness: its outline too runs anticlockwise, the tool on its right
  // (outside the part).
  for (const h of holes) lines.push(...routing(h.n, h.contour, 'WRKL', T, h.op.purpose));
  if (outline) lines.push(...routing(last, outline, 'WRKR', T, 'cut outline'));
  lines.push('!', '');
  return {
    format: 'mpr',
    file: programFileName(program.partCode, 'mpr', filePrefix),
    content: lines.join('\r\n'),
  };
}
