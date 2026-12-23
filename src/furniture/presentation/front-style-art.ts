import type { FrontNumbers, FrontStyleDef } from '../../catalogue/domain/wardrobe/front-style-items';
import { frontChoice, frontGeometry, frontNumber, type FrontGeometryKey } from '../domain/wardrobe/front-geometries';
import { cornerCurve } from '../../basics/domain/geometry/corners';
import { styleGrips } from '../domain/wardrobe/front-styles';

/** A door as the Doors cards draw it: 24 × 38 in a 46 × 44 view, its handle a short upright by its free edge. */
const DOOR = { x: 11, y: 3, w: 24, h: 38 };
const HANDLE = '<path d="M32.4 18.4v7" stroke="#382d23" stroke-width="1.55" stroke-linecap="round"/><path d="M32.2 18.7v6.2" stroke="#e9be72" stroke-width=".58"/>';
/** A front's millimetres on the card: a frame or a grip reads at a glance, never thinner than a line or wider than a third. */
const art = (mm: number, most = 8) => Math.max(1.5, Math.min(most, mm * .07));
const rect = (inset: number, rx = 0, extra = '') =>
  `<rect x="${DOOR.x + inset}" y="${DOOR.y + inset}" width="${DOOR.w - 2 * inset}" height="${DOOR.h - 2 * inset}"${rx ? ` rx="${rx}"` : ''}${extra}/>`;
const frame = (sx: number, sy: number) =>
  `<path d="M${DOOR.x + sx} ${DOOR.y + sy}h${DOOR.w - 2 * sx}v${DOOR.h - 2 * sy}h${-(DOOR.w - 2 * sx)}z"/>`;

/** One card drawing per geometry (FRONT_GEOMETRIES), from the style's numbers: a new geometry must add its own. */
const FRONT_ART: Record<FrontGeometryKey, (n: FrontNumbers) => string> = {
  slab: n => {
    const edge = frontChoice(n, 'edge'), width = art(frontNumber(n, 'profileMm'), 5);
    return edge === 'moulded' ? rect(width * .55, 2.5) + rect(width, 1.5) : edge === 'r2' ? rect(.6, 1.2) : edge === 'chamfer' ? rect(.9) : '';
  },
  shaker: n => {
    const sx = art(frontNumber(n, 'stileMm')), sy = art(frontNumber(n, 'railMm'));
    const joints = frontChoice(n, 'build') === 'five-piece'
      ? `<path d="M${DOOR.x + sx} ${DOOR.y}v${sy}M${DOOR.x + DOOR.w - sx} ${DOOR.y}v${sy}M${DOOR.x + sx} ${DOOR.y + DOOR.h}v${-sy}M${DOOR.x + DOOR.w - sx} ${DOOR.y + DOOR.h}v${-sy}" stroke-width=".6"/>` : '';
    return `<g fill="#b5a28a">${frame(sx, sy)}</g>` + (frontChoice(n, 'innerProfile') === 'square' ? '' : frame(sx + .9, sy + .9)) + joints;
  },
  'mock-inframe': n => rect(art(frontNumber(n, 'insetMm'))) + rect(art(frontNumber(n, 'insetMm')) + 1.2),
  grooved: n => {
    // Scale the pitch to a 600 × 900 mm door and cap the count at thumbnail size.
    const across = frontChoice(n, 'direction') === 'vertical', run = across ? DOOR.w : DOOR.h, step = frontNumber(n, 'pitchMm') * (across ? DOOR.w / 600 : DOOR.h / 900);
    const count = Math.max(1, Math.min(11, Math.floor(run / step) - 1)), spacing = run / (count + 1), first = spacing;
    return Array.from({ length: count }, (_, k) => across
      ? `<path d="M${DOOR.x + first + k * spacing} ${DOOR.y}v${DOOR.h}" stroke-width=".6"/>`
      : `<path d="M${DOOR.x} ${DOOR.y + first + k * spacing}h${DOOR.w}" stroke-width=".6"/>`).join('');
  },
  slatted: n => {
    // Show wider shadow gaps and fewer ribs than the fluted preview.
    const across = frontChoice(n, 'direction') === 'vertical', run = across ? DOOR.w : DOOR.h, k = across ? DOOR.w / 600 : DOOR.h / 900;
    const pitch = (frontNumber(n, 'slatWidthMm') + frontNumber(n, 'gapMm')) * k, count = Math.max(1, Math.min(7, Math.floor(run / pitch)));
    return Array.from({ length: count - 1 }, (_, i) => (across ? DOOR.x : DOOR.y) + (i + 1) * run / count).map(at => across
      ? `<path d="M${at} ${DOOR.y}v${DOOR.h}" stroke-width="1.35"/>` : `<path d="M${DOOR.x} ${at}h${DOOR.w}" stroke-width="1.35"/>`).join('');
  },
  louvre: n => {
    const s = art(frontNumber(n, 'frameMm')), y0 = DOOR.y + s, y1 = DOOR.y + DOOR.h - s, count = Math.max(2, Math.floor((y1 - y0) / 2.6));
    return frame(s, s) + Array.from({ length: count - 1 }, (_, i) => `<path d="M${DOOR.x + s} ${y0 + (i + 1) * (y1 - y0) / count}l${DOOR.w - 2 * s} -1" stroke-width=".6"/>`).join('');
  },
  'framed-infill': n => frame(art(frontNumber(n, 'frameMm')), art(frontNumber(n, 'frameMm')))
    + `<path d="M${DOOR.x + 6} ${DOOR.y + 16}l6 -6M${DOOR.x + 8} ${DOOR.y + 26}l8 -8" stroke="#9fb8c8" stroke-width=".8"/>`,
  'aluminium-frame': n => frame(art(frontNumber(n, 'profileWidthMm'), 3), art(frontNumber(n, 'profileWidthMm'), 3))
    + `<path d="M${DOOR.x + 6} ${DOOR.y + 16}l6 -6M${DOOR.x + 8} ${DOOR.y + 26}l8 -8" stroke="#9fb8c8" stroke-width=".8"/>`,
  raised: n => {
    const f = art(frontNumber(n, 'frameMm')), r = Math.min(4, art(frontNumber(n, 'raiseMm'), 4));
    const x0 = DOOR.x + f, x1 = DOOR.x + DOOR.w - f, y0 = DOOR.y + f, y1 = DOOR.y + DOOR.h - f;
    return frame(f, f) + frame(f + r, f + r) + `<path d="M${x0} ${y0}l${r} ${r}M${x1} ${y0}l${-r} ${r}M${x0} ${y1}l${r} ${-r}M${x1} ${y1}l${-r} ${-r}" stroke-width=".6"/>`;
  },
  arched: n => {
    const f = art(frontNumber(n, 'frameMm')), x0 = DOOR.x + f, x1 = DOOR.x + DOOR.w - f, y1 = DOOR.y + DOOR.h - f, peak = DOOR.y + f;
    const rise = Math.min((x1 - x0) / 2, art(frontNumber(n, 'archMm'), 10));
    return `<path fill="#b5a28a" d="M${x0} ${y1}V${peak + rise}Q${(x0 + x1) / 2} ${peak - rise} ${x1} ${peak + rise}V${y1}z"/>`;
  },
  // Its outline is the card's door itself (frontStyleArt reads the geometry's contour).
  rounded: () => '',
  grip: n => {
    const drop = art(frontNumber(n, 'heightMm'), 6), y = frontChoice(n, 'side') === 'bottom' ? DOOR.y + DOOR.h - drop : DOOR.y + drop;
    return `<path d="M${DOOR.x} ${y}h${DOOR.w}" stroke-width="2.2"/>`;
  },
};

