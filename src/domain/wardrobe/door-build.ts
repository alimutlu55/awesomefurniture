import { derivingOnce } from '../drawings/derive-once';
import { placedOnce } from '../drawings/room-pieces';
import { leafSize } from '../drawings/manufacturing-rules/leaf-size';
import { hardwareThickness } from '../drawings/manufacturing-rules/hardware-thickness';
import { frontClash } from '../drawings/manufacturing-rules/front-clash';
import { hangingDepth } from '../drawings/manufacturing-rules/hanging-depth';
import { sliding } from '../drawings/manufacturing-rules/sliding';
import { doorHeld } from '../drawings/manufacturing-rules/door-held';
import { hingeDrawer } from '../drawings/manufacturing-rules/hinge-drawer';
import { doorCover } from '../drawings/manufacturing-rules/door-cover';
import { roundedParts } from '../drawings/manufacturing-rules/rounded-parts';
import { makePlacedPiece } from '../make/make-parts';
import { verifyPiece } from '../make/make-verify';
import type { EditorDesign } from './editor-design';

import type { StudioContext } from '../catalog/studio-context';
/** Prove the proposed piece with its actual boards, hinges and pull-outs. Room
 * clearances and independent issues like shelf span belong to Design check. */
export function doorBuildProblem(studioCtx: StudioContext, design: EditorDesign): string | undefined {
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
