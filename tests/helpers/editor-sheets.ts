import { readdirSync } from 'node:fs';

/** The stylesheets of the editor's own screen: the panels of the modules it is put together from. A sheet of a separate
 * view (the sketch, Make, the drawings) lies in a deeper folder or in a module of its own. */
export function editorSheets(): string[] {
  return ['kit', 'room', 'furniture', 'layout', 'view-3d', 'doors', 'planner', 'editor'].flatMap(module => {
    const folder = `src/${module}/presentation`;
    return readdirSync(folder).filter(file => file.endsWith('.css')).map(file => `${folder}/${file}`);
  });
}
