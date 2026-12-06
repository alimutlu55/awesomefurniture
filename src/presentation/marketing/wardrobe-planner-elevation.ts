import type { EditorScene } from '../../application/projects/editor-scene';
import { drawingInputOf } from '../../application/engine/scene-input';
import { placePieces } from '../../domain/drawings/room-pieces';
import { pieceFront } from '../../domain/drawings/piece-front';
import { mm } from '../../domain/drawings/drawing';
import { dimensionMarks } from '../drawings/dimension-marks';
import { marksToSvg, shape, type Pen, type Pt } from '../drawings/paper-marks';
import type { Paper } from '../drawings/sheet-layout';

type ProjectPoint = (x: number, y: number, z: number) => Pt;

/** Project the same wardrobe front into the drawing and Studio viewport. The drawing-only view fits on its own. */
export function wardrobePlannerElevation(scene: EditorScene, viewport: { width: number; height: number }, project?: ProjectPoint): string {
  const piece = placePieces(drawingInputOf(scene))[0]!;
  const { w, h, d } = piece.design;
  const page = { w: viewport.width / 4, h: viewport.height / 4 };
  const width = mm(w), height = mm(h), bottom = mm(piece.y);
  const scale = Math.min((page.w - 24) / width, (page.h - 18) / height);
  let at: Pt = { x: (page.w - width * scale) / 2, y: (page.h + height * scale) / 2 };
  let widthScale = scale, heightScale = scale;
  if (project) {
    const yaw = piece.angle * Math.PI / 180;
    const front = (x: number, y: number) => project(
      piece.x + x * Math.cos(yaw) + d / 2 * Math.sin(yaw),
      piece.y + y,
      piece.z - x * Math.sin(yaw) + d / 2 * Math.cos(yaw),
    );
    const left = front(-w / 2, 0), right = front(w / 2, h);
    at = { x: left.x * page.w, y: left.y * page.h };
    widthScale = (right.x - left.x) * page.w / width;
    heightScale = (left.y - right.y) * page.h / height;
  }
  const paper: Paper = Object.assign((point: Pt): Pt => ({ x: at.x + point.x * widthScale, y: at.y - (point.y - bottom) * heightScale }),
    { scale: 1 / widthScale, at });
  const lines = pieceFront(piece, 0).flatMap(item => item.kind === 'line' ? [shape(item.points.map(paper), item.stroke as Pen, item.closed ?? false, item.fill)] : []);
  const origin = { x: 0, y: bottom };
  const marks = [...lines,
    ...dimensionMarks({ kind: 'dims', origin, dir: { x: 1, y: 0 }, side: -1, clear: 0, row: 0, stops: [0, width] }, paper),
    ...dimensionMarks({ kind: 'dims', origin, dir: { x: 0, y: 1 }, side: 1, clear: 0, row: 0, stops: [0, height] }, paper),
  ];
  return marksToSvg(marks, page, 'wardrobe-planner', `Front elevation, ${width} mm wide by ${height} mm high`);
}
