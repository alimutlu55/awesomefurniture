import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../spec/domain/design-spec';
import type { Sketch } from '../../design/domain/sketch/sketch';
import { createStudio } from '../../design/domain/studio/studio-templates';
import { STUDIO_DEFAULTS } from '../../design/domain/studio/studio';

/** The size the wardrobe designer page starts at, in centimetres. */
export const WARDROBE_START = { w: 240, h: 240, d: 60 } as const;

/** The room a new design starts in (as the editor's empty design): its clear width along the wardrobe wall, depth and height. */
const ROOM = 'bedroom';
const roomFit = (() => {
  const studio = createStudio(ROOM), at = (id: string) => studio.corners.find(c => c.id === id)!;
  const inside = (k: number) => {
    const wall = studio.walls[k]!, a = at(wall.a), b = at(wall.b);
    return Math.hypot(b.x - a.x, b.z - a.z) - wall.thickness;
  };
  return { clear: inside(0), depth: inside(1), height: studio.walls[0]!.height };
})();
/** Space kept clear beside and above a piece too large for the starting room, so the room drawn round it still fits. */
const ROOM_MARGIN = 40;

/** The room the piece opens in: the editor's starting room, against its wardrobe wall (wall 1); a piece too wide or too
 * tall for it gets a room of the same depth, its door and window, made large enough. */
function roomFor(sketch: Sketch): DesignSpec['room'] {
  if (sketch.w <= roomFit.clear && sketch.h < roomFit.height) return { template: ROOM };
  return {
    width: Math.max(roomFit.clear, sketch.w + ROOM_MARGIN), depth: roomFit.depth, height: Math.max(roomFit.height, sketch.h + ROOM_MARGIN),
    openings: [
      { wall: 2, kind: 'door', ...STUDIO_DEFAULTS.door },
      { wall: 4, kind: 'window', ...STUDIO_DEFAULTS.window },
    ],
  };
}

/** The piece drawn on the page, as the design the editor opens with: the same boards, spaces and doors, standing against
 * the wall of a room as every new design does. */
export function wardrobeSketchSpec(sketch: Sketch): DesignSpec {
  return {
    specVersion: DESIGN_SPEC_VERSION, name: 'My fitted wardrobe', room: roomFor(sketch),
    wardrobes: [{ against: 1, width: sketch.w, height: sketch.h, depth: sketch.d, layout: sketch.root }],
  };
}

export function wardrobePlannerHref(lang: string, spec: DesignSpec): string {
  return '/editor/?' + new URLSearchParams({ lang, edit: 'wardrobe' }) + '#spec=' + encodeURIComponent(JSON.stringify(spec));
}

/** Where Build it in 3D goes: the piece drawn, as a new design, once the person drew or sized it; otherwise someone who
 * has used the editor in this browser goes back to their latest design (a design link always starts a new one), and a
 * newcomer opens the starting piece. Null while the drawing cannot be built. */
export function landingEditorHref(lang: string, sketch: Sketch | null, { returning, changed }: { returning: boolean; changed: boolean }): string | null {
  if (!sketch) return null;
  return returning && !changed ? '/editor/?' + new URLSearchParams({ lang }) : wardrobePlannerHref(lang, wardrobeSketchSpec(sketch));
}
