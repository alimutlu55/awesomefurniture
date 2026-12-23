import type { SkirtingStretch } from '../../room/domain/skirting';

/** Work in the room before the piece goes in. */
export interface PlanBefore { readonly title: string; readonly text: string }

/** Taking the skirting board off where the piece stands: how much of it, at each side of the piece. */
export function skirtingOff(stretches: readonly SkirtingStretch[]): PlanBefore[] {
  const lengths = new Map<string, number>();
  for (const s of stretches) {
    const at = s.side === 'back' ? 'behind it' : s.side ? `at its ${s.side} end` : 'at the wall it reaches';
    lengths.set(at, (lengths.get(at) ?? 0) + s.to - s.from);
  }
  const off = [...lengths].map(([at, length]) => `${Math.round(length * 10)} mm ${at}`);
  return off.length ? [{ title: 'Take the skirting board off', text: `Before the piece goes in, take the skirting board off the wall where it will stand: ${off.join(' and ')}. `
    + 'Cut what stays level with the edges of the piece, so it ends against them.' }] : [];
}
