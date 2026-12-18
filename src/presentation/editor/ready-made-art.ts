import type { ReadyPlan } from '../../application/commands/ready-made-commands';
import type { SetFootprint } from '../../application/spec/build-spec-sets';

/**
 * A ready-made set's or room's card: its plan seen from above, drawn from where its layout stands each piece (no piece
 * is built). The back wall is at the top; each piece's front is its darker edge, so an L, a U, a galley or an island
 * reads at card size. A room's walls are drawn round it; a wall unit is dashed over what stands under it.
 */
const W = 146, H = 110, MARGIN = 9;

const corners = (p: SetFootprint) => {
  const a = p.turn * Math.PI / 180, u = { x: Math.cos(a), z: -Math.sin(a) }, v = { x: Math.sin(a), z: Math.cos(a) };
  const at = (s: number, t: number) => ({ x: p.x + u.x * s * p.w / 2 + v.x * t * p.d / 2, z: p.z + u.z * s * p.w / 2 + v.z * t * p.d / 2 });
  return { box: [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], front: [at(-1, 1), at(1, 1)] };
};

export function readyPlanArt(plan: ReadyPlan): string {
  const drawn = plan.pieces.map(p => ({ p, ...corners(p) }));
  const points = [...(plan.outline ?? []), ...drawn.flatMap(d => d.box)];
  if (!points.length) return '';
  const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x));
  const minZ = Math.min(...points.map(p => p.z)), maxZ = Math.max(...points.map(p => p.z));
  const scale = Math.min((W - 2 * MARGIN) / Math.max(1, maxX - minX), (H - 2 * MARGIN) / Math.max(1, maxZ - minZ));
  const ox = (W - (maxX - minX) * scale) / 2, oy = (H - (maxZ - minZ) * scale) / 2;
  const xy = (p: { x: number; z: number }) => `${(ox + (p.x - minX) * scale).toFixed(1)},${(oy + (p.z - minZ) * scale).toFixed(1)}`;
  const room = plan.outline ? `<polygon points="${plan.outline.map(xy).join(' ')}" fill="#f4efe6" stroke="#b9ad9a" stroke-width="3" stroke-linejoin="round"/>` : '';
  const order = { floor: 0, top: 1, wall: 2 } as const;
  const pieces = drawn.sort((a, b) => order[a.p.row] - order[b.p.row]).map(({ p, box, front }) => {
    if (p.row === 'wall') return `<polygon points="${box.map(xy).join(' ')}" fill="none" stroke="#8d734f" stroke-width="1" stroke-dasharray="3 2"/>`;
    if (p.row === 'top') return `<polygon points="${box.map(xy).join(' ')}" fill="#9fb3c2" stroke="#6f8796" stroke-width=".8"/>`;
    return `<polygon points="${box.map(xy).join(' ')}" fill="#dcc6a2" stroke="#8d734f" stroke-width="1"/>`
      + `<line x1="${xy(front[0]!).split(',')[0]}" y1="${xy(front[0]!).split(',')[1]}" x2="${xy(front[1]!).split(',')[0]}" y2="${xy(front[1]!).split(',')[1]}" stroke="#6b5537" stroke-width="2.2" stroke-linecap="round"/>`;
  }).join('');
  return `<svg class="product-art ready-plan-art" viewBox="0 0 ${W} ${H}" aria-hidden="true">${room}${pieces}</svg>`;
}
