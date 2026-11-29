import type { AnalyticsEventMap, AnalyticsEventName } from '../../domain/analytics/analytics-events';
import { realizingEvents } from '../../domain/analytics/analytics-events';
import type { EditorScene } from '../projects/editor-scene';
import { furnitureKind } from '../../domain/furniture/furniture';

/**
 * One visit summed up for `editor_session_summary`, from the events the editor already sends: whether the person edited,
 * reached a deep feature, or made something (an export, an image, a share), and which features they used. The retention
 * views (`analytics.visits`, `first_visit_drivers`, `visit_depth`) read it to say which first visits lead to a return.
 */
export type VisitSummary = AnalyticsEventMap['editor_session_summary'];
type Uses = 'used_make' | 'used_auto_design' | 'used_ai_image' | 'used_drawings' | 'used_studio' | 'used_catalog'
  | 'used_library' | 'used_share' | 'used_account';

/** Which event shows a feature was used. A deep feature is one of the first four. */
const USES: Readonly<Partial<Record<AnalyticsEventName, Uses>>> = {
  make_opened: 'used_make', auto_design_opened: 'used_auto_design', ai_image_dialog_opened: 'used_ai_image',
  drawings_opened: 'used_drawings', studio_room_edited: 'used_studio', furniture_piece_added: 'used_catalog',
  design_library_action: 'used_library', design_shared: 'used_share', account_sheet_opened: 'used_account',
};
const DEEP: readonly Uses[] = ['used_make', 'used_auto_design', 'used_ai_image', 'used_drawings'];
const REALIZES = new Set<AnalyticsEventName>(realizingEvents());

/** Height classes for the furniture mix, in centimetres: a chest or sideboard, a dresser or hutch, a wardrobe. */
export const LOW_PIECE_MAX_CM = 110, MID_PIECE_MAX_CM = 180;

export function createVisitTally(visitNumber: number, startedAt: number) {
  const used = new Set<Uses>();
  let edited = false, realized = false, piecesAdded = 0;
  return {
    /** Every event the editor sends passes here first. */
    note(event: AnalyticsEventName) {
      const use = USES[event];
      if (use) used.add(use);
      if (event === 'design_first_work_committed') edited = true;
      if (event === 'furniture_piece_added') piecesAdded++;
      if (REALIZES.has(event)) realized = true;
    },
    /** The visit so far, with the furniture in the design open now. */
    summary(scene: Pick<EditorScene, 'wardrobes'> | null, now: number): VisitSummary {
      const pieces = scene?.wardrobes ?? [];
      const kitchen = pieces.filter(c => furnitureKind(c.state) === 'kitchen'), others = pieces.filter(c => furnitureKind(c.state) !== 'kitchen');
      const has = (use: Uses) => used.has(use);
      const stage = realized ? 'realized' : DEEP.some(has) ? 'explored' : edited || piecesAdded ? 'edited' : 'opened';
      return {
        visit_number: visitNumber, duration_s: Math.max(0, Math.round((now - startedAt) / 1000)), stage,
        edited: edited || piecesAdded > 0, pieces_added: piecesAdded,
        used_make: has('used_make'), used_auto_design: has('used_auto_design'), used_ai_image: has('used_ai_image'),
        used_drawings: has('used_drawings'), used_studio: has('used_studio'), used_catalog: has('used_catalog'),
        used_library: has('used_library'), used_share: has('used_share'), used_account: has('used_account'),
        low_pieces: others.filter(c => c.state.h <= LOW_PIECE_MAX_CM).length,
        mid_pieces: others.filter(c => c.state.h > LOW_PIECE_MAX_CM && c.state.h <= MID_PIECE_MAX_CM).length,
        tall_pieces: others.filter(c => c.state.h > MID_PIECE_MAX_CM).length,
        kitchen_units: kitchen.length, shaped_pieces: others.filter(c => !!c.state.shape).length,
      };
    },
  };
}
export type VisitTally = ReturnType<typeof createVisitTally>;
