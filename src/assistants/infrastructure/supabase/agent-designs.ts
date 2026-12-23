import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../../saving/infrastructure/supabase/database.types';
import { PUBLIC_SUPABASE_PROJECT } from '../../../kit/infrastructure/supabase/project-config';
import { createProjectRecords, SupabaseProjectRepository } from '../../../saving/infrastructure/supabase/project-repository';
import { ProjectConflictError, type StoredProject } from '../../../saving/application/ports/project-repository';
import { KEPT_DAYS, KeptDesignConflict, type AgentDesignStore, type AgentDesignStores, type AgentDesignStudio, type KeptDesign } from '../../../spec/application/agent-design-store';
import { createProjectCodec } from '../../../saving/infrastructure/serialization/project-codec';

/**
 * The agents' kept designs in the database (`design_sessions`), saved as the editor saves designs. Each business has one
 * agent identity, the owner of every design an agent starts there: the server signs in as it with a password it derives
 * from its secret key, and makes it with that key the first time. A design is found by its id alone (long and random,
 * keptDesignId), so an agent that holds the id may change it, as a link holder opens a shared one; nothing else is kept.
 * Without the secret key there is no store, and the server keeps designs in memory (memoryDesignStores).
 */
/** What the server needs to keep designs: Supabase's address and its secret key. */
export interface AgentDesignEnvironment {
  SUPABASE_URL?: string | undefined;
  SUPABASE_SECRET_KEY?: string | undefined;
}

interface Agent { readonly client: SupabaseClient<Database>; readonly userId: string; readonly until: number }

const stores = new WeakMap<object, AgentDesignStores | null>();
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');

async function agentPassword(secret: string, business: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('agent-designs:' + business)));
}

/** The store for each request's business: a design is read and written under that request's studio context. */
export function agentDesignsFor(env: AgentDesignEnvironment, fetcher?: typeof fetch): AgentDesignStores | null {
  if (stores.has(env)) return stores.get(env)!;
  const secret = env.SUPABASE_SECRET_KEY?.trim(), url = env.SUPABASE_URL?.trim() || PUBLIC_SUPABASE_PROJECT.url;
  if (!secret) { stores.set(env, null); return null; }
  const client = () => createClient<Database>(url, secret, { auth: { persistSession: false, autoRefreshToken: false }, ...(fetcher ? { global: { fetch: fetcher } } : {}) });
  const agents = new Map<string, Promise<Agent>>();
  const signIn = async (business: string): Promise<Agent> => {
    const email = `agent+${business}@furnidraw.com`, password = await agentPassword(secret, business), signed = client();
    let { data, error } = await signed.auth.signInWithPassword({ email, password });
    if (error) {
      // The first design an agent starts for this business makes its identity, with the secret key.
      const made = await client().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: 'agent', agent: true } });
      if (made.error && !/already/i.test(made.error.message)) throw new Error(made.error.message);
      ({ data, error } = await signed.auth.signInWithPassword({ email, password }));
    }
    if (error || !data.user || !data.session) throw new Error(error?.message ?? 'The agent identity could not sign in.');
    return { client: signed, userId: data.user.id, until: Date.now() + (data.session.expires_in - 120) * 1000 };
  };
  const agent = async (business: string) => {
    const held = agents.get(business);
    const current = (held ?? signIn(business)).then(a => a.until > Date.now() ? a : signIn(business));
    agents.set(business, current);
    current.catch(() => { if (agents.get(business) === current) agents.delete(business); });
    return current;
  };
  const kept = (stored: StoredProject, shared: boolean): KeptDesign => ({ id: stored.document.id, revision: stored.revision, document: stored.document, shared });
  const conflicts = <T>(run: Promise<T>) => run.catch(error => { throw error instanceof ProjectConflictError ? new KeptDesignConflict() : error; });
  const visibility = async (a: Agent, id: string) => {
    const { data } = await a.client.from('design_sessions').select('visibility').eq('id', id).maybeSingle();
    return data?.visibility === 'public';
  };
  function createAgentDesignStore({ studioCtx, business }: AgentDesignStudio): AgentDesignStore {
    const { loadPublicSession } = createProjectRecords({ studioCtx });
    const { parseStoredProject } = createProjectCodec({ studioCtx });
    const store: AgentDesignStore = {
      async create(document) {
        const a = await agent(business);
        // What no one shared or changed for KEPT_DAYS goes, as each new design is started.
        await a.client.from('design_sessions').update({ deleted_at: new Date().toISOString() }).eq('owner_id', a.userId).eq('business_id', business)
          .eq('visibility', 'private').is('deleted_at', null).lt('updated_at', new Date(Date.now() - KEPT_DAYS * 864e5).toISOString());
        return kept(await new SupabaseProjectRepository(studioCtx, a.client, a.userId, business).save(document, null), false);
      },
      async load(id) {
        const a = await agent(business), stored = await new SupabaseProjectRepository(studioCtx, a.client, a.userId, business).load(id);
        return stored ? kept(stored, await visibility(a, id)) : null;
      },
      async save(document, revision) {
        const a = await agent(business);
        const stored = await conflicts(new SupabaseProjectRepository(studioCtx, a.client, a.userId, business).save(document, revision));
        return kept(stored, await visibility(a, document.id));
      },
      async previous(id, revision) {
        const a = await agent(business);
        const { data, error } = await a.client.from('session_revisions').select('document,revision,created_at').eq('session_id', id)
          .lt('revision', revision).order('revision', { ascending: false }).limit(1).maybeSingle();
        if (error) throw new Error(error.message);
        return data ? parseStoredProject({ document: data.document, revision: data.revision, updatedAt: new Date(data.created_at).toISOString() }).document : null;
      },
      async share(id, revision) {
        const a = await agent(business);
        const { data, error } = await a.client.from('design_sessions').update({ visibility: 'public' }).eq('id', id).eq('owner_id', a.userId)
          .eq('business_id', business).eq('revision', revision).is('deleted_at', null).select('id').maybeSingle();
        if (error) throw new Error(error.message);
        if (!data) throw new KeptDesignConflict();
        const loaded = await store.load(id);
        if (!loaded) throw new KeptDesignConflict();
        return loaded;
      },
      async openShared(id) {
        const a = await agent(business);
        return loadPublicSession(a.client, id, business).then(shared => shared.document, () => null);
      },
    };
    return store;
  }
  stores.set(env, createAgentDesignStore);
  return createAgentDesignStore;
}
