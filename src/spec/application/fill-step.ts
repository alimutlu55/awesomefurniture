import { unitAxes } from '../../basics/domain/geometry/turned';
import type { EditorState } from '../../editing/application/projects/editor-scene';
import { keepIn, type KeepPlace } from '../domain/keep-in';
import { hangsOnWall } from '../../design/domain/furniture/piece-stand';
import { cornerCabinetWidths } from '../../furniture/domain/kitchen/corner-widths';
import { kitchenAlong } from '../../furniture/domain/kitchen/kitchen-runs';
import { isFixture, kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { pinsRefusal } from '../../furniture/domain/interior/shelf-hold';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoors } from '../../furniture/domain/wardrobe/door-layout';
import { leafKey } from '../../furniture/domain/wardrobe/front-styles';
import { interiorFloorOf } from '../../furniture/domain/wardrobe/carcass';
import { KEPT_PURPOSES, purposeDef, type Purpose } from '../../design/domain/wardrobe/purposes';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import { placeFitting, placeShelf, setThickness } from './block-steps';
import type { PieceContext, SpecStepDef, StepOffer } from './spec-step-types';

/**
 * `fill`: an empty bay fitted out for what it keeps, as a designer does it in one move. What goes in is keepIn's
 * (spec/domain/keep-in.ts), read from the piece where it stands; each fitting and shelf is then added by the same
 * code as `place-fitting` and `place-shelf`, so it is refused where they are.
 */
const refuse = (message: string): never => { throw new Error(message); };
const rulesOf = (offer: StepOffer, design: EditorState) => createWardrobeGeometry(offer.studioCtx, () => design);
const holds = (design: EditorState, bay: number) => design.secs[bay]?.length || design.dividers?.some(d => d.i === bay)
  ? `Bay ${bay + 1} holds something already: take it out first (clear-bay), or add to it (place-fitting, place-shelf).` : null;

/** Whether a sink is set in the worktop over the cabinet. */
function underSink({ scene, cabinet }: Pick<PieceContext, 'scene' | 'cabinet'>): boolean {
  const { u } = unitAxes(cabinet.angle), along = (c: EditorCabinet) => c.x * u.x + c.z * u.z;
  return (kitchenAlong(scene.wardrobes, cabinet) as EditorCabinet[]).some(c => kitchenUnit(c.state.unit).fixture === 'sink'
    && c.y > cabinet.y + cabinet.state.h / 2 && Math.abs(along(c) - along(cabinet)) < (c.state.w + cabinet.state.w) / 2 - .5);
}
/** The bay as keepIn takes it; without the piece's room, as if it stood alone. */
function placeOf(design: EditorState, offer: StepOffer, bay: number, piece?: PieceContext): KeepPlace {
  const { studioCtx } = offer;
  const rules = rulesOf(offer, design);
  return { width: rules.widths()[bay]!, height: rules.ih(bay), floor: (piece?.cabinet.y ?? 0) + interiorFloorOf(studioCtx, design), hung: hangsOnWall(design), offers: offer.offersFitting,
    behindRow: !!piece && cornerCabinetWidths(studioCtx, piece.cabinet, piece.scene.wardrobes).some(s => s.covered) };
}
/** What cannot be kept in the bay, each with why. */
const refused = (design: EditorState, offer: StepOffer, bay: number) => {
  return Object.fromEntries(KEPT_PURPOSES.flatMap(key => { const plan = keepIn(offer.studioCtx, design, bay, key, placeOf(design, offer, bay)); return 'refused' in plan ? [[key, plan.refused]] : []; }));
};

export const FILL_STEP: SpecStepDef = {
  key: 'fill', does: 'Fits an empty bay out for what it keeps, in one go: drawers, shelves or a pull-out, at the heights that suit it, up to the top. '
    + 'It reads where the piece stands: no drawer high up, the corner pull-out in a cabinet that turns the corner.',
  fields: { bay: { is: 'bay' }, purpose: { is: 'choice', what: 'What it keeps', of: () => KEPT_PURPOSES, names: KEPT_PURPOSES, topic: 'stored-items', refused } },
  tools: ['piece:add-item'], hand: 'Drawers, shelves or a pull-out added one by one to an empty cabinet and dragged to their heights.', room: true,
  applies: (design, offer) => isFixture(design) || rulesOf(offer, design).ih(0) <= 0 ? 'It keeps nothing: fill the cabinet under it or beside it.' : true,
  fits: (design, at, _offer, stands) => holds(design, at.bay)
    ?? (stands && underSink(stands) ? 'It stands under the sink: it stays empty for the bowl and the pipes. Keep this in the cabinet beside it.' : true),
  run: step => {
    const { design, offer, at, commands, piece } = step, purpose = step.value.purpose as Purpose;
    const doorIn = () => cabinetDoors(offer.studioCtx, design, rulesOf(offer, design).widths()).find(d => d.of > 0 && d.openings.some(o => o.bay === at.bay)), hung = doorIn();
    const plan = keepIn(offer.studioCtx, design, at.bay, purpose, placeOf(design, offer, at.bay, piece));
    if ('refused' in plan) return refuse(plan.refused);
    for (const f of plan.fittings) {
      placeFitting({ ...step, value: { kind: f.kind, from: f.from, height: f.height } });
      const j = rulesOf(offer, design).computeLayout(at.bay).findIndex(q => Math.abs(q.relY0 - f.from) < .2);
      if (j < 0) refuse(`The ${purposeDef(purpose)!.label.toLowerCase()} do not fit there: nothing was added.`);
      if (design.secs[at.bay]![j]!.purpose !== f.purpose) commands.editItem(at.bay, j, { purpose: f.purpose });
    }
    for (const y of plan.shelves) {
      // The plan is made to the tenth: a board on a drawer stands on it, a hair over where it was planned.
      placeShelf({ ...step, value: { at: y } }, .2);
      const index = design.dividers.length - 1;
      setThickness({ ...step, value: { mm: plan.shelfMm } }, { kind: 'divider', index });
      // On pins it can be moved up and down; the one right over a drawer closes it and stays fixed.
      if (!pinsRefusal(offer.studioCtx, design, index)) commands.setDividerHold(index, 'pins');
    }
    // A door that closed the empty bay closes every room its shelves make: the space over each shelf joins it.
    if (hung) for (let door = doorIn(); door && commands.joinDoor(leafKey(door.bay, door.row), 'up');) door = doorIn();
  },
};
