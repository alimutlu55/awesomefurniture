import type { ProjectDocument } from '../../domain/project/project';
import { projectToScene, sceneToProject } from '../../application/projects/editor-mapper';
import { isLegacyKitchenUnit } from '../../domain/kitchen/kitchen-migration';
import { withRetiredCupboards, type RetiredCupboard } from '../../domain/kitchen/retired-cupboards';
import { hangsItsFront, migrateFittingFronts } from '../../domain/kitchen/fitting-fronts';
import type { KnownItems } from '../../domain/catalog/known-items';

/**
 * Saved projects in an older form, brought to this one once they are read (D6), as the editor opens and saves them
 * (editor-mapper.ts). Kitchens saved before C2: a unit saved before it hung doors gets the doors its cupboards and sink
 * showed (kitchen-migration.ts); a piece the cupboards were taken out of as it was read (retired-shelves.ts, `cupboards`
 * by the piece's place) gets their doors and their shelves as boards (retired-cupboards.ts); and a fitting's hung front
 * (a fridge's door, a flap, a blind corner's front, a cover) is written in the fronts model with its type, its hinge side
 * moved from the fitting to its opening (fitting-fronts.ts).
 * Anything else, a wardrobe's included, is left exactly as it was saved. Running it again changes nothing.
 */
const savedOlder = (cabinet: ProjectDocument['wardrobes'][number]) =>
  isLegacyKitchenUnit({ product: cabinet.product, doors: cabinet.doors === 'solid' ? 'hinged' : cabinet.doors, fronts: cabinet.fronts })
  || cabinet.sections.some(s => s.items.some(it => hangsItsFront(it.kind) && (it.editorItem?.hinge !== undefined
    || !Object.values(cabinet.fronts?.leaves ?? {}).some(leaf => leaf.type !== undefined))));
export function migrateProject(project: ProjectDocument, known: KnownItems, cupboards: readonly (readonly RetiredCupboard[])[] = []): ProjectDocument {
  const older = (w: ProjectDocument['wardrobes'][number], i: number) => savedOlder(w) || !!cupboards[i]?.length;
  if (!project.wardrobes.some(older)) return project;
  const scene = projectToScene(project, known)!;
  scene.wardrobes.forEach((w, i) => { w.state = migrateFittingFronts(withRetiredCupboards(w.state, cupboards[i] ?? [], known), known); });
  const migrated = sceneToProject(project, scene, known);
  // Only the pieces saved in an older form are replaced: every other piece stays as it was saved.
  return { ...project, wardrobes: project.wardrobes.map((w, i) => older(w, i) ? migrated.wardrobes[i]! : w) };
}