/** A style's card: its door seen from the front, drawn from its geometry and numbers, with a handle unless it is its own grip. */
export function frontStyleArt(style: FrontStyleDef): string {
  const detail = FRONT_ART[style.geometry as FrontGeometryKey]?.(style.numbers) ?? '';
  const outline = doorPath(style);
  return `<g transform="translate(-.6 -.2) skewY(-2)"><g transform="translate(1.7 1.4)" fill="#8a765f">${outline}</g>`
    + `<g fill="#d8c6ae">${outline}</g><g stroke="#fff9ee" transform="translate(.45 .48)" opacity=".85">${detail}</g>`
    + `${detail}${styleGrips(style) ? '' : HANDLE}</g>`;
}

/** The card's door: a rectangle, or with the corners its geometry rounds (FrontGeometryDef.contour) as a 600 × 900 mm
 * door would show them, each drawn as its curve (an arc as `A`, a parabola as `Q`). */
function doorPath(style: FrontStyleDef): string {
  const corners = frontGeometry(style.geometry)?.contour?.(style.numbers) ?? [];
  if (!corners.length) return `<path d="M${DOOR.x} ${DOOR.y}h${DOOR.w}v${DOOR.h}H${DOOR.x}z"/>`;
  const scale = DOOR.w / 34, x0 = DOOR.x, x1 = DOOR.x + DOOR.w, y0 = DOOR.y, y1 = DOOR.y + DOOR.h;
  // Corners in the card's frame (y down): the face's '01' (top left) is the card's (x0, y0).
  const at = (key: string) => corners.find(c => c.at === key);
  const leg = (key: string) => Math.min(DOOR.w / 2, (at(key)?.r ?? 0) * scale);
  const turn = (key: string, cx: number, cy: number, ex: number, ey: number) => {
    const c = at(key), r = leg(key);
    return !c || r <= 0 ? `L${cx} ${cy}` : cornerCurve(c.curve).circular ? `A${r} ${r} 0 0 1 ${ex} ${ey}` : `Q${cx} ${cy} ${ex} ${ey}`;
  };
  const tl = leg('01'), tr = leg('11'), br = leg('10'), bl = leg('00');
  return `<path d="M${x0} ${y0 + tl}${turn('01', x0, y0, x0 + tl, y0)}L${x1 - tr} ${y0}${turn('11', x1, y0, x1, y0 + tr)}L${x1} ${y1 - br}${turn('10', x1, y1, x1 - br, y1)}L${x0 + bl} ${y1}${turn('00', x0, y1, x0, y1 - bl)}z"/>`;
}
