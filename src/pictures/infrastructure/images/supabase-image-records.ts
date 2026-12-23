import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { ImageEnding, ImageJob, ImageRecords } from '../../application/images/image-ports';
import { GENERATED_IMAGE_TYPES, IMAGE_STATES, RENDER_STYLES } from '../../application/projects/design-image';

const time = z.string().transform(value => new Date(value).toISOString());
const imageRow = z.object({
  id: z.string(), user_id: z.string(), business_id: z.string(), spend_id: z.string(), style: z.enum(RENDER_STYLES),
  status: z.enum(IMAGE_STATES), failure: z.string().nullable(), mime_type: z.enum(GENERATED_IMAGE_TYPES).nullable(),
  created_at: time, expires_at: time,
}).transform((row): ImageJob => ({
  id: row.id, owner: { userId: row.user_id, business: row.business_id }, spendId: row.spend_id, style: row.style,
  status: row.status, failure: row.failure, mimeType: row.mime_type, createdAt: row.created_at, expiresAt: row.expires_at,
}));
const FIELDS = 'id,user_id,business_id,spend_id,style,status,failure,mime_type,created_at,expires_at';
/** The most images one list shows, the newest first. */
const MOST = 100;

/** What `design_image_end` is told: no failure means that the image is ready. */
const ended = (id: string, ending: ImageEnding) => ending.status === 'ready'
  ? { p_image: id, p_failure: null, p_mime_type: ending.mimeType, p_expires_at: ending.expiresAt, p_usage: ending.usage }
  : { p_image: id, p_failure: ending.failure, p_mime_type: null, p_expires_at: null, p_usage: {} };

/** The image records in `public.design_images`. Needs a server-side secret key: no page reads or writes the table. */
export function createSupabaseImageRecords(client: SupabaseClient): ImageRecords {
  const images = () => client.from('design_images');
  async function jobs(asked: PromiseLike<{ data: unknown; error: unknown }>): Promise<ImageJob[]> {
    const { data, error } = await asked;
    if (error) throw error;
    return z.array(imageRow).parse(data);
  }
  return {
    read: async id => (await jobs(images().select(FIELDS).eq('id', id)))[0] ?? null,
    paidBy: async spendId => (await jobs(images().select(FIELDS).eq('spend_id', spendId)))[0] ?? null,
    async add(job) {
      const { error } = await images().insert({ id: job.id, user_id: job.owner.userId, business_id: job.owner.business, spend_id: job.spendId,
        style: job.style, status: job.status, failure: job.failure, mime_type: job.mimeType, created_at: job.createdAt, expires_at: job.expiresAt });
      if (error) throw error;
    },
    of: owner => jobs(images().select(FIELDS).eq('user_id', owner.userId).eq('business_id', owner.business)
      .order('created_at', { ascending: false }).limit(MOST)),
    end: async (id, ending) => (await jobs(client.rpc('design_image_end', ended(id, ending))))[0] ?? null,
    unfinished: orderedBefore => jobs(images().select(FIELDS).eq('status', 'making').lt('created_at', orderedBefore.toISOString()).order('created_at')),
    async remove(id) {
      const { error } = await images().delete().eq('id', id);
      if (error) throw error;
    },
    async removeExpired(now) {
      const { data, error } = await images().delete().lt('expires_at', now.toISOString()).select('id');
      if (error) throw error;
      return data.length;
    },
  };
}
