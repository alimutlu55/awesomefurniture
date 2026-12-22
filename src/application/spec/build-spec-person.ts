import type { DesignSpec } from '../../domain/spec/design-spec';
import { pieceUser } from '../../domain/ergonomics/piece-users';
import { createHeightFit, heightRefusal } from '../commands/height-fit';
import type { RoomBuild } from './build-spec-room';

/** The person a design is for, set by the editor's own commands before anything is built, so what is built then starts at
 * heights that suit them; and, where asked, what the design has already is set to those heights, each as near as it goes. */
export function buildPerson(build: RoomBuild, spec: Pick<DesignSpec, 'personHeight' | 'maxReach' | 'fitHeights'>): void {
  const { scene, commands, problems } = build;
  if (spec.personHeight !== undefined) commands.setPersonHeight(spec.personHeight);
  if (spec.maxReach !== undefined) commands.setMaxReach(spec.maxReach);
  if (!spec.fitHeights) return;
  if (scene.personHeight === undefined && !scene.wardrobes.some(piece => pieceUser(piece.state))) return void problems.push({ path: 'fitHeights', message: 'It takes the height of the person: give "personHeight" with it.' });
  const { heightSteps, fitHeight } = createHeightFit(build);
  for (const step of heightSteps(scene)) {
    const fit = fitHeight(scene, step);
    if (fit.ok === false) return void problems.push({ path: 'fitHeights', message: heightRefusal(fit, step.what) });
    Object.assign(scene, fit.scene);
  }
}
