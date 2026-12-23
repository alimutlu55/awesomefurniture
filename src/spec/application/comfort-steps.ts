import { createHeightFit, heightRefusal, keepFitted } from '../../layout/application/commands/height-fit';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { followedHeight } from '../../layout/domain/catalog/height-steps';
import { worktopOn } from '../../furniture/domain/catalog/suited-height';
import { standsInRuns } from '../../design/domain/furniture/furniture-traits';
import { hangsOnWall } from '../../design/domain/furniture/piece-stand';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { pullDownRail } from '../../furniture/domain/geometry/wardrobe-rules/lowered-fitting';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { MAX_REACH } from '../../furniture/domain/wardrobe/max-reach';
import { fitting, hasTrait } from '../../design/domain/wardrobe/fittings';
import type { SpecStepDef, StepOffer, StepRun } from './spec-step-types';

/**
 * What brings a piece within reach, as Design check's comfort notes do in one tap: a fitting lowered to where
 * it is seen into or reached, a rail that pulls down, a cabinet hung lower, a kitchen, a desk or a bench made as high as
 * suits most people. A finding's fix is given to an agent as these (fix-actions.ts).
 */
const r1 = (cm: number) => Math.round(cm * 10) / 10;
const refuse = (message: string): never => { throw new Error(message); };
const topOf = (design: EditorDesign, offer: StepOffer, at: StepRun['at']) => createWardrobeGeometry(offer.studioCtx, () => design).computeLayout(at.bay)[at.fitting];
const followsPerson = (design: EditorDesign, offer: StepOffer) => design.unit === undefined ? !!followedHeight(offer.studioCtx, design) : !!kitchenUnit(design.unit).heightFor;

/** The reach a pull-down rail in this place needs: the project's where that does, else the next 5 cm that does; none where none goes. */
function pullsDownFor(design: EditorDesign, offer: StepOffer, at: StepRun['at']): number | undefined {
  const does = (reach: number) => !!pullDownRail(offer.studioCtx, design, at.bay, at.fitting, reach), own = design.profile.reach;
  if (does(own) || !does(MAX_REACH)) return does(own) ? own : undefined;
  let reach = Math.ceil(own / 5) * 5;
  while (reach < MAX_REACH && !does(reach)) reach += 5;
  return Math.min(reach, MAX_REACH);
}

export const COMFORT_STEPS: readonly SpecStepDef[] = [
  { key: 'lower-fitting', does: 'Brings a drawer, a rail, an oven or a microwave that is too high down until its top is `top` cm above the inside floor or lower, as Design check\'s "Lower the drawer" and "Lower the rail" do: '
      + 'a drawer to the highest place there, into free room or changing places with what is under it; a rail with its garments, shortened down to the least they need; '
      + 'an oven or a microwave with what it stands on, the drawers under it made lower.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' }, top: { is: 'number', what: 'The highest its top may be above the inside floor, in cm', min: 5, max: 400 } },
    tools: [], hand: 'Lower the drawer, Lower the rail or Lower the microwave, tapped in Design check.',
    fits: (design, at) => ['pullout' as const, 'hanging' as const].some(trait => hasTrait(design.secs[at.bay]?.[at.fitting]?.k, trait)) || fitting(design.secs[at.bay]?.[at.fitting]?.k)?.works === 'hot' ? true
      : 'Only a drawer, a pull-out, a rail, an oven or a microwave is lowered so: move-fitting moves any fitting.',
    sample: (design, at, offer) => { const q = topOf(design, offer, at); return q ? { top: r1(q.relY1) } : {}; },
    already: ({ design, at, value, offer }) => (topOf(design, offer, at)?.relY1 ?? Infinity) <= Number(value.top) + .05,
    run: ({ commands, at, value }) => { commands.lowerFittings(at.bay, [at.fitting], Number(value.top)); } },
  { key: 'pull-down-rail', does: 'Changes a hanging rail for one that pulls down, in the same place, as Design check\'s "Pull-down rail" does: for a rail over the person\'s reach. '
      + 'Refused where it does not fit or its handle is still out of reach.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' }, reach: { is: 'number', what: 'How high the person reaches above the piece\'s foot, in cm; left out, the project\'s reach', min: 60, max: MAX_REACH, optional: true } },
    tools: [], hand: 'Pull-down rail, tapped in Design check.',
    fits: (design, at, offer) => !hasTrait(design.secs[at.bay]?.[at.fitting]?.k, 'fixedRail') ? 'It is not a rail at a fixed height.'
      : pullsDownFor(design, offer, at) ? true : 'A pull-down rail does not fit there, or is not offered here.',
    sample: (design, at, offer) => { const reach = pullsDownFor(design, offer, at); return reach === undefined || reach === design.profile.reach ? {} : { reach }; },
    run: ({ design, commands, at, value }) => { commands.toPullDownRail(at.bay, at.fitting, Number(value.reach ?? design.profile.reach)); } },
  { key: 'hang-height', sets: true, room: true, does: 'Sets how high a piece on the wall hangs: its underside above the room\'s floor, as typing its height over the floor does.',
    fields: { height: { is: 'number', what: 'Its underside above the room\'s floor, in cm', min: 0, max: 300 } },
    tools: ['piece:resize'], hand: 'Hang it lower, tapped in Design check; a wall unit dragged up or down its wall.',
    offeredOn: design => hangsOnWall(design), applies: design => hangsOnWall(design) ? true : 'It stands on the floor: hang it on the wall first (stand).',
    sample: (_design, _at, _offer, stands): Record<string, number> => stands ? { height: r1(stands.cabinet.y) } : {},
    run: ({ piece, value }) => {
      const { cabinet, commands } = piece!, to = Number(value.height);
      if (Math.abs(cabinet.y - to) < .05) return;
      commands.setCabinetPose('y', to, cabinet);
      if (Math.abs(cabinet.y - to) >= .11) refuse(`It cannot hang ${to} cm over the floor there: something is in the way.`);
    } },
  { key: 'working-height', sets: true, room: true, does: 'Makes what a person works or sits at a height: a desk or a bench by itself, or, on any floor cabinet of a kitchen, the top of the whole kitchen\'s worktop, the sink, the hob and '
      + 'the wall cabinets moving with it.',
    fields: { height: { is: 'number', what: 'How high: the top of the worktop, the desk or the seat above the room\'s floor, in cm', min: 25, max: 130 } },
    tools: ['piece:resize'], hand: 'Set it to a height, tapped in Design check.',
    offeredOn: design => design.unit === undefined ? design.piecePreset !== undefined : !!kitchenUnit(design.unit).heightFor,
    applies: (design, offer) => followsPerson(design, offer) ? true : 'Only a kitchen cabinet under a worktop, a desk or a bench follows a working height: resize sets any piece\'s.',
    sample: (design, _at, offer) => ({ height: r1(standsInRuns(design) ? worktopOn(offer.studioCtx, design) : design.h) }),
    run: ({ piece, offer, value }) => {
      const { scene, cabinet } = piece!, { heightStep, fitHeight } = createHeightFit(offer), step = heightStep(scene, cabinet.id, Number(value.height));
      if (!step) return;
      const fit = fitHeight(scene, step);
      if (fit.ok === false) return refuse(heightRefusal(fit, step.what));
      keepFitted(scene, fit.scene);
    } },
];
