import { ProjectConflictError, type StoredProject, type ProjectSummary } from '../../application/ports/project-repository';
import type { ProjectDocument } from '../../../design/domain/project/project';
import { createProjectCodec } from '../serialization/project-codec';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

export function assertRevision(current: StoredProject | null, expected: number | null): void {
  if ((current?.revision ?? null) !== expected) throw new ProjectConflictError();
}

/** Saved records of a project, under the studio's items. */
export function createRecords({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createRecords');
  const { parseStoredProject, parseProject } = createProjectCodec({ studioCtx });

  function nextRecord(
    document: ProjectDocument,
    current: StoredProject | null,
    expected: number | null,
    now: () => string,
  ): StoredProject {
    assertRevision(current, expected);
    return parseStoredProject({
      document: parseProject(document),
      revision: (current?.revision ?? 0) + 1,
      updatedAt: now(),
    });
  }
  return { nextRecord };
}

export function summarize(record: StoredProject): ProjectSummary {
  return { id: record.document.id, name: record.document.name, revision: record.revision, updatedAt: record.updatedAt };
}

export const newestFirst = (a: ProjectSummary, b: ProjectSummary): number => b.updatedAt.localeCompare(a.updatedAt);
