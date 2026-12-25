import { Vector3 } from 'three';
import { PAX_CHAPTERS, PAX_KITS, PAX_MANUAL, paxDetail, paxKitFor, paxLayout, paxState } from '../../../build/domain/pax-assembly';
import { playhead, type Timeline } from '../../../build/domain/make-timeline';
import type { MakePiece } from '../../../build/domain/make-parts';
import type { DirectorCamera } from './make-director';

/** The guide for a purchased PAX kit: for a wardrobe the size of one, or with sliding doors; nothing for any other piece. */
export function paxKitPicker({ size, sliding, piece }: MakePiece) {
  const fits = paxKitFor(size), shown = fits < 0 ? PAX_KITS.length - 1 : fits;
  if (piece.design.product || (fits < 0 && !sliding)) return '';
  return '<label class="make-pax-size"><span>PAX sliding door kit</span><select data-pax-size aria-label="PAX kit size">'
    + PAX_KITS.map((kit, i) => `<option value="${i}"${i === shown ? ' selected' : ''}>${kit.width} × ${kit.height} cm</option>`).join('')
    + '</select></label><button type="button" class="make-studio-shortcut" data-pax-assembly><span class="make-studio-symbol">▷</span>'
    + '<span><b>Install PAX sliding doors</b><small>Assembly guide for a purchased PAX kit</small></span><span>›</span></button>';
}

export function paxReference(piece: MakePiece, variant: number): MakePiece | null {
  const kit = PAX_KITS[variant];
  if (!kit) return null;
  const pax = paxLayout(kit), size = { w: kit.width, h: kit.height, d: pax.depth };
  return { ...piece, pax, size, sliding: undefined, parts: [], boards: [], holes: [], grooves: [], fittings: [], buy: [], findings: [], motions: [], opens: [], drawers: [],
    sequence: { stages: [], stage: [], rank: [] }, joints: [],
    steps: PAX_CHAPTERS.map((_, n) => ({ n: n + 1, stage: 'inside', boards: [], fittings: [], items: [] })) };
}

export function paxOverview(pax: NonNullable<MakePiece['pax']>) {
  const { width, height, ceiling } = pax.kit;
  return `<h3>Before you start</h3><p>Use a ${width} × ${height} cm PAX rail and frame kit, two equal-width compatible PAX wardrobe frames and two compatible four-panel packs. `
    + `Allow at least ${ceiling} cm of ceiling height and work with a second person. Bring a level, a protected mat, a step ladder, screwdrivers and the supplied hex key.</p>`
    + '<p>Use the fasteners and factory holes shown in the manual. The 3D view illustrates the installation sequence.</p>'
    + `<a href="${PAX_MANUAL}" target="_blank" rel="noopener noreferrer">IKEA assembly instructions</a>`;
}

export function paxGuidance(chapter: number) {
  const step = PAX_CHAPTERS[chapter]!;
  return `<div class="as-section-title"><b>${step.title}</b></div><p>${step.instruction}</p>`
    + `<a href="${PAX_MANUAL}#page=${step.pages.split('–')[0]}" target="_blank" rel="noopener noreferrer">IKEA instructions · pages ${step.pages}</a>`;
}

export function paxShots(camera: DirectorCamera, pax: NonNullable<MakePiece['pax']>,
  timeline: Timeline, toWorld: (p: Vector3) => Vector3, angle: number) {
  const { width: w, height: h } = pax.kit, depth = pax.depth;
  const fit = (az: number, el: number, p: Vector3, w: number, h: number, d: number) => {
    const { x, y, z } = toWorld(p);
    return camera.fittedCamera(angle + az, el, 1.08, { x, y, z, w, h, d });
  };
  const full = fit(.52, .23, new Vector3(0, h / 2, 1), w, h, depth + 12);
  const shots = PAX_CHAPTERS.map((step, k) => {
    const detail = paxDetail(pax, k);
    if (detail) return fit(.34, step.id === 'lower-rail' ? .59 : .34, new Vector3(...detail), w + 6, 25, 30);
    if (step.id.endsWith('-frame')) return fit(.22, 1.26,
      new Vector3(step.id === 'inner-frame' ? pax.frameWidth * .6 : -pax.frameWidth * .6, 0, depth / 2 + pax.frameHeight / 2 + 32),
      pax.frameWidth + 26, 12, pax.frameHeight + 20);
    if (step.id.endsWith('-panels')) return fit(.49, .19,
      new Vector3(pax.leaves[step.id === 'outer-panels' ? 1 : 0].x, h / 2, depth / 2 + 12), pax.frameWidth + 12, h, 40);
    return full;
  });
  return (time: number) => {
    const ph = playhead(timeline, time), current = shots[ph.step]!;
    const start = timeline.steps[ph.step]!.start;
    const previous = shots[ph.step - 1] ?? full;
    const progress = Math.max(0, Math.min(1, (time - start) / .75));
    const chapter = PAX_CHAPTERS[ph.step]!;
    if (chapter.id.endsWith('-lock')) {
      const door = paxState(pax, ph.step, ph.place).leaves[chapter.id === 'inner-lock' ? 0 : 1]!;
      const near = fit(.43, .32, new Vector3(door.x, pax.railBottom + 6, depth / 2 + 5), pax.frameWidth + 26, 34, 24);
      return camera.cameraSample(previous, near, progress);
    }
    if (chapter.id.endsWith('-hang')) {
      const door = paxState(pax, ph.step, ph.place).leaves[chapter.id === 'inner-hang' ? 0 : 1]!;
      const sweep = fit(.45, .58, new Vector3(door.x, h * .45, depth / 2 + pax.frameHeight / 3), w, h, pax.frameHeight * .74);
      const approach = Math.min(1, ph.place / .48);
      const handoff = camera.cameraSample(sweep, current, approach);
      const axle = fit(.45, .32, new Vector3(door.x, pax.railTop - 1, door.z), pax.frameWidth + 18, 24, 21);
      const closeUp = Math.max(0, Math.min(1, (ph.place - .47) / .16, (.99 - ph.place) / .15));
      return camera.cameraSample(previous, camera.cameraSample(handoff, axle, closeUp), progress);
    }
    return camera.cameraSample(previous, current, progress);
  };
}
