import type { ItemKind } from '../../../design/domain/wardrobe/wardrobe';
import { MODS } from '../../domain/wardrobe/catalog.js';
import { fitting } from '../../../design/domain/wardrobe/fittings';

/** What stops a fitting going in, as the wardrobe rules' fitShortfall gives it (cm). */
export type FitShortfall = { what: 'off' | 'width' | 'wide' | 'depth' | 'height' | 'limits'; need: number; have: number }
    /** Between two of the widths it is made in: up to `need`, or from `to`. */
    | { what: 'between'; need: number; to: number; have: number } | null;

const cm = (v: number) => Math.round(v * 10) / 10 + ' cm';

/** One short line saying why fitting `k` cannot go in, named as the Add item menu names it. */
export function fitRefusal(k: ItemKind, why: FitShortfall, where = 'this space'): string {
    const name = fitting(k)?.menu?.label ?? MODS[k].n;
    if (!why) return name + ' does not fit ' + where;
    switch (why.what) {
        case 'off': return name + ' is switched off for this wardrobe';
        case 'wide': return name + ' fits spaces up to ' + cm(why.need) + ' wide; ' + where + ' is ' + cm(why.have);
        case 'between': return name + ' fits spaces up to ' + cm(why.need) + ' wide, or from ' + cm(why.to) + '; ' + where + ' is ' + cm(why.have);
        case 'limits': return name + ' needs ' + cm(why.need) + ', more than this piece\'s highest, ' + cm(why.have);
        case 'depth': return name + ' needs ' + cm(why.need) + ' of depth; this wardrobe is ' + cm(why.have);
        default: return name + ' needs ' + cm(why.need) + ' of ' + why.what + '; ' + where + ' is ' + cm(why.have);
    }
}
