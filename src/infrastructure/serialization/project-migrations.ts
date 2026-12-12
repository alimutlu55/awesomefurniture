import type { ProjectDocument } from '../../domain/project/project';
import { projectToScene, sceneToProject } from '../../application/projects/editor-mapper';
import { isLegacyKitchenUnit, migrateKitchenDoors } from '../../domain/kitchen/kitchen-migration';
import { holdsShelves } from '../../domain/kitchen/cupboard-shelves';

/**
 * Saved projects in an older form, brought to this one once they are read (D6), as the editor opens and saves them
 * (editor-mapper.ts). Kitchens saved before C2: a unit saved before it hung doors gets the doors its cupboards and sink
 * showed (kitchen-migration.ts), and every Shelves fitting writes its shelves where they were (cupboard-shelves.ts).
 * Anything else, a wardrobe's included, is left exactly as it was saved. Running it again changes nothing.
 */
const savedOlder = (cabinet: ProjectDocument['wardrobes'][number]) =>
  isLegacyKitchenUnit({ product: cabinet.product, doors: cabinet.doors === 'solid' ? 'hinged' : cabinet.doors, fronts: cabinet.fronts })
  || cabinet.sections.some(s => s.items.some(it => holdsShelves(it.kind) && !it.editorItem?.shelves));
export function migrateProject(project: ProjectDocument): ProjectDocument {
  if (!project.wardrobes.some(savedOlder)) return project;
  const scene = projectToScene(project)!;
  for (const w of scene.wardrobes) w.state = migrateKitchenDoors(w.state);
  const migrated = sceneToProject(project, scene);
  // Only the kitchens saved in the older form are replaced: every other piece stays as it was saved.
  return { ...project, wardrobes: project.wardrobes.map((w, i) => savedOlder(w) ? migrated.wardrobes[i]! : w) };
}
