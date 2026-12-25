import { createProductPage } from '../../kit/presentation/product-page';
import type { createStudioPanel } from './studio-panel';

export interface RoomPagePorts {
  readonly document: Document;
  /** What a room is made of and what goes in it; a press of a card is theirs. */
  readonly parts: Pick<ReturnType<typeof createStudioPanel>, 'groups'>;
}

/** Add beside the room itself: everything that goes in a room, or with a wall chosen what goes on that wall. */
export function createRoomPage({ document, parts }: RoomPagePorts) {
  const page = createProductPage({ document, id: 'room-filter', search: 'Search doors, walls, lights…' });
  return { host: page.host, start: page.start, render() { page.show(parts.groups()); } };
}
