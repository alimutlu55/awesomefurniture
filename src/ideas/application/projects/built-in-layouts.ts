import type { RoomTemplateId } from '../../domain/rooms/room-templates';
import type { DesignSpec } from '../../../spec/domain/design-spec';
import layouts from './built-in-layouts.json' with { type: 'json' };

/** Editable DesignSpec data from the FurniDraw board. The starter layout check parses
 * each record against the catalog and opens it through the real room link builder. */
export const BUILT_IN_LAYOUTS: Readonly<Record<RoomTemplateId, DesignSpec>> =
  (layouts satisfies Record<RoomTemplateId, unknown>) as unknown as Record<RoomTemplateId, DesignSpec>;
