import { outlineRoom, type RoomOutline } from '../practice/read-room';
import type { BuildModel } from '../../../build/domain/build-model';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The room of a build model as the planning rules read it, read once for every pack that asks. */
const read = new WeakMap<BuildModel, RoomOutline>();
export function roomOutline(studioCtx: StudioContext, model: BuildModel): RoomOutline {
  const known = read.get(model);
  if (known) return known;
  const room = outlineRoom(studioCtx, model.input);
  read.set(model, room);
  return room;
}
