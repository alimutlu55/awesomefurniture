import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_PROJECT } from './project-config';

/** Server settings for Supabase. The secret key is a Worker secret (`wrangler secret put`), never a `VITE_` variable. */
export interface ServerSupabaseEnvironment {
  SUPABASE_URL?: string | undefined;
  /** A Supabase secret key (`sb_secret_…`): it reaches what is granted to service_role only. */
  SUPABASE_SECRET_KEY?: string | undefined;
}

const clients = new WeakMap<object, SupabaseClient>();

/** The server's own client, once per Worker isolate. Null without the secret key. */
export function serverSupabase(env: ServerSupabaseEnvironment): SupabaseClient | null {
  const secret = env.SUPABASE_SECRET_KEY?.trim();
  if (!secret) return null;
  let client = clients.get(env);
  if (!client) {
    client = createClient(env.SUPABASE_URL?.trim() || PUBLIC_SUPABASE_PROJECT.url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    clients.set(env, client);
  }
  return client;
}
