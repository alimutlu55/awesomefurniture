import type { TargetZone } from '../../src/design/domain/wardrobe/material-choices';
import { PLATFORM_CATALOG, PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { createBoardFinishes } from '../../src/furniture/application/commands/board-finish-command';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { param } from '../../src/furniture/domain/construction/parameters';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { boardFinishZones, decorAllowedOnPiece, materialZoneFields } from '../../src/catalogue/domain/materials/configured-materials';
const { resolveCabinetBoardDecor } = createBoardFinishes({ studioCtx: PLATFORM_STUDIO });

/**
 * B77 on the public app (no business installed): every offered platform material, in every zone it is made for, on every
 * new design of each kind (and each with hinged doors over drawers, where the runner narrows the fronts), gives the same
 * result with the business's check as with none. The public app's limit is the piece's own range, which only the stock
 * selection refuses.
 */
const catalog = studioContext(PLATFORM_CATALOG);
const NONE = { refusal: () => undefined };
const ZONES = Object.keys(materialZoneFields) as TargetZone[];
const withDrawers = (design: EditorState) => ({ ...design, doors: 'hinged', n: 2, secs: [[{ k: 'drawer', h: 20 }], [], [], [], [], []] }) as EditorState;
const designs = FURNITURE.flatMap(module => (module.newDesigns(PLATFORM_STUDIO) as EditorState[]).slice(0, 1)).flatMap(design => [design, withDrawers(design)]);

/** The walk over one part in `of` of the new designs: each part runs in a file of its own, side by side. */
export function walkMaterialLimits(part: number, of: number) {
  let walked = 0, taken = 0, beyondPiece = 0;
  for (const design of designs.filter((_, i) => i % of === part)) for (const zone of ZONES) for (const { item } of catalog.offered('materials')) {
    if (!item.allowedZones.includes(zone)) continue;
    const label = `${design.unit ?? design.piecePreset ?? design.product ?? 'wardrobe'} ${zone} ${item.id}`;
    const checked = resolveCabinetBoardDecor(design, zone, item.id, catalog, catalog.limits);
    assert.deepEqual(checked, resolveCabinetBoardDecor(design, zone, item.id, catalog, NONE), label);
    // A zone the piece has no board for (a filler's drawers), or glass on a single board, is never offered for it.
    if (!boardFinishZones(design).includes(zone) || !decorAllowedOnPiece(design, zone, item)) { assert.ok(!checked.ok, label); continue; }
    walked++;
    if (!checked.ok) continue;
    taken++;
    // A glass front over drawers is thinner than the runner holds: taken today, and still taken (B69's piece check
    // would refuse it, so only the business's own refusal counts).
    if (zone === 'fronts' && catalog.limits.refusal(PLATFORM_STUDIO, 'frontThickness', checked.state, param(PLATFORM_STUDIO, checked.state, 'frontThickness'))) beyondPiece++;
  }
  assert.ok(walked > 500 / of, String(walked));
  assert.ok(taken > 0.9 * walked, `${taken} of ${walked}`);
  assert.ok(beyondPiece > 0, 'the walk reaches a choice outside the piece\'s own range');
}
