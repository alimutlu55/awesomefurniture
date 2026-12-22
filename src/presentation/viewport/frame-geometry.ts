import { cabinetBoards, type MountedBoard } from '../../domain/drawings/cabinet-boards';
import { pieceSidesFrom } from '../../domain/make/method-parts';
import { rearShape } from '../../domain/wardrobe/shape/depth-shape';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { Box3, Matrix4, type Material, type Mesh, type Object3D } from 'three';
import { notchBoard } from './notched-board-3d';
import { bendFormedBoard } from './formed-board-3d';
import { profileBoard } from './profiled-board-3d';
import { backLipOf, baseDepthOf, isGroovedBack, plinthOf, wardrobeBackThickness, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { ceilingMin, ceilingPieces, ceilingPolyline, resolveShape, shapeBoards } from '../../domain/wardrobe/shape/wardrobe-shape';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { ScanPlace } from './board-geometry';
/** `place`: where a front whose figure runs on lies on its decor's scan (running-figure.ts). */
export type BoxBuilder = (w: number, h: number, d: number, x: number, y: number, z: number, material: Material, group?: Object3D, place?: ScanPlace) => Object3D;
export interface Point2 { x: number; y: number }
/** Extrudes a front-elevation polygon (cabinet-local x, floor-relative y) through
 * `depth`, centred on `z`. */
export type PrismBuilder = (points: readonly Point2[], depth: number, z: number, material: Material, group?: Object3D, back?: readonly Point2[], place?: ScanPlace) => Object3D;

/** Axis-aligned rectangles stay boxes so regular wardrobes render exactly as before;
 * any angled or notched outline becomes a prism. */
export function panelBuilder(box: BoxBuilder, prism: PrismBuilder) {
    return (points: readonly Point2[], depth: number, z: number, material: Material, group?: Object3D, place?: ScanPlace) => {
        const pts = dedupe(points), xs = pts.map(p => p.x), ys = pts.map(p => p.y);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const rect = pts.length === 4 && pts.every(p => (Math.abs(p.x - x0) < 1e-6 || Math.abs(p.x - x1) < 1e-6) && (Math.abs(p.y - y0) < 1e-6 || Math.abs(p.y - y1) < 1e-6));
        return rect ? box(x1 - x0, y1 - y0, depth, (x0 + x1) / 2, (y0 + y1) / 2, z, material, group, place) : prism(pts, depth, z, material, group, undefined, place);
    };
}
export function dedupe(points: readonly Point2[]): Point2[] {
    const out: Point2[] = [];
    for (const p of points) {
        const q = out[out.length - 1];
        if (!q || Math.abs(q.x - p.x) > 1e-6 || Math.abs(q.y - p.y) > 1e-6) out.push({ x: p.x, y: p.y });
    }
    if (out.length > 2 && Math.abs(out[0]!.x - out[out.length - 1]!.x) < 1e-6 && Math.abs(out[0]!.y - out[out.length - 1]!.y) < 1e-6) out.pop();
    return out;
}

/** A piece's carcass drawn, under the studio's items. */
export function createFrameGeometry({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createFrameGeometry');

  /** Front-elevation outline of a vertical board from `y0` up to the underside of
   * the top, over cabinet-width coordinates [x0, x1] (left outer face = 0). */
  function boardUnderTop(design: Pick<EditorDesign, 'w' | 'h' | 'n' | 'wt' | 'shape' | 'construction' | 'product'>, x0: number, x1: number, y0: number): Point2[] {
      const shape = resolveShape(studioCtx, design), pieces = ceilingPieces({ ...shape, back: undefined }, wardrobePanelThickness(studioCtx, design)), top = ceilingPolyline(pieces, x0, x1);
      return [{ x: x0, y: y0 }, { x: x1, y: y0 }, ...top.reverse()].map(p => ({ x: p.x - design.w / 2, y: p.y }));
  }

  /** The carcass: its top, sides, base and back. The sides start where the piece's base methods put them
   * (`pieceSidesFrom`: the floor beside a frame, the plinth over legs); the base itself (a plinth frame, legs and their
   * board) is drawn by the methods' models (`renderPieceMethods`, method-models.ts). `boards`: the piece's `cabinetBoards`,
   * when the caller has them already (the renderer builds them once for the frame and the models). */
  function renderCabinetFrame(design: EditorDesign, box: BoxBuilder, prism: PrismBuilder, materials: {
      panel: Material;
      back: Material;
  }, boards: readonly MountedBoard[] = cabinetBoards(studioCtx, design)): void {
      const { w, d } = design, panel = panelBuilder(box, prism), shape = resolveShape(studioCtx, design), sidesFrom = pieceSidesFrom(design), lift = plinthOf(design);
      if (!shape.back) {
          // A rounded corner's formed board is drawn from its band and bent (formed-board-3d.ts).
          // A hinge post (hinge-posts.ts) is an upright of the frame: the door beside it hangs on it.
          // A rail top's rails stand in for the top (carcass-methods.ts).
          const frame = boards.filter(b => ['Top','Top rail','Top riser','Side','Base','Back','Hinge post'].includes(b.name) || b.form);
          for (const b of frame) {
              const material = b.stock === 'back' ? materials.back : materials.panel;
              if (b.outline) {
                  const drawn = panel(b.outline.map(p=>({x:p.x-w/2,y:p.y})), b.z1-b.z0, (b.z0+b.z1-d)/2, material);
                  notchBoard(drawn, b, design);
                  if (b.form) bendFormedBoard(drawn as Mesh, b.form.line.map(p => ({ x: p.x - w / 2, y: p.y })));
              }
              else {
                  const drawn = box(b.x1-b.x0,b.y1-b.y0,b.z1-b.z0,(b.x0+b.x1-w)/2,(b.y0+b.y1)/2,(b.z0+b.z1-d)/2,material);
                  notchBoard(drawn, b, design);
                  if (b.profile) profileBoard(drawn as Mesh, b);
                  // Opened where the bowl of a sink in the worktop over it hangs (kitchen-run-renderer.ts).
                  else if (b.role === 'top') drawn.userData.carcassTop = true;
              }
          }
          return;
      }
      const stock = wardrobePanelThickness(studioCtx, design), backStock = wardrobeBackThickness(studioCtx, design);
      const back = rearShape(shape), tops = shapeBoards(shape, stock), rearTops = shapeBoards(back, stock);
      tops.forEach((board, i) => {
          const points = board.points.map(p => ({ x: p.x - w / 2, y: p.y }));
          if (shape.back) prism(points, d, 0, materials.panel, undefined, rearTops[i]!.points.map(p => ({ x: p.x - w / 2, y: p.y })));
          else panel(points, d, 0, materials.panel);
      });
      const sides = boards.filter(b => b.name === 'Side');
      for (const [x0, x1] of [[0, stock], [w - stock, w]] as const)
          notchBoard(renderUpright(design, x0, x1, sidesFrom, d, materials.panel, box, prism), sides.find(b => Math.abs(b.x0 - x0) < .05), design);
      // The base board stops at the back's thickness (Make grooves it on to the rear for a grooved back); the back sits
      // between the sides, a grooved one its lip in from the rear (carcass.ts, back-values.ts).
      const base = baseDepthOf(studioCtx, design), lip = isGroovedBack(design) ? backLipOf(design) : 0;
      for (const b of boards.filter(b => b.name === 'Base')) box(b.x1 - b.x0, stock, base.depth, (b.x0 + b.x1 - w) / 2, lift + stock / 2, base.centre, materials.panel);
      for (const b of boards.filter(b => b.name === 'Back'))
          panel(boardUnderTop({ ...design, shape: back }, Math.max(stock, b.x0), Math.min(w - stock, b.x1), b.overFeet ? b.y0 : lift), backStock, -d / 2 + lip + backStock / 2, materials.back);
  }

  /** Side panels and partitions join the independently edited front and rear. */
  function renderUpright(design: Pick<EditorDesign, 'w' | 'h' | 'd' | 'n' | 'wt' | 'shape' | 'construction' | 'product'>, x0: number, x1: number, y0: number, depth: number, material: Material, box: BoxBuilder, prism: PrismBuilder, z = 0) {
      const shape = resolveShape(studioCtx, design), points = boardUnderTop(design, x0, x1, y0);
      if (!shape.back) return panelBuilder(box, prism)(points, depth, z, material);
      const pieces = ceilingPieces(rearShape(shape), wardrobePanelThickness(studioCtx, design));
      const back = points.map((p, i) => i < 2 ? p : { x: p.x, y: ceilingMin(pieces, p.x + design.w / 2, p.x + design.w / 2) });
      return prism(points, depth, z, material, undefined, back);
  }
  return { boardUnderTop, renderCabinetFrame, renderUpright };
}


/** Bounds of the individual meshes in an object's closed pose, in the cabinet's frame. */
export function meshBoundsIn(object: Object3D, cabinet: Object3D) {
    object.updateWorldMatrix(true, true);
    const inverse = new Matrix4().copy(cabinet.matrixWorld).invert(), matrix = new Matrix4(), box = new Box3();
    const boxes: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }[] = [];
    object.traverse(o => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        box.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix.multiplyMatrices(inverse, o.matrixWorld));
        if (!box.isEmpty()) boxes.push({ x0: box.min.x, x1: box.max.x, y0: box.min.y, y1: box.max.y, z0: box.min.z, z1: box.max.z });
    });
    return boxes;
}
