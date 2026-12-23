import type { DesignSpec, SpecProblem } from '../../domain/spec/design-spec';
import { STUDIO_DEFAULTS, wallFace } from '../../domain/studio/studio';
import type { Studio, StudioWall } from '../../domain/studio/studio';
import { drawPlan, wallAt } from '../../domain/studio/studio-draw';
import { addOpening, setDoorOperation, setOpeningSize, setWallSize } from '../../domain/studio/studio-edit';
import { createStudio, rectangleStudio, studioTemplate } from '../../domain/studio/studio-templates';
import { studioProblems } from '../../domain/studio/studio-validation';
import { newWallClash } from '../../domain/studio/wall-solids';
import type { SpecOffer } from './build-from-spec';
import { wallId } from './spec-room-piece-checks';

/** The room from its spec: a built-in one or a rectangle, its wall height and thickness, then its openings. */
export function buildRoom(offer: Pick<SpecOffer, 'studioCtx'>, spec: DesignSpec, problems: SpecProblem[]): Studio | null {
  const { studioCtx } = offer;
  const r = spec.room!;
  let room: Studio;
  if (r.template !== undefined) {
    if (!studioTemplate(r.template) || r.template === 'custom') { problems.push({ path: 'room.template', message: `There is no built-in room "${r.template}".` }); return null; }
    room = createStudio(r.template as never);
  } else if (r.width !== undefined && r.depth !== undefined) {
    room = rectangleStudio(r.width, r.depth);
  } else if (r.outline?.length || r.walls?.length) {
    // A plan drawn by its measurements: every wall from point to point, with its own size where given.
    const point = (p: readonly [number, number]) => ({ x: p[0], z: p[1] });
    const drawn = drawPlan(studioCtx, r.outline?.map(point), (r.walls ?? []).map(w => ({ ...w, from: point(w.from), to: point(w.to) })),
      { thickness: r.thickness ?? STUDIO_DEFAULTS.thickness, height: r.height ?? STUDIO_DEFAULTS.height }, next => studioProblems(studioCtx, next)[0] ?? newWallClash(undefined, next));
    if (drawn.refused) { problems.push({ path: `room.${drawn.refused.list}[${drawn.refused.index}]`, message: drawn.refused.reason }); return null; }
    return withOpenings(offer, drawn.studio, r.openings, problems);
  } else {
    problems.push({ path: 'room', message: 'A room needs a "template", a "width" and a "depth", or its walls drawn ("outline", "walls").' });
    return null;
  }
  const size: Partial<Pick<StudioWall, 'height' | 'thickness'>> = { ...(r.height !== undefined ? { height: r.height } : {}), ...(r.thickness !== undefined ? { thickness: r.thickness } : {}) };
  if (Object.keys(size).length) for (const w of room.walls) room = setWallSize(studioCtx, room, w.id, size) ?? room;
  const clash = newWallClash(undefined, room), wrong = [...studioProblems(studioCtx, room), ...(clash ? [clash] : [])];
  if (wrong.length) { problems.push({ path: 'room', message: wrong[0]! }); return null; }
  return withOpenings(offer, room, r.openings, problems);
}

/** The room with a spec's doors and windows added, each checked as it goes in; a problem leaves it out. */
export function withOpenings(offer: Pick<SpecOffer, 'studioCtx'>, room: Studio, openings: NonNullable<DesignSpec['room']>['openings'], problems: SpecProblem[]): Studio {
  const { studioCtx } = offer;
  openings?.forEach((o, k) => {
    // By its wall and how far along it, or by where its middle is on the plan (`at`): the wall under that point.
    const path = `room.openings[${k}]`, under = o.at ? wallAt(room, { x: o.at[0], z: o.at[1] }) : null, wall = under?.wall ?? (o.at ? undefined : room.walls.find(w => w.id === wallId(o.wall!)));
    if (o.at && o.wall !== undefined) return problems.push({ path: path + '.at', message: 'An opening goes on a wall by number ("wall", "from") or at a point of the plan ("at"): give one.' });
    if (o.at && !wall) return problems.push({ path: path + '.at', message: `No wall runs through [${o.at.join(', ')}]: give a point on a wall, as view_design gives each wall's corners.` });
    if (!wall) return problems.push({ path: path + '.wall', message: `The room has no wall ${String(o.wall)}; its walls are ${room.walls.map(w => w.id.slice(1)).join(', ')}.` });
    let next = addOpening(studioCtx, room, wall.id, o.kind);
    if (!next) return problems.push({ path, message: `Wall ${wall.id.slice(1)} has no room for a ${o.kind} there.` });
    const added = next.openings.at(-1)!, d = STUDIO_DEFAULTS[o.kind], width = o.width ?? d.width;
    next = setOpeningSize(studioCtx, next, added.id, { width, height: o.height ?? d.height, sill: o.sill ?? d.sill }) ?? next;
    if (o.kind === 'door' && (o.hinge || o.swing)) next = setDoorOperation(studioCtx, next, added.id, { hinge: o.hinge, swing: o.swing }) ?? next;
    if (o.from !== undefined || under) {
      const face = wallFace(next, wall)!, offset = under ? under.along : face.start + o.from! + width / 2;
      next = { ...next, openings: next.openings.map(x => x.id === added.id ? { ...x, offset: Math.round(offset * 10) / 10 } : x) };
    }
    const wrong = studioProblems(studioCtx, next);
    if (wrong.length) return problems.push({ path, message: wrong[0]! });
    room = next;
  });
  return room;
}
