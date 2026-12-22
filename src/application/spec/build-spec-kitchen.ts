import type { EditorCabinet } from '../projects/editor-scene';
import type { SpecKitchenUnit } from '../../domain/spec/design-spec';
import { KITCHEN_MODULE } from '../../domain/kitchen/kitchen-module';
import type { FurnitureOffer } from '../../domain/furniture/furniture-offer';
import type { RoomBuild } from './build-spec-room';
import { createPiecePlacing } from './place-piece';
import { createSpecSteps, runSpecSteps, type StepOffer } from './spec-steps';
import { createSpecMethods } from './spec-methods';
import { endPanelWidthOf, sidePanelThickness } from '../../domain/kitchen/panel-values';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/**
 * A spec's kitchen units, built by the editor's own commands: each from its preset (Add cabinet), at the size asked
 * (Size), stood against its wall (as a person moves it there) or, with no wall, beside the unit before it in its run.
 * Then its steps, as on any piece. Refused where the editor refuses, with its reason at the unit's path.
 */
export type KitchenOffer = StepOffer & Pick<FurnitureOffer, 'offersKind' | 'kitchenPresets' | 'offersKitchenPreset'>;

const PANELS = [['left', 'leftPanelThickness'], ['right', 'rightPanelThickness']] as const;

/** A spec's kitchen built under the studio's items. */
export function createSpecKitchen({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecKitchen');
  const { runSpecMethods } = createSpecMethods({ studioCtx });
  const { fitOpeningStops } = createSpecSteps({ studioCtx });
  const { placePiece } = createPiecePlacing({ studioCtx });

  function buildKitchen(build: RoomBuild, units: readonly SpecKitchenUnit[] | undefined, offer: KitchenOffer, paths?: readonly string[]): void {
    const { scene, commands, problems } = build;
    units?.forEach((u, k) => {
      const path = paths?.[k] ?? `kitchen[${k}]`, preset = offer.kitchenPresets.find(entry => entry.id === u.unit);
      if (!offer.offersKind(KITCHEN_MODULE.key)) return problems.push({ path, message: 'Kitchens are not offered here.' });
      if (!preset || !offer.offersKitchenPreset(u.unit)) {
        return problems.push({ path: path + '.unit', message: `There is no kitchen unit "${u.unit}": use ${offer.kitchenPresets.filter(e => offer.offersKitchenPreset(e.id)).map(e => `"${e.id}" (${e.label})`).join(', ')}.` });
      }
      const wall = u.against === undefined ? undefined : scene.studio?.walls.find(w => w.id === 'w' + u.against);
      if (u.against !== undefined && !wall) {
        return problems.push({ path: path + '.against', message: scene.studio ? `The room has no wall ${u.against}.` : 'A unit against a wall needs a room: add one under "room".' });
      }
      if (u.from !== undefined && !wall) return problems.push({ path: path + '.from', message: '"from" is measured along a wall: give "against" with it.' });
      build.listen();
      // With a wall it starts on its own and is moved there; without one it joins the unit before it (its run).
      if (u.place && (wall || u.from !== undefined)) return problems.push({ path: path + '.place', message: 'A unit stands either against a wall or at a place: give one.' });
      const cabinet: EditorCabinet | null = commands.addKitchenUnit(u.unit, { ...(wall || u.place || !k ? { beside: false } : {}), ...(u.empty ? { empty: true } : {}) });
      if (!cabinet) return problems.push({ path, message: build.heard() ?? `There is no room for the ${preset.label.toLowerCase()}.` });
      build.askedAt.set(cabinet.id, path);
      const label = preset.label.toLowerCase(), wrong = placePiece(build, cabinet, u, path, { its: `A ${label}'s`, it: `The ${label}` });
      if (wrong) return problems.push(wrong);
      scene.activeWardrobe = cabinet.id;
      // Its end panels, as Size sets them, once it stands where they go.
      for (const [side, key] of PANELS) {
        const asked = u.panels?.[side];
        if (asked === undefined) continue;
        const value = asked === true ? endPanelWidthOf(studioCtx, cabinet.state) : asked;
        build.listen();
        if (!commands.setKitchenConstruction(key, value) && sidePanelThickness(studioCtx, cabinet.state, side === 'left' ? -1 : 1) !== value) {
          return problems.push({ path: `${path}.panels.${side}`, message: build.heard() ?? `The ${side} panel cannot be ${value} cm there.` });
        }
      }
      // How it is built (its carcass, joints, back), before what is done to it.
      problems.push(...runSpecMethods(cabinet.state, u.methods, path));
      if (u.steps?.length) problems.push(...runSpecSteps(cabinet.state, u.steps, offer, path + '.steps', { scene, cabinet, commands }));
      if (u.openingStops?.length) problems.push(...fitOpeningStops(cabinet.state, u.openingStops, path));
    });
  }
  return { buildKitchen };
}
