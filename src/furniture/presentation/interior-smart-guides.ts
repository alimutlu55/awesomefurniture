import { wardrobeDividerThickness, wardrobePanelThickness } from '../domain/wardrobe/carcass';
import { boardAlignTargets, type BayView } from '../domain/geometry/board-alignment';
import { axisGuide, type GuideFrame, type SmartGuide } from '../../kit/presentation/smart-guides';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
type Geometry = Pick<ReturnType<typeof import('../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>,
    'widths' | 'interiorFloor' | 'ceilingTop' | 'computeLayout' | 'dividerRect' | 'clampDivider'>;
type State = import('../../editing/application/projects/editor-scene').EditorState;
export interface GuideRect { x0: number; x1: number; y0: number; y1: number }

/** The guides drawn while a fitting or board moves inside a piece, under the studio's items. */
export function createInteriorSmartGuides({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createInteriorSmartGuides');

  /** Fittings align to the frame, centres, other fittings and boards, including levels in neighbouring bays.
   * Only pairs a person means: an edge with an edge (lined up or butting), a centre with a centre. An edge on
   * another part's middle reads as a mistake, so it is never offered. */
  function fittingSmartGuides(state: State, geometry: Geometry, section: number,
      index: number, rect: GuideRect, frame: GuideFrame, axis?: 'x' | 'y', edge?: string, ownBoard = -1): SmartGuide[] {
      const widths = geometry.widths(), stock = wardrobePanelThickness(studioCtx, state), left = (i: number) => stock + widths.slice(0, i).reduce((a, w) => a + w + stock, 0);
      const base = left(section), floor = geometry.interiorFloor(), out: SmartGuide[] = [];
      const add = (key: string, label: string, a: 'x' | 'y', value: number, target: number, span: [number, number]) => {
          if (!axis || axis === a) out.push(axisGuide(key, label, a, value, target, span, frame));
      };
      // Each value is an edge (true) or a middle (false); edges pair with edges, middles with middles.
      type Mark = [number, boolean];
      const xs: Mark[] = edge === 'left' ? [[rect.x0, true]] : edge === 'right' ? [[rect.x1, true]]
          : [[rect.x0, true], [(rect.x0 + rect.x1) / 2, false], [rect.x1, true]];
      const ys: Mark[] = edge === 'bottom' ? [[rect.y0, true]] : edge === 'top' ? [[rect.y1, true]]
          : [[rect.y0, true], [(rect.y0 + rect.y1) / 2, false], [rect.y1, true]];
      const marks = (lo: number, hi: number): Mark[] => [[lo, true], [(lo + hi) / 2, false], [hi, true]];
      const edges = (...v: number[]): Mark[] => v.map(x => [x, true]);
      const vertical = (id: string, label: string, targets: Mark[], other = rect) => {
          for (const [k, [v, ve]] of xs.entries()) for (const [j, [target, te]] of targets.entries()) {
              if (ve !== te) continue;
              add(`${id}:x:${k}:${j}`, label, 'x', base + v, base + target,
                  [Math.min(rect.y0, other.y0), Math.max(rect.y1, other.y1)]);
          }
      };
      const horizontal = (id: string, label: string, targets: Mark[], x0: number, x1: number) => {
          for (const [k, [v, ve]] of ys.entries()) for (const [j, [target, te]] of targets.entries()) {
              if (ve !== te) continue;
              add(`${id}:y:${k}:${j}`, label, 'y', v, target, [Math.min(base + rect.x0, x0), Math.max(base + rect.x1, x1)]);
          }
      };
      vertical('frame', 'Aligned with side', edges(0, widths[section]!));
      vertical('centre', 'Centred in section', [[widths[section]! / 2, false]]);
      horizontal('frame', 'Aligned with base / top', edges(floor, floor + geometry.ceilingTop(section, rect.x0, rect.x1)), base, base + widths[section]!);
      for (let i = 0; i < state.n; i++) {
          const others: GuideRect[] = geometry.computeLayout(i).filter((_: unknown, j: number) => i !== section || j !== index);
          for (const [k, d] of (state.dividers ?? []).entries()) if (d.i === i && k !== ownBoard) {
              const r = geometry.dividerRect(geometry.clampDivider(d));
              others.push({ ...r, y0: floor + r.y0, y1: floor + r.y1 });
          }
          others.forEach((o: GuideRect, j: number) => {
              const id = `other:${i}:${j}`;
              horizontal(id, 'Aligned with neighbour', marks(o.y0, o.y1), left(i) + o.x0, left(i) + o.x1);
              if (i === section) vertical(id, 'Aligned with neighbour', marks(o.x0, o.x1), o);
              if (edge === 'top') horizontal(id + ':size', 'Same height', edges(rect.y0 + o.y1 - o.y0), left(i) + o.x0, left(i) + o.x1);
              if (edge === 'bottom') horizontal(id + ':size', 'Same height', edges(rect.y1 - (o.y1 - o.y0)), left(i) + o.x0, left(i) + o.x1);
              if (i === section && edge === 'right') vertical(id + ':size', 'Same width', edges(rect.x0 + o.x1 - o.x0), o);
              if (i === section && edge === 'left') vertical(id + ':size', 'Same width', edges(rect.x1 - (o.x1 - o.x0)), o);
          });
      }
      return out;
  }

  /** A board's end as a slider moves it (Size: a divider's Height, a shelf's Width): its top, or a shorter shelf's open
   * end, lined up as a fitting's edge is, with everything but the board itself. */
  function boardEndSmartGuides(state: State, geometry: Geometry, index: number, frame: GuideFrame, edge: 'top' | 'left' | 'right'): SmartGuide[] {
      const d = state.dividers?.[index];
      if (!d) return [];
      const r = geometry.dividerRect(geometry.clampDivider(d)), floor = geometry.interiorFloor();
      return fittingSmartGuides(state, geometry, d.i, -1, { ...r, y0: floor + r.y0, y1: floor + r.y1 }, frame, edge === 'top' ? 'y' : 'x', edge, index);
  }

  /** A read-only board adapter: querying a guide never moves a board or the contents resting on it. */
  function boardSmartGuides(state: State, geometry: Geometry, index: number, frame: GuideFrame): SmartGuide[] {
      const d = state.dividers?.[index];
      if (!d) return [];
      const ws = geometry.widths(), floor = geometry.interiorFloor(), stock = wardrobePanelThickness(studioCtx, state);
      const left = (i: number) => stock + ws.slice(0, i).reduce((a, w) => a + w + stock, 0);
      const bays: BayView[] = ws.map((width: number, i: number) => ({ width, top: geometry.ceilingTop(i, 0, width),
          items: geometry.computeLayout(i).map((q: GuideRect & { relY0: number; relY1: number }) => ({ ...q, y0: q.relY0, y1: q.relY1 })),
          boards: (state.dividers ?? []).flatMap((b, k) => b.i === i
              ? [{ index: k, orientation: b.orientation, rect: geometry.dividerRect(geometry.clampDivider(b)) }] : []) }));
      const rect = geometry.dividerRect(geometry.clampDivider(d)), horizontal = d.orientation === 'horizontal';
      return boardAlignTargets(bays, d.i, index, wardrobeDividerThickness(studioCtx, state, d)).map((t, k) => {
          const source = t.src!, other = source.rect ?? rect;
          const span: [number, number] = horizontal
              ? [Math.min(left(d.i) + rect.x0, left(source.bay) + other.x0), Math.max(left(d.i) + rect.x1, left(source.bay) + other.x1)]
              : [floor + Math.min(rect.y0, other.y0), floor + Math.max(rect.y1, other.y1)];
          return axisGuide(`board:${k}`, t.label, horizontal ? 'y' : 'x',
              horizontal ? floor + d.y! + source.at - t.v : left(d.i) + d.x! + source.at - t.v,
              horizontal ? floor + source.at : left(source.bay) + source.at, span, frame);
      });
  }
  return { fittingSmartGuides, boardEndSmartGuides, boardSmartGuides };
}
