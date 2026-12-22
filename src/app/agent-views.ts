import type { SceneReport, WardrobeReport } from '../application/spec/describe-scene';

/**
 * The design drawn for an agent to check by eye: the plan from above and one piece from the front, as SVG, one unit a
 * centimetre. Drawn from the report alone (describe-scene.ts), so every line is a number the report gives and every
 * label the name an action takes (wall 3, corner 5, piece 2, board 1, door "0.1"). A schematic, never the technical
 * drawings a person pays for: no dimensions lines, no sheets.
 */
type Room = NonNullable<SceneReport['room']>;

const n = (value: number) => String(Math.round(value * 10) / 10);
const esc = (text: string | number) => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const INK = '#2b2b2b', SOFT = '#8a8a8a', FILL = '#e9e4da', ACCENT = '#1f5fbf';

/** Half a leg's width as it is drawn, cm: a sign for it, whatever its shape. */
const LEG_HALF = 1.5;

function frame(x0: number, y0: number, x1: number, y1: number, body: readonly string[], title: string): string {
  const w = x1 - x0, h = y1 - y0, wide = Math.min(1000, Math.max(320, Math.round(w * 2)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x0)} ${n(y0)} ${n(w)} ${n(h)}" width="${wide}" height="${Math.round(wide * h / w)}" font-family="sans-serif">`
    + `<title>${esc(title)}</title><rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" fill="#ffffff"/>${body.join('')}</svg>`;
}
const text = (x: number, y: number, size: number, label: string | number, fill = INK, anchor: 'start' | 'middle' | 'end' = 'middle') =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="middle">${esc(label)}</text>`;
/** A box `w` × `d` round (x, z), facing the way `turn` says (0 towards +z, 90 towards +x), its front edge drawn heavy; round
 * it, thin, a top that stands out past its sides and front. */
function standing(x: number, z: number, w: number, d: number, turn: number, label: string, size: number, dashed: boolean, over?: WardrobeReport['topBoard']): string {
  return `<g transform="translate(${n(x)} ${n(z)}) rotate(${n(-turn)})"><rect x="${n(-w / 2)}" y="${n(-d / 2)}" width="${n(w)}" height="${n(d)}" fill="${dashed ? 'none' : FILL}" stroke="${dashed ? SOFT : INK}" `
    + `stroke-width="${dashed ? 1 : 1.5}"${dashed ? ' stroke-dasharray="6 4"' : ''}/><line x1="${n(-w / 2)}" y1="${n(d / 2)}" x2="${n(w / 2)}" y2="${n(d / 2)}" stroke="${dashed ? SOFT : ACCENT}" stroke-width="3"/>`
    + (over ? `<rect x="${n(-over.overallWidth / 2)}" y="${n(-d / 2)}" width="${n(over.overallWidth)}" height="${n(over.overallDepth)}" fill="none" stroke="${INK}" stroke-width=".6"/>` : '') + '</g>'
    + text(x, z, size, label, dashed ? SOFT : INK);
}

/** The plan from above: walls on their centre lines at their thickness, corners, openings, enclosed rooms with their
 * area, and everything that stands in it, each with the number an action names it by. Null without a room. */
export function planSvg(report: SceneReport): string | null {
  const room = report.room;
  if (!room?.corners.length) return null;
  const at = new Map(room.corners.map(c => [c.corner, c]));
  const xs = room.corners.map(c => c.x), zs = room.corners.map(c => c.z), pad = 70;
  const x0 = Math.min(...xs) - pad, z0 = Math.min(...zs) - pad, x1 = Math.max(...xs) + pad, z1 = Math.max(...zs) + pad;
  const size = Math.max(9, Math.min(18, Math.max(x1 - x0, z1 - z0) / 55)), body: string[] = [];
  for (const r of room.rooms) {
    const round = r.corners.map(c => at.get(c)).filter((c): c is Room['corners'][number] => !!c);
    if (round.length) body.push(text(round.reduce((s, c) => s + c.x, 0) / round.length, round.reduce((s, c) => s + c.z, 0) / round.length - size * 1.4, size, `room ${r.room}: ${r.area} m²`, SOFT));
  }
  for (const w of room.walls) {
    const a = at.get(w.from), b = at.get(w.to);
    if (!a || !b) continue;
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / length, uz = (b.z - a.z) / length;
    body.push(`<line x1="${n(a.x)}" y1="${n(a.z)}" x2="${n(b.x)}" y2="${n(b.z)}" stroke="${INK}" stroke-width="${n(w.thickness)}" stroke-linecap="square"/>`);
    for (const o of w.openings) {
      body.push(`<line x1="${n(o.x - ux * o.width / 2)}" y1="${n(o.z - uz * o.width / 2)}" x2="${n(o.x + ux * o.width / 2)}" y2="${n(o.z + uz * o.width / 2)}" stroke="#ffffff" stroke-width="${n(w.thickness + 2)}"/>`,
        `<line x1="${n(o.x - ux * o.width / 2)}" y1="${n(o.z - uz * o.width / 2)}" x2="${n(o.x + ux * o.width / 2)}" y2="${n(o.z + uz * o.width / 2)}" stroke="${ACCENT}" stroke-width="2"/>`,
        text(o.x + uz * (w.thickness + size), o.z - ux * (w.thickness + size), size * .8, `${o.kind} ${o.opening}`, ACCENT));
    }
    // The wall's number stands on its front side: the side `length` and an opening's `from` are measured on.
    const face = w.faces * Math.PI / 180, out = w.thickness / 2 + size, nx = Math.sin(face), nz = Math.cos(face);
    body.push(text((a.x + b.x) / 2 + nx * out, (a.z + b.z) / 2 + nz * out, size, `wall ${w.wall}`, INK, Math.abs(nx) < .5 ? 'middle' : nx > 0 ? 'start' : 'end'));
  }
  for (const c of room.corners) body.push(`<circle cx="${n(c.x)}" cy="${n(c.z)}" r="${n(size * .35)}" fill="#ffffff" stroke="${INK}"/>`, text(c.x - size, c.z - size, size * .8, `c${c.corner}`, SOFT));
  for (const f of room.fixtures) body.push(standing(f.x, f.z, f.width, f.depth, f.turn, `fixture ${f.fixture}`, size * .8, true));
  for (const f of room.furnishings) body.push(standing(f.x, f.z, f.width, f.depth, f.angle, `furnishing ${f.furnishing}`, size * .8, true));
  for (const p of report.wardrobes) body.push(standing(p.x, p.z, p.width, p.depth, p.turn, String(p.wardrobe), size, false, p.topBoard));
  return frame(x0, z0, x1, z1, body, 'Plan from above: x to the right, z down the page. A piece\'s heavy edge is its front.');
}

/** One piece from the front: its outline, bays, loose boards, fittings and doors, each where the report says it is
 * and named as an action names it (a fitting "bay.fitting", a board "b3", a door by its space). */
export function frontSvg(piece: WardrobeReport): string {
  const pad = 20, tall = Math.max(piece.height, ...piece.top.map(p => p[1])), y = (up: number) => tall - up;
  const size = Math.max(5, Math.min(11, Math.max(piece.width, tall) / 30)), t = piece.boardThicknessMm / 10, floor = piece.insideFloor;
  const box = (left: number, bottom: number, w: number, h: number, look: string) => `<rect x="${n(left)}" y="${n(y(bottom + h))}" width="${n(w)}" height="${n(h)}" ${look}/>`;
  // A bay open to the floor has no base under it, and the uprights beside it stand on the room's floor.
  const open = (i: number) => piece.sections[i]?.floor === 'open', gaps = piece.sections.filter((_, i) => open(i));
  const base = [0, ...gaps.flatMap(bay => [bay.left, bay.left + bay.width]), piece.width];
  // On legs in sight the piece's outline starts over them, and each foot stands on the floor.
  const legs = piece.legs, foot = legs?.height ?? 0;
  const body = [...[...new Set(legs?.feet.map(([x]) => x))].map(x => box(x - LEG_HALF, 0, 2 * LEG_HALF, foot, `fill="${FILL}" stroke="${INK}"`)),
    `<polygon points="0,${n(y(foot))} ${piece.top.map(p => `${n(p[0])},${n(y(p[1]))}`).join(' ')} ${n(piece.width)},${n(y(foot))}" fill="#ffffff" stroke="${INK}" stroke-width="1.5"/>`,
    ...base.flatMap((x, i) => i % 2 ? [] : [`<line x1="${n(x)}" y1="${n(y(floor))}" x2="${n(base[i + 1]!)}" y2="${n(y(floor))}" stroke="${SOFT}" stroke-width="${n(t)}"/>`])];
  piece.sections.forEach((bay, i) => {
    if (i) body.push(`<line x1="${n(bay.left - t / 2)}" y1="${n(y(open(i) || open(i - 1) ? 0 : floor))}" x2="${n(bay.left - t / 2)}" y2="${n(y(tall))}" stroke="${SOFT}" stroke-width="${n(t)}"/>`);
    body.push(text(bay.left + bay.width / 2, y(0) + pad / 2, size, `bay ${i + 1}`, SOFT));
    bay.fittings.forEach((f, j) => body.push(box(bay.left + f.left, floor + f.from, f.width, f.height, `fill="${FILL}" stroke="${INK}" stroke-width=".6"`),
      text(bay.left + f.left + f.width / 2, y(floor + f.from + f.height / 2), size, `${i + 1}.${j + 1} ${f.kind}`)));
    // A cable hole: a round one in the back as it is seen, one in the top as wide as it is cut.
    for (const c of bay.cable ?? []) body.push(c.from === undefined
      ? `<line x1="${n(bay.left + c.left - c.across / 2)}" y1="${n(y(tall))}" x2="${n(bay.left + c.left + c.across / 2)}" y2="${n(y(tall))}" stroke="${ACCENT}" stroke-width="${n(t * 1.5)}"/>`
      : `<circle cx="${n(bay.left + c.left)}" cy="${n(y(floor + c.from))}" r="${n(c.across / 2)}" fill="#ffffff" stroke="${ACCENT}" stroke-width="1.2"/>`);
  });
  for (const b of piece.boards) {
    const left = (piece.sections[b.bay - 1]?.left ?? 0) + b.left;
    // A board that stands is named beside it, one that lies above its right end.
    body.push(box(left, floor + b.bottom, b.width, b.height, `fill="${INK}"`), b.kind === 'partition'
      ? text(left + b.width + size, y(floor + b.bottom + b.height / 2), size * .8, `b${b.board}`, SOFT)
      : text(left + b.width - size * 1.2, y(floor + b.bottom + b.height) - size * .7, size * .8, `b${b.board}`, SOFT));
  }
  // Its filler strips, outside its width and over its height, as wide as the gaps they close.
  const { left = 0, right = 0, top = 0 } = piece.strips ?? {}, strip = `fill="${FILL}" stroke="${INK}" stroke-width=".8"`;
  if (left) body.push(box(-left, 0, left, piece.top[0]![1], strip));
  if (right) body.push(box(piece.width, 0, right, piece.top.at(-1)![1], strip));
  if (top) body.push(box(-left, piece.height, left + piece.width + right, top, strip));
  // A top of its own: its thickness, and its ends where they stand out past the sides.
  const own = piece.topBoard;
  if (own) body.push(box((piece.width - own.overallWidth) / 2, piece.height - own.thicknessMm / 10, own.overallWidth, own.thicknessMm / 10, `fill="#ffffff" stroke="${INK}"`));
  for (const d of piece.doors) if (d.leaves) {
    body.push(box(d.from, d.bottom, d.width, d.height, `fill="${ACCENT}" fill-opacity=".07" stroke="${ACCENT}" stroke-width=".8" stroke-dasharray="5 3"`),
      text(d.from + d.width / 2, y(d.bottom + d.height) + size, size * .8, `door ${d.door}${d.leaves > 1 ? ` (${d.leaves} leaves)` : ''}`, ACCENT));
  }
  return frame(-pad, -pad, piece.width + pad, tall + pad, body, `Piece ${piece.wardrobe} from the front. Heights inside it are measured from its inside floor, ${n(floor)} cm up.`);
}
