import { programFileName, type PartProgram } from '../part-program';
import type { CamProgramFile } from './mpr-post';
import { cutContour, roundContour, roundHoles, type CutContour } from './cut-contour';

/**
 * BiesseWorks / bSolid (.cix) CAM post-processor.
 *
 * Translates a compiled 6-sided `PartProgram` into standard Biesse CID3 CIX format:
 * - `BEGIN MAINDATA` (`LPX`, `LPY`, `LPZ`)
 * - `BG` vertical & horizontal boring macros (`SIDE=0` top, `5` bottom, `1..4` perimeter edges)
 * - `CUT_G` grooving/saw-slot macros
 * - `POCK` rectangular pocket/cutout macros
 * - `GEO` path (`START_POINT`, `LINE_EP`, `ARC_EPCE`, `ENDPATH`) and `ROUT` through the blank, for a shaped part (a side
 *   cut to a slope, a top cut to the angle, rounded corners): its cut outline (`cut-contour.ts`), the tool outside it; the
 *   same for each round hole too wide for a bit (a cable hole), the tool inside it
 */

const f = (n: number) => String(Math.round(n * 100) / 100);

const CIX_SIDE: Readonly<Record<string, number>> = {
  top: 0,
  u0: 1,
  v0: 2,
  u1: 3,
  v1: 4,
  bottom: 5,
};

