/** The Shoe pull-out's Add item card: an open tray on its runner, a low board lip at the front, two pairs of shoes
 * in it, drawn in the cards' own projection (the drawer card's corner, width and depth, scaled to fill the card). */
type Point = readonly [number, number];
type Look = { top: string; side: string; toe: string; sole: string; lace: string };
const K = 1.27, B: Point = [10, 62], W: Point = [73 * K, -18 * K], D: Point = [29 * K, 16 * K];
const at = (u: number, v: number, z: number): Point => [B[0] + u * W[0] + v * D[0], B[1] + u * W[1] + v * D[1] - z * K];
const n = (x: number) => Math.round(x * 10) / 10;
const shape = (pts: readonly Point[]) => 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L') + 'Z';
const face = (...pts: readonly [number, number, number][]) => shape(pts.map(p => at(...p)));
const line = ([a, b]: readonly Point[], style: string) => `<path d="M${n(a![0])} ${n(a![1])}L${n(b![0])} ${n(b![1])}" ${style}/>`;

// A shoe along the tray's depth, heel at the back: its half width and height at each step from heel (0) to toe (1).
const STEPS = [0, .06, .14, .25, .38, .5, .62, .72, .8, .87, .93, .97, 1];
const half = (s: number) => s < .08 ? .7 + s * 3.5 : s > .9 ? .95 * Math.sqrt((1 - s) / .1) : s < .5 ? .88 + (s - .08) * .1 : .92 + Math.sin((s - .5) / .4 * Math.PI) * .08;
const high = (s: number) => s < .28 ? 9 : s < .5 ? 9 - (s - .28) / .22 * 3.6 : s < .9 ? 5.4 - (s - .5) / .4 * 2 : 3.4 - (s - .9) / .1 * 1.6;
function shoe(u: number, look: Look): string {
  const v = (s: number) => .1 + s * .8, w = .068;
  const edge = (side: -1 | 1, s: number, z: number, of = 1) => at(u + side * half(s) * w * of, v(s), z);
  const round = (steps: readonly number[], z: (s: number) => number, of = 1) => shape([...steps.map(s => edge(-1, s, z(s), of)), ...[...steps].reverse().map(s => edge(1, s, z(s), of))]);
  const back = [...STEPS].reverse(), toe = STEPS.filter(s => s >= .8);
  const wall = (z: (s: number) => number) => shape([...STEPS.map(s => edge(-1, s, 0)), ...back.map(s => edge(-1, s, z(s)))]);
  const laces = [.36, .43, .5].map(s => line([edge(-1, s, high(s) + .1, .45), edge(1, s, high(s) + .1, .45)], `stroke="${look.lace}" stroke-width=".9" stroke-linecap="round"`)).join('');
  return `<path d="${wall(high)}" fill="${look.side}"/><path d="${wall(() => 1.6)}" fill="${look.sole}"/><path d="${round(STEPS, high)}" fill="${look.top}"/>`
    + `<path d="${round(toe, high)}" fill="${look.toe}"/><path d="${round([.05, .12, .2, .27], s => high(s) + .2, .6)}" fill="#2b241e" fill-opacity=".75"/>${laces}`;
}
const SNEAKER: Look = { top: '#56677a', side: '#435262', toe: '#64768a', sole: '#ebe7de', lace: '#ebe7de' };
const LEATHER: Look = { top: '#8a6a4b', side: '#6b5039', toe: '#9a7a59', sole: '#3e2f23', lace: '#5a432f' };

/** The card's drawing, inside its 146 × 110 viewBox. */
export function shoeTrayArt(): string {
  const lip = 4.5, base = 2.2, t = .025;
  const shoes = ([[.71, LEATHER], [.29, SNEAKER]] as const).map(([u, look]) => shoe(u + .09, look) + shoe(u - .09, look)).join('');
  return `<path d="${face([0, 0, lip], [1, 0, lip], [1, 1, lip], [0, 1, lip])}" fill="#c2a479"/>`
    + `<path d="${face([t, t * 2, 0], [1 - t, t * 2, 0], [1 - t, 1 - t * 2, 0], [t, 1 - t * 2, 0])}" fill="#8c7051"/>`
    + `<path d="${face([t, t * 2, 0], [1 - t, t * 2, 0], [1 - t, t * 2, lip], [t, t * 2, lip])}" fill="#a48660"/>`
    + `<path d="${face([1 - t, t * 2, 0], [1 - t, 1 - t * 2, 0], [1 - t, 1 - t * 2, lip], [1 - t, t * 2, lip])}" fill="#9a7d58"/>` + shoes
    + `<path d="${face([0, 0, -base], [0, 1, -base], [0, 1, lip], [0, 0, lip])}" fill="#ba9869"/>`
    + `<path d="${face([0, 1, -base], [1, 1, -base], [1, 1, lip], [0, 1, lip])}" fill="#d8b98a"/>`
    + `<path d="${face([0, 1 - t * 2, lip], [1, 1 - t * 2, lip], [1, 1, lip], [0, 1, lip])}" fill="#e6cda3"/>`
    + `<path d="${face([0, 0, lip], [t, 0, lip], [t, 1, lip], [0, 1, lip])}" fill="#e0c497"/>`
    + line([at(.01, .05, -base - 1.4), at(.01, .93, -base - 1.4)], 'stroke="#9a9c95" stroke-width="2.2" stroke-linecap="round"');
}
