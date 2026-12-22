import type { Studio, StudioWall, WallFinish } from './studio';
import { PAINT_ID } from './paints/paint-catalogue';

/** The plain colours walls had before the makers' paints; a room saved with one still shows its name. */
export const WALL_PAINTS = [
    { name: 'Warm White', color: '#e2d9cc' }, { name: 'Soft White', color: '#f4f1eb' },
    { name: 'Sage Green', color: '#9da995' }, { name: 'Sand', color: '#d4cabc' },
    { name: 'Stone', color: '#b6b6ae' }, { name: 'Slate Blue', color: '#637380' },
    { name: 'Clay', color: '#c7aaa0' }, { name: 'Charcoal', color: '#45484a' },
] as const;
export const WALL_FINISHES = [
    { id: 'matte', name: 'Matte', roughness: .92, reflection: .35 },
    { id: 'eggshell', name: 'Eggshell', roughness: .65, reflection: .45 },
    { id: 'satin', name: 'Satin', roughness: .35, reflection: .65 },
] as const;
export const wallAppearance = (wall?: Pick<StudioWall, 'color' | 'finish' | 'paint'>) => ({
    color: wall?.color?.toLowerCase() ?? WALL_PAINTS[0].color, finish: wall?.finish ?? 'matte' as WallFinish,
    ...(wall?.paint ? { paint: wall.paint } : {}),
} as { color: string; finish: WallFinish; paint?: string });

/** Appearance edits (paint, the skirting board) and a wall's three measured widths cannot introduce collisions or require
 * furniture to follow a new ceiling. */
export function sameStudioStructure(before: Studio | undefined, after: Studio | undefined): boolean {
    const structure = (room: Studio | undefined) => room && ({ ...room, skirting: undefined,
        walls: room.walls.map(({ color: _color, finish: _finish, paint: _paint, widths: _widths, ...wall }) => wall) });
    return JSON.stringify(structure(before)) === JSON.stringify(structure(after));
}

/** A maker's paint is its colour and its id together; a plain colour on its own clears the paint it replaces. */
export type WallPaint = { color?: string; paint?: string; finish?: WallFinish };

/** Paint changes never change room geometry. One scope can cover the selected wall or every wall. */
export function paintWalls(studio: Studio, id: string, paint: WallPaint, all = false): Studio | null {
    if (!studio.walls.some(w => w.id === id)) return null;
    if (paint.color !== undefined && !/^#[0-9a-f]{6}$/i.test(paint.color)) return null;
    if (paint.paint !== undefined && (paint.color === undefined || !PAINT_ID.test(paint.paint))) return null;
    if (paint.finish !== undefined && !WALL_FINISHES.some(f => f.id === paint.finish)) return null;
    let changed = false;
    const walls = studio.walls.map(w => {
        if (!all && w.id !== id) return w;
        const before = wallAppearance(w);
        const next = { color: (paint.color ?? before.color).toLowerCase(), finish: paint.finish ?? before.finish,
            paint: paint.color !== undefined ? paint.paint : before.paint };
        if (before.color === next.color && before.finish === next.finish && before.paint === next.paint) return w;
        changed = true;
        const { paint: _old, ...rest } = w;
        return { ...rest, ...(paint.color !== undefined ? { color: next.color } : {}),
            ...(paint.finish !== undefined ? { finish: next.finish } : {}), ...(next.paint ? { paint: next.paint } : {}) };
    });
    return changed ? { ...studio, walls } : null;
}