/** Translate one `PartProgram` into Biesse `.cix` text. */
export function partProgramToCix(program: PartProgram, filePrefix?: string): CamProgramFile {
  const L = program.datum === 'pre-edge' ? program.cutMm.length : program.finishedMm.length;
  const W = program.datum === 'pre-edge' ? program.cutMm.width : program.finishedMm.width;
  const T = program.finishedMm.thickness;
  const lines: string[] = [
    'BEGIN ID CID3',
    '  REL= 5.0',
    'END ID',
    '',
    'BEGIN MAINDATA',
    `  LPX=${f(L)}`,
    `  LPY=${f(W)}`,
    `  LPZ=${f(T)}`,
    '  ORLST="1"',
    '  SIMMETRY=1',
    `  CUSTSTR="${program.partCode} | ${program.name} | ${program.edgeMap}"`,
    'END MAINDATA',
    '',
  ];

  let opId = 100;
  for (const op of program.operations) {
    // A joint's slot is cut with the joiner at the bench (the part's note), not on the machine; a round hole is routed below.
    if (op.kind === 'round' || op.kind === 'slot' && op.purpose === 'joint') continue;
    opId++;
    if (op.kind === 'drill') {
      const side = CIX_SIDE[op.face] ?? 0;
      const edgeBore = side >= 1 && side <= 4;
      const x = edgeBore ? (op.face === 'u0' || op.face === 'u1' ? op.vMm : op.uMm) : op.uMm;
      const y = edgeBore ? (op.zMm ?? T / 2) : op.vMm;
      lines.push(
        'BEGIN MACRO',
        '  NAME=BG',
        `  PARAM,NAME=ID,VALUE="P${opId}"`,
        `  PARAM,NAME=SIDE,VALUE=${side}`,
        '  PARAM,NAME=CRN,VALUE="1"',
        `  PARAM,NAME=X,VALUE=${f(x)}`,
        `  PARAM,NAME=Y,VALUE=${f(y)}`,
        `  PARAM,NAME=DP,VALUE=${op.through ? f(T + 2) : f(op.depthMm)}`,
        `  PARAM,NAME=DIA,VALUE=${f(op.diameterMm)}`,
        `  PARAM,NAME=THR,VALUE=${op.through ? 1 : 0}`,
        'END MACRO',
        '',
      );
    } else if (op.kind === 'groove' || op.kind === 'slot') {
      const side = op.face === 'bottom' ? 5 : 0;
      const isGroove = op.kind === 'groove';
      const alongU = isGroove ? (op.u1Mm - op.u0Mm) >= (op.v1Mm - op.v0Mm) : Math.abs(op.u1Mm - op.u0Mm) >= Math.abs(op.v1Mm - op.v0Mm);
      const x0 = isGroove ? (alongU ? op.u0Mm : (op.u0Mm + op.u1Mm) / 2) : op.u0Mm;
      const y0 = isGroove ? (alongU ? (op.v0Mm + op.v1Mm) / 2 : op.v0Mm) : op.v0Mm;
      const x1 = isGroove ? (alongU ? op.u1Mm : x0) : op.u1Mm;
      const y1 = isGroove ? (alongU ? y0 : op.v1Mm) : op.v1Mm;
      const width = isGroove ? (alongU ? op.v1Mm - op.v0Mm : op.u1Mm - op.u0Mm) : op.widthMm;
      lines.push(
        'BEGIN MACRO',
        '  NAME=CUT_G',
        `  PARAM,NAME=ID,VALUE="P${opId}"`,
        `  PARAM,NAME=SIDE,VALUE=${side}`,
        '  PARAM,NAME=CRN,VALUE="1"',
        `  PARAM,NAME=X,VALUE=${f(x0)}`,
        `  PARAM,NAME=Y,VALUE=${f(y0)}`,
        `  PARAM,NAME=XE,VALUE=${f(x1)}`,
        `  PARAM,NAME=YE,VALUE=${f(y1)}`,
        `  PARAM,NAME=DP,VALUE=${f(op.depthMm)}`,
        `  PARAM,NAME=TH,VALUE=${f(width)}`,
        'END MACRO',
        '',
      );
    } else if (op.kind === 'pocket') {
      const side = op.face === 'bottom' ? 5 : 0;
      lines.push(
        'BEGIN MACRO',
        '  NAME=POCK',
        `  PARAM,NAME=ID,VALUE="P${opId}"`,
        `  PARAM,NAME=SIDE,VALUE=${side}`,
        '  PARAM,NAME=CRN,VALUE="1"',
        `  PARAM,NAME=X,VALUE=${f((op.u0Mm + op.u1Mm) / 2)}`,
        `  PARAM,NAME=Y,VALUE=${f((op.v0Mm + op.v1Mm) / 2)}`,
        `  PARAM,NAME=LX,VALUE=${f(op.u1Mm - op.u0Mm)}`,
        `  PARAM,NAME=LY,VALUE=${f(op.v1Mm - op.v0Mm)}`,
        `  PARAM,NAME=DP,VALUE=${op.depthMm === 0 ? f(T + 2) : f(op.depthMm)}`,
        'END MACRO',
        '',
      );
    }
  }

  // Each path runs anticlockwise: round a hole the tool keeps to its left (inside the hole), round a shaped part, routed out
  // of its blank last, to its right (outside the part). Through the board's thickness.
  const macro = (name: string, params: readonly (readonly [string, string | number])[]) =>
    ['BEGIN MACRO', `  NAME=${name}`, ...params.map(([k, v]) => `  PARAM,NAME=${k},VALUE=${typeof v === 'number' ? f(v) : v}`), 'END MACRO', ''];
  const rout = (n: number, contour: CutContour, correction: 1 | 2) => [
    ...macro('GEO', [['ID', `"G${n}"`], ['SIDE', 0], ['CRN', '"1"'], ['DP', 0]]),
    ...macro('START_POINT', [['X', contour.start.x], ['Y', contour.start.y]]),
    ...contour.spans.flatMap(s => s.kind === 'line'
      ? macro('LINE_EP', [['XE', s.x], ['YE', s.y]])
      : macro('ARC_EPCE', [['XE', s.x], ['YE', s.y], ['XC', s.cx], ['YC', s.cy], ['DIR', s.anticlockwise ? 'dirCCW' : 'dirCW']])),
    ...macro('ENDPATH', []),
    ...macro('ROUT', [['ID', `"P${++opId}"`], ['GID', `"G${n}"`], ['SIDE', 0], ['CRN', '"1"'], ['DP', T + 2], ['THR', 1], ['CRC', correction]]),
  ];
  const holes = roundHoles(program), outline = cutContour(program);
  holes.forEach((op, i) => lines.push(...rout(i + 1, roundContour(op), 1)));
  if (outline) lines.push(...rout(holes.length + 1, outline, 2));

  return {
    format: 'cix',
    file: programFileName(program.partCode, 'cix', filePrefix),
    content: lines.join('\r\n'),
  };
}
