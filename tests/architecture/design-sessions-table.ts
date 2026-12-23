// A small stand-in for the `design_sessions` table behind the real Supabase client (B38): it applies the `eq` and
// `is.null` filters the repository sends, inserts with B37's default business and refuses an inactive one as the
// trigger does (42501), so tests read what a business's library, restore and saves would see.
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../../src/saving/infrastructure/supabase/database.types';

export interface SessionRow {
  id: string; owner_id: string; business_id: string; document: object;
  name: string; revision: number; updated_at: string; deleted_at: string | null; visibility: 'private' | 'public';
}
export interface TableRequest { readonly method: string; readonly params: URLSearchParams; readonly body: unknown }

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });

export function designSessionsTable(active: readonly string[] = ['furnidraw']) {
  const rows: SessionRow[] = [];
  const requests: TableRequest[] = [];
  let clock = Date.parse('2026-12-11T09:00:00Z');
  const now = () => new Date(clock += 1000).toISOString();
  const matches = (row: SessionRow, params: URLSearchParams) => [...params].every(([key, value]) => {
    if (['select', 'order', 'offset', 'limit', 'columns'].includes(key)) return true;
    const field = row[key as keyof SessionRow];
    if (value === 'is.null') return field === null;
    if (value.startsWith('eq.')) return String(field) === value.slice(3);
    throw new Error(`Unexpected filter ${key}=${value}`);
  });
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
    requests.push({ method, params: url.searchParams, body });
    if (url.pathname !== '/rest/v1/design_sessions') return json({ message: `Unexpected ${url.pathname}` }, 404);
    if (method === 'GET') {
      const found = rows.filter(row => matches(row, url.searchParams))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id));
      const offset = Number(url.searchParams.get('offset') ?? 0), limit = Number(url.searchParams.get('limit') ?? found.length);
      return json(found.slice(offset, offset + limit));
    }
    if (method === 'POST') {
      const insert = body as { id: string; owner_id: string; business_id?: string; document: SessionRow['document'] };
      const business = insert.business_id ?? 'furnidraw';
      if (!active.includes(business)) return json({ code: '42501', message: `Business ${business} is suspended` }, 403);
      if (rows.some(row => row.id === insert.id)) return json({ code: '23505', message: 'duplicate key' }, 409);
      const row: SessionRow = {
        id: insert.id, owner_id: insert.owner_id, business_id: business, document: insert.document,
        name: String((insert.document as { name?: unknown }).name ?? ''), revision: 1, updated_at: now(), deleted_at: null, visibility: 'private',
      };
      rows.push(row);
      return json([row], 201);
    }
    if (method === 'PATCH') {
      const changed = rows.filter(row => matches(row, url.searchParams));
      for (const row of changed) {
        Object.assign(row, body, { revision: row.revision + 1, updated_at: now() });
        if (body?.document) row.name = String((body.document as { name?: unknown }).name ?? '');
      }
      return json(changed);
    }
    return json({ message: `Unexpected ${method}` }, 405);
  };
  const client = createClient<Database>('https://example.supabase.co', 'public-test-key', {
    auth: { persistSession: false, autoRefreshToken: false }, global: { fetch },
  });
  return { client, rows, requests };
}
