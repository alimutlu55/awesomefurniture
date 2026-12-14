import { createClient } from '@supabase/supabase-js';
import type { KnownItems } from '../../domain/catalog/known-items';
import type { ProjectDocument } from '../../domain/project/project';
import type { Database } from './database.types';
import { PUBLIC_SUPABASE_PROJECT } from './project-config';
import { SupabaseProjectRepository } from './project-repository';

/**
 * Share design for an assistant with no browser (the agents' server, `share_design`). It is the editor's own sharing:
 * the server takes a guest identity, as every visitor's browser does, saves the design as that guest's design and
 * shares it, through the repository the editor saves and shares through (`design_sessions`, made public). The person
 * who opens the link gets their own copy, as from any shared link. Nothing else is stored anywhere.
 *
 * The guest is taken with the server's secret key, which is what lets it sign in without the visitor's check
 * (Turnstile); where the server has no secret key nothing is shared and the caller gives the long link.
 */
export interface AgentShareEnvironment {
  SUPABASE_URL?: string | undefined;
  SUPABASE_SECRET_KEY?: string | undefined;
}

/** Saves `document` as a design of `business` and shares it; its link is `?session=<document.id>`. Throws when it could not. */
export type ShareAgentDesign = (business: string, document: ProjectDocument, known: KnownItems) => Promise<void>;

interface Guest { readonly client: ReturnType<typeof createClient<Database>>; readonly userId: string; readonly until: number }

const shares = new WeakMap<object, ShareAgentDesign | null>();

/** Once per Worker isolate, with one guest identity for as long as its sign-in lasts; null without the secret key. */
export function agentShareFor(env: AgentShareEnvironment, fetcher?: typeof fetch): ShareAgentDesign | null {
  if (shares.has(env)) return shares.get(env)!;
  const secret = env.SUPABASE_SECRET_KEY?.trim(), url = env.SUPABASE_URL?.trim() || PUBLIC_SUPABASE_PROJECT.url;
  let share: ShareAgentDesign | null = null;
  if (secret) {
    let guest: Promise<Guest> | null = null;
    const signIn = async (): Promise<Guest> => {
      const client = createClient<Database>(url, secret, { auth: { persistSession: false, autoRefreshToken: false }, ...(fetcher ? { global: { fetch: fetcher } } : {}) });
      // The identity says what it is, so an assistant's designs are told from a visitor's by their owner.
      const { data, error } = await client.auth.signInAnonymously({ options: { data: { name: 'agent', agent: true } } });
      if (error || !data.user || !data.session) throw new Error(error?.message ?? 'No guest identity was given.');
      // Signed in, the client acts as the guest. A new guest is taken two minutes before this one's sign-in ends.
      return { client, userId: data.user.id, until: Date.now() + (data.session.expires_in - 120) * 1000 };
    };
    const signedIn = () => {
      const current = (guest ?? signIn()).then(held => held.until > Date.now() ? held : signIn());
      guest = current;
      current.catch(() => { if (guest === current) guest = null; });
      return current;
    };
    share = async (business, document, known) => {
      const { client, userId } = await signedIn();
      const repository = new SupabaseProjectRepository(client, userId, business, known);
      const saved = await repository.save(document, null);
      await repository.visibility(document.id, saved.revision, 'public');
    };
  }
  shares.set(env, share);
  return share;
}
