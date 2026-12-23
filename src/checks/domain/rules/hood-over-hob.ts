import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { holdsHood, hobKindOf } from '../../../design/domain/kitchen/hob-kinds';
import { type HoodUnit, hobUnder, hobsOf, leastHoodGap } from '../../../layout/domain/kitchen/hood-over-hob';
import { centredOver, hasRoomAt, hobFor, hoodWidth, OFF_CENTRE, raisedOver } from '../../../layout/domain/kitchen/hood-places';
import { worktopsOf } from '../../../layout/domain/kitchen/on-worktop';
import type { BuildModel } from '../../../build/domain/build-model';
import { type EngineFinding, type Fix, showPiece } from './engine-rules';

/**
 * A cooker hood and the hob it is for (kitchen/hood-over-hob.ts): one that hangs over none, off the hob's middle, narrower
 * than the hob, or lower over it than that kind of hob allows. Over gas too low is a warning, for the flame; the rest is
 * advice, for the hood catches less of the steam. Each is put right in one tap where the place is free. Part of the
 * clearance pack.
 */

const SAME = .05;
const cm = (value: number) => Math.round(value * 10) / 10;
const mm = (value: number) => ({ value: Math.round(value * 10), unit: 'mm' as const });

export function hoodFindings(studioCtx: StudioContext, model: BuildModel): EngineFinding[] {
  const hoods = model.placed.filter(p => holdsHood(p.design));
  if (!hoods.length) return [];
  const units: HoodUnit[] = model.placed.map(p => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design }));
  const room = { units, studio: model.input.studio }, hobs = hobsOf(studioCtx, units, worktopsOf(studioCtx, units, true));
  return hoods.flatMap((p): EngineFinding[] => {
    const hood = units.find(unit => unit.id === p.id)!, over = hobUnder(hobs, hood), hob = hobFor(room, hobs, hood);
    const about = { pack: 'clearance' as const, piece: p.id, mark: p.mark }, show = showPiece(p.id);
    const centred = (): Fix[] => {
      const pose = hob && centredOver(studioCtx, room, hob, hood);
      if (!pose) return [];
      const place = { x: cm(pose.x), z: cm(pose.z), turn: pose.angle }, higher = Math.abs(pose.y - p.y) > SAME ? { y: cm(pose.y) } : {};
      return [{ label: 'Centre it over the hob', action: { kind: 'over-hob', piece: p.id, place, ...higher } }];
    };
    if (!over) return [{ ...about, id: 'clearance:hood-no-hob:' + p.mark, severity: 'advice', title: `${p.mark}: the hood hangs over no hob`,
      why: 'A hood takes away steam and grease only from the hob right under it.', fixes: [...centred(), show] }];
    const found: EngineFinding[] = [], kind = hobKindOf({ hobKind: over.hob.kind }), least = leastHoodGap(studioCtx, over.hob.kind);
    if (over.gap < least - SAME) {
      const y = raisedOver(studioCtx, room, over.hob, hood);
      found.push({ ...about, id: 'clearance:hood-low:' + p.mark, severity: kind.look === 'burners' ? 'warning' : 'advice',
        title: `${p.mark}: the hood is ${cm(over.gap)} cm over the hob`,
        why: `Over ${kind.label.toLowerCase()} a hood usually hangs ${cm(least)} cm or more above the worktop, so the heat does not harm it and there is room for tall pans. `
          + 'The sheet of the hood you buy gives its own distance: that one counts.',
        measured: mm(over.gap), limit: mm(least), fixes: [...(y === null ? [] : [{ label: 'Raise it', action: { kind: 'hang-at' as const, piece: p.id, y: cm(y) } }]), show] });
    }
    if (Math.abs(over.off) > OFF_CENTRE + SAME) found.push({ ...about, id: 'clearance:hood-off:' + p.mark, severity: 'advice',
      title: `${p.mark}: the hood is ${cm(Math.abs(over.off))} cm off the middle of the hob`,
      why: 'Steam from the far side of the hob goes past a hood that is not over the middle of it.', measured: mm(Math.abs(over.off)), limit: mm(OFF_CENTRE), fixes: [...centred(), show] });
    if (p.design.w < over.hob.width - .5) {
      const w = hoodWidth(studioCtx, p.design, over.hob), [, most] = furnitureModule(p.design).sizes(studioCtx, p.design).w;
      const wider = w > p.design.w + SAME && w <= most! && hasRoomAt(studioCtx, room, { ...hood, state: { ...hood.state, w } });
      found.push({ ...about, id: 'clearance:hood-narrow:' + p.mark, severity: 'advice', title: `${p.mark}: the hood is ${cm(over.hob.width - p.design.w)} cm narrower than the hob`,
        why: 'A hood as wide as the hob, or wider, catches the steam of the outer pans too.', measured: mm(p.design.w), limit: mm(over.hob.width),
        fixes: [...(wider ? [{ label: `Make it ${cm(w)} cm wide`, action: { kind: 'set-size' as const, piece: p.id, axis: 'w' as const, value: w } }] : []), show] });
    }
    return found;
  });
}
