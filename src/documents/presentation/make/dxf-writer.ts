import type { DxfDrawing, DxfEntity } from '../../../build/domain/dxf-drawing';

/**
 * A production drawing written as a DXF file (AutoCAD R12, ASCII): the oldest form every CAM, nesting program and DXF
 * viewer reads. Millimetres ($INSUNITS 4), one layer per operation as the drawing names them, a polyline's arcs as their
 * bulges. Lines end in CRLF, as the format's readers expect.
 */
export function dxfText(drawing: DxfDrawing): string {
  const out: (string | number)[] = [];
  const pair = (code: number, value: string | number) => out.push(code, typeof value === 'number' ? fixed(value) : value);
  const layers = [...new Set(drawing.entities.map(e => e.layer))];
  pair(0, 'SECTION'); pair(2, 'HEADER'); pair(9, '$ACADVER'); pair(1, 'AC1009'); pair(9, '$INSUNITS'); pair(70, 4); pair(0, 'ENDSEC');
  pair(0, 'SECTION'); pair(2, 'TABLES'); pair(0, 'TABLE'); pair(2, 'LAYER'); pair(70, layers.length);
  layers.forEach((layer, i) => { pair(0, 'LAYER'); pair(2, layer); pair(70, 0); pair(62, 1 + i % 7); pair(6, 'CONTINUOUS'); });
  pair(0, 'ENDTAB'); pair(0, 'ENDSEC');
  pair(0, 'SECTION'); pair(2, 'ENTITIES');
  for (const entity of drawing.entities) write(entity, pair);
  pair(0, 'ENDSEC'); pair(0, 'EOF');
  return out.map(String).join('\r\n') + '\r\n';
}

const fixed = (v: number) => (Math.round(v * 1e4) / 1e4).toString();

function write(e: DxfEntity, pair: (code: number, value: string | number) => void) {
  if (e.kind === 'polyline') {
    pair(0, 'POLYLINE'); pair(8, e.layer); pair(66, 1); pair(10, 0); pair(20, 0); pair(30, 0); pair(70, e.closed ? 1 : 0);
    for (const p of e.points) { pair(0, 'VERTEX'); pair(8, e.layer); pair(10, p.x); pair(20, p.y); pair(30, 0); if (p.bulge) pair(42, p.bulge); }
    pair(0, 'SEQEND'); pair(8, e.layer);
  } else if (e.kind === 'circle') {
    pair(0, 'CIRCLE'); pair(8, e.layer); pair(10, e.x); pair(20, e.y); pair(30, 0); pair(40, e.r);
  } else if (e.kind === 'line') {
    pair(0, 'LINE'); pair(8, e.layer); pair(10, e.a.x); pair(20, e.a.y); pair(30, 0); pair(11, e.b.x); pair(21, e.b.y); pair(31, 0);
  } else {
    pair(0, 'TEXT'); pair(8, e.layer); pair(10, e.x); pair(20, e.y); pair(30, 0); pair(40, e.height); pair(1, e.text);
  }
}
