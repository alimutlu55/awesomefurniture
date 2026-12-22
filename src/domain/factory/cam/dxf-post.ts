import { contourPath, DXF_LAYERS, type DxfDrawing, type DxfEntity, type DxfVertex } from '../../make/part-dxf';
import { programFileName, type PartProgram } from '../part-program';

/**
 * Universal DXF post-processor: translates ANY compiled `PartProgram` (rectangular drilled panels,
 * sloped tops, grooved backs/drawers, routed/fluted fronts, worktops with cutouts, OR rounded
 * CNC contours) into a multi-layer 2D production DXF.
 */

const num = (v: number) => String(Math.round(v * 10) / 10).replace('.', '_');

function rect(u0: number, v0: number, u1: number, v1: number): DxfVertex[] {
  return [{ x: u0, y: v0 }, { x: u1, y: v0 }, { x: u1, y: v1 }, { x: u0, y: v1 }];
}

/** A pocket's four corners rounded alike. */
const roundedAll = (r: number) => (['00', '10', '11', '01'] as const).map(at => ({ at, r, curve: 'arc' as const }));

/** Translate one `PartProgram` into a production `DxfDrawing` (millimetres, working datum). */
export function partProgramToDxf(program: PartProgram, filePrefix?: string): DxfDrawing {
  const entities: DxfEntity[] = [];
  const L = program.datum === 'pre-edge' ? program.cutMm.length : program.finishedMm.length;
  const W = program.datum === 'pre-edge' ? program.cutMm.width : program.finishedMm.width;

  // 1. Cut outline (with true DXF arc bulges for circular rounded corners, or sampled sloped/parabola polyline).
  const cutPoints: DxfVertex[] = program.contourCornersMm.length
    ? contourPath(0, L, 0, W, program.contourCornersMm)
    : program.outlineCutMm.map(p => ({ x: p.u, y: p.v }));
  entities.push({ kind: 'polyline', layer: DXF_LAYERS.cut, points: cutPoints, closed: true });

  // 2. Reference finished outline when pre-edge deductions shifted the cut perimeter.
  if (program.datum === 'pre-edge' && (program.cutMm.length !== program.finishedMm.length || program.cutMm.width !== program.finishedMm.width)) {
    const ox = -program.datumOffsetMm.u, oy = -program.datumOffsetMm.v;
    const finPoints = program.outlineFinishedMm.map(p => ({ x: p.u + ox, y: p.v + oy }));
    entities.push({ kind: 'polyline', layer: DXF_LAYERS.finished, points: finPoints, closed: true });
  }

  // 3. Every 6-sided machining operation.
  for (const op of program.operations) {
    if (op.kind === 'drill') {
      if (op.face === 'top' || op.face === 'bottom') {
        const prefix = op.face === 'bottom' ? 'BOT_' : '';
        entities.push({
          kind: 'circle',
          layer: prefix + DXF_LAYERS.drill(op.diameterMm, op.depthMm),
          x: op.uMm,
          y: op.vMm,
          r: op.diameterMm / 2,
        });
      } else {
        const dir = op.face === 'u0' ? { x: 1, y: 0 }
          : op.face === 'u1' ? { x: -1, y: 0 }
            : op.face === 'v0' ? { x: 0, y: 1 }
              : { x: 0, y: -1 };
        entities.push({
          kind: 'line',
          layer: DXF_LAYERS.edgeDrill(op.diameterMm, op.depthMm),
          a: { x: op.uMm, y: op.vMm },
          b: { x: op.uMm + dir.x * op.depthMm, y: op.vMm + dir.y * op.depthMm },
        });
      }
    } else if (op.kind === 'round') {
      entities.push({ kind: 'circle', layer: DXF_LAYERS.round(op.diameterMm), x: op.uMm, y: op.vMm, r: op.diameterMm / 2 });
    } else if (op.kind === 'groove') {
      const prefix = op.face === 'bottom' ? 'BOT_' : '';
      entities.push({
        kind: 'polyline',
        layer: prefix + DXF_LAYERS.pocket(op.grooveKind, op.depthMm),
        points: rect(op.u0Mm, op.v0Mm, op.u1Mm, op.v1Mm),
        closed: true,
      });
    } else if (op.kind === 'pocket') {
      const layer = op.purpose === 'cutout'
        ? `CUTOUT_Z${op.depthMm ? num(op.depthMm) : 'THRU'}`
        : `POCKET_${op.purpose.toUpperCase().replaceAll('-', '_')}_Z${num(op.depthMm)}`;
      entities.push({
        kind: 'polyline',
        layer,
        points: op.cornerRadiusMm ? contourPath(op.u0Mm, op.u1Mm, op.v0Mm, op.v1Mm, roundedAll(op.cornerRadiusMm)) : rect(op.u0Mm, op.v0Mm, op.u1Mm, op.v1Mm),
        closed: true,
      });
    } else if (op.kind === 'slot' && op.purpose === 'joint') {
      const into = op.face === 'u0' ? { x: 1, y: 0 } : op.face === 'u1' ? { x: -1, y: 0 } : op.face === 'v0' ? { x: 0, y: 1 } : op.face === 'v1' ? { x: 0, y: -1 } : undefined;
      entities.push({
        kind: 'line', layer: (op.face === 'bottom' ? 'BOT_' : '') + DXF_LAYERS.jointSlot(op.widthMm, op.depthMm),
        a: { x: op.u0Mm, y: op.v0Mm },
        b: into ? { x: op.u0Mm + into.x * op.depthMm, y: op.v0Mm + into.y * op.depthMm } : { x: op.u1Mm, y: op.v1Mm },
      });
    } else if (op.kind === 'slot') {
      const layer = op.purpose === 'kerf'
        ? DXF_LAYERS.slot(op.widthMm, op.depthMm)
        : `FACE_GROOVE_W${num(op.widthMm)}_Z${num(op.depthMm)}`;
      entities.push({
        kind: 'line',
        layer,
        a: { x: op.u0Mm, y: op.v0Mm },
        b: { x: op.u1Mm, y: op.v1Mm },
      });
    }
  }

  entities.push({
    kind: 'text',
    layer: DXF_LAYERS.text,
    x: 0,
    y: -8,
    height: 5,
    text: `${program.partCode} ${program.name} (${program.cutMm.length}x${program.cutMm.width}x${program.cutMm.thickness} | ${program.edgeCode})`,
  });
  if (program.onSite) entities.push({ kind: 'text', layer: DXF_LAYERS.text, x: 0, y: -16, height: 5, text: program.onSite });

  return { file: programFileName(program.partCode, 'dxf', filePrefix), entities };
}
