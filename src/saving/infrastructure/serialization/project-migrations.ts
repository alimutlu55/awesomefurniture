import type { ProjectDocument } from '../../../design/domain/project/project';
import { createEditorMapper } from '../../application/editor-mapper';
import { isLegacyKitchenUnit } from '../../../furniture/domain/kitchen/kitchen-migration';
import { withRetiredCupboards, type RetiredCupboard } from '../../../furniture/domain/kitchen/retired-cupboards';
import { hangsItsFront, migrateFittingFronts } from '../../../furniture/domain/kitchen/fitting-fronts';
import { columnsKept, dividersPartDoors } from '../../../furniture/domain/wardrobe/fronts-kept';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

/**
 * Saved projects in an older form, brought to this one once they are read (D6), as the editor opens and saves them
 * (editor-mapper.ts). Kitchens saved before C2: a unit saved before it hung doors gets the doors its cupboards and sink
 * showed (kitchen-migration.ts); a piece the cupboards were taken out of as it was read (retired-shelves.ts, `cupboards`
 * by the piece's place) gets their doors and their shelves as boards (retired-cupboards.ts); and a fitting's hung front
 * (a fridge's door, a flap, a blind corner's front, a cover) is written in the fronts model with its type, its hinge side
 * moved from the fitting to its opening (fitting-fronts.ts).
 * Any piece saved before a divider that stops short of the floor or the top parted its doors keeps the doors it had
 * (fronts-kept.ts columnsKept).
 * Anything else is left exactly as it was saved. Running it again changes nothing.
 */
const savedOlder = (cabinet: ProjectDocument['wardrobes'][number]) =>
  isLegacyKitchenUnit({ product: cabinet.product, doors: cabinet.doors === 'solid' ? 'hinged' : cabinet.doors, fronts: cabinet.fronts })
  || cabinet.sections.some(s => s.items.some(it => hangsItsFront(it.kind) && (it.editorItem?.hinge !== undefined
    || !Object.values(cabinet.fronts?.leaves ?? {}).some(leaf => leaf.type !== undefined))));
/** A saved project brought up to the current form of version 1, under the studio's items. */
export function createProjectMigrations({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createProjectMigrations');
  const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx });
  function migrateProject(project: ProjectDocument, cupboards: readonly (readonly RetiredCupboard[])[] = []): ProjectDocument {
    const older = (w: ProjectDocument['wardrobes'][number], i: number) => savedOlder(w) || !!cupboards[i]?.length;
    // A divider may part its doors now where it did not when it was saved.
    const unsaid = (w: ProjectDocument['wardrobes'][number]) => !w.dividersPartDoors && w.sections.some(s => s.dividers.some(d => d.orientation === 'vertical'));
    if (!project.wardrobes.some((w, i) => older(w, i) || unsaid(w))) return project;
    const scene = projectToScene(project)!, parted = scene.wardrobes.map((w, i) => unsaid(project.wardrobes[i]!) && dividersPartDoors(studioCtx, w.state));
    if (!project.wardrobes.some((w, i) => older(w, i) || parted[i])) return project;
    scene.wardrobes.forEach((w, i) => {
      if (older(project.wardrobes[i]!, i)) w.state = migrateFittingFronts(studioCtx, withRetiredCupboards(studioCtx, w.state, cupboards[i] ?? []));
      if (parted[i]) w.state = columnsKept(studioCtx, w.state);
    });
    const migrated = sceneToProject(project, scene);
    // Only the pieces saved in an older form are replaced: every other piece stays as it was saved.
    return { ...project, wardrobes: project.wardrobes.map((w, i) => older(w, i) || parted[i] ? migrated.wardrobes[i]! : w) };
  }
  return { migrateProject };
}
