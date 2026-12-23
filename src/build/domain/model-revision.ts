import type { DrawingInput } from '../../furniture/domain/placed-piece';

/** The model revision: a short, stable fingerprint of everything the drawings are made from (FNV-1a, 32 bits). */
export function modelRevision(input: DrawingInput): string {
  const text = JSON.stringify([input.studio ?? null, [...input.pieces].sort((a, b) => a.id - b.id)
    .map(p => [p.id, p.x, p.y, p.z, p.angle, p.design])]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
