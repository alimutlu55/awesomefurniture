import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from './database.types';
import { ProjectConflictError } from '../../application/ports/project-repository';
import type { ProjectRepository, StoredProject } from '../../application/ports/project-repository';
import type { ProjectDocument } from '../../../design/domain/project/project';
import { createProjectCodec } from '../serialization/project-codec';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

const fields = 'document,revision,updated_at';

/** A design row read and written under a studio context: parsed as its catalog reads it, and checked before it is saved. */
export function createProjectRecords({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createProjectRecords');
  const { parseStoredProject, parseProject } = createProjectCodec({ studioCtx });
  function record(row: { document: unknown; revision: number; updated_at: string }): StoredProject {
    return parseStoredProject({ document: row.document, revision: row.revision, updatedAt: new Date(row.updated_at).toISOString() });
  }
  function payload(document: ProjectDocument): Json {
    const value = JSON.stringify(parseProject(document));
    if (new TextEncoder().encode(value).length > 2 * 1024 * 1024) throw new Error('Design exceeds the 2 MiB save limit.');
    return JSON.parse(value) as Json;
  }
  /**
   * A design someone shared, read through `open_shared_session` as `business` (the page's catalog's): another business's
   * design reads as missing, like a private, removed or unknown one.
   */
  async function loadPublicSession(client: SupabaseClient<Database>, id: string, business: string) {
    const { data, error } = await client.rpc('open_shared_session', { p_id: id, p_business: business }).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error('This shared session is private, removed, or unavailable.');
    return { ...record(data), ownerId: data.owner_id };
  }
  return { record, payload, loadPublicSession };
}
/** What a person sees when the database refuses a new design for its business (unknown or suspended, B37's trigger). */
export const STUDIO_CLOSED_MESSAGE = 'This studio is not taking new designs right now.';

/**
 * The owner's designs under one business (D13, B38): every read and change names `business` (the page's or the request's catalog,
 * passed in by `src/app`), and a new design is saved with it. The public app's business is `furnidraw`, the column's
 * default, so its rows and documents are as before.
 */
export class SupabaseProjectRepository implements ProjectRepository {
  constructor(
    studioCtx: StudioContext,
    private readonly client: SupabaseClient<Database>,
    private readonly ownerId: string,
    private readonly business: string,
  ) {
    this.records = createProjectRecords({ studioCtx });
  }

  private readonly records: ReturnType<typeof createProjectRecords>;

  async list() {
    const records = new Map<string, { id: string; name: string; revision: number; updatedAt: string }>();
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await this.client.from('design_sessions')
        .select('id,name,revision,updated_at').eq('owner_id', this.ownerId).eq('business_id', this.business).is('deleted_at', null)
        .order('updated_at', { ascending: false }).order('id').range(offset, offset + 99);
      if (error) throw new Error(error.message);
      for (const row of data) records.set(row.id, {
        id: row.id, name: row.name!, revision: row.revision, updatedAt: new Date(row.updated_at).toISOString(),
      });
      if (data.length < 100) return [...records.values()];
    }
  }
  async load(id: string) {
    const { data, error } = await this.client.from('design_sessions').select(fields)
      .eq('id', id).eq('owner_id', this.ownerId).eq('business_id', this.business).is('deleted_at', null).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? this.records.record(data) : null;
  }
  async save(document: ProjectDocument, expectedRevision: number | null) {
    const body = this.records.payload(document);
    const query = expectedRevision === null
      ? this.client.from('design_sessions').insert({
        id: document.id, owner_id: this.ownerId, business_id: this.business, document: body,
      })
      : this.client.from('design_sessions').update({ document: body })
        .eq('id', document.id).eq('owner_id', this.ownerId).eq('business_id', this.business)
        .eq('revision', expectedRevision).is('deleted_at', null);
    const { data, error } = await query.select(fields).maybeSingle();
    if (error?.code === '23505') throw new ProjectConflictError();
    if (error?.code === '42501' && expectedRevision === null) throw new Error(STUDIO_CLOSED_MESSAGE);
    if (error) throw new Error(error.message);
    if (!data) throw new ProjectConflictError();
    return this.records.record(data);
  }
  async delete(id: string, expectedRevision: number) {
    const { data, error } = await this.client.from('design_sessions').update({ deleted_at: new Date().toISOString() })
      .eq('id', id).eq('owner_id', this.ownerId).eq('business_id', this.business).eq('revision', expectedRevision)
      .is('deleted_at', null).select('id').maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new ProjectConflictError();
  }
  async visibility(id: string, revision: number, visibility: 'private' | 'public') {
    const { data, error } = await this.client.from('design_sessions').update({ visibility })
      .eq('id', id).eq('owner_id', this.ownerId).eq('business_id', this.business).eq('revision', revision)
      .is('deleted_at', null).select(fields).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new ProjectConflictError();
    return this.records.record(data);
  }
}

/** What a person sees when a shared link (`?session=`) does not open here (B38). */
export const SHARED_ELSEWHERE_MESSAGE = 'This design belongs to another studio. Open it from the link that studio gave you.';
export const SHARED_UNAVAILABLE_MESSAGE = 'This shared design is private, removed, or unavailable.';

/**
 * Why a shared design did not open under `business`: another studio's public design (`shared_session_elsewhere`, which
 * names no business and returns no document), or a private, removed or unknown one, also when the question fails.
 */
export async function unopenedShareMessage(client: SupabaseClient<Database>, id: string, business: string) {
  try {
    const { data, error } = await client.rpc('shared_session_elsewhere', { p_id: id, p_business: business });
    return !error && data === true ? SHARED_ELSEWHERE_MESSAGE : SHARED_UNAVAILABLE_MESSAGE;
  } catch { return SHARED_UNAVAILABLE_MESSAGE; }
}
