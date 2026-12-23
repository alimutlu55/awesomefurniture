import type { ProjectDocument } from '../../design/domain/project/project';
import type { EditorSession } from '../../editing/application/editor-session';

/** The Three.js adapter owns camera, animation, hit testing and disposal. */
export interface Viewport {
  render(project: ProjectDocument, session: EditorSession): void;
  resize(width: number, height: number): void;
  dispose(): void;
}
