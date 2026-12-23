import { derivingOnce } from '../../kit/domain/drawings/derive-once';
import { placedOnce } from '../../layout/domain/room-pieces';
import { leafSize } from '../../checks/domain/drawings/manufacturing-rules/leaf-size';
import { hardwareThickness } from '../../checks/domain/drawings/manufacturing-rules/hardware-thickness';
import { frontClash } from '../../checks/domain/drawings/manufacturing-rules/front-clash';
import { hangingDepth } from '../../checks/domain/drawings/manufacturing-rules/hanging-depth';
import { sliding } from '../../checks/domain/drawings/manufacturing-rules/sliding';
import { doorHeld } from '../../checks/domain/drawings/manufacturing-rules/door-held';
import { hingeDrawer } from '../../checks/domain/drawings/manufacturing-rules/hinge-drawer';
import { doorCover } from '../../checks/domain/drawings/manufacturing-rules/door-cover';
import { roundedParts } from '../../checks/domain/drawings/manufacturing-rules/rounded-parts';
import { makePlacedPiece } from '../../build/domain/make-parts';
import { verifyPiece } from '../../build/domain/make-verify';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** The last pieces proved, by all that is in them: the same doors are asked about over and over (each layout as it is
 * offered, drawn and chosen), and proving a piece takes all of Make. Kept by content, so an edit is never answered from before it. */
const PROVED = 24;
/** What is picked in the editor is on its design too, and builds nothing: the same piece is the same whatever is picked. */
const NOTHING_PICKED = { sel: undefined, item: undefined, divider: undefined, space: undefined };
const proved = new WeakMap<StudioContext, Map<string, string | undefined>>();

/** Prove the proposed piece with its actual boards, hinges and pull-outs. Room
 * clearances and independent issues like shelf span belong to Design check. */
export function doorBuildProblem(studioCtx: StudioContext, design: EditorDesign): string | undefined {
    const known = proved.get(studioCtx) ?? new Map<string, string | undefined>(), key = JSON.stringify({ ...design, ...NOTHING_PICKED });
    proved.set(studioCtx, known);
    if (!known.has(key)) {
        known.set(key, prove(studioCtx, design));
        if (known.size > PROVED) known.delete(known.keys().next().value!);
    }
    return known.get(key);
}

function prove(studioCtx: StudioContext, design: EditorDesign): string | undefined {
    return derivingOnce(() => {
        const input = { pieces: [{ id: 1, name: 'Cabinet', x: 0, y: 0, z: 0, angle: 0, design }] };
        const pieces = placedOnce(studioCtx, input), made = pieces[0] && makePlacedPiece(studioCtx, pieces[0], pieces);
        if (!made) return 'This piece cannot be built.';
        const defect = verifyPiece(studioCtx, made)[0];
        if (defect) return defect.what;
        for (const rule of [leafSize, hardwareThickness, frontClash, doorHeld, hingeDrawer, doorCover, roundedParts, hangingDepth, sliding]) {
            const issue = rule(studioCtx, input, pieces)[0];
            if (issue) return issue.message;
        }
        return undefined;
    });
}
