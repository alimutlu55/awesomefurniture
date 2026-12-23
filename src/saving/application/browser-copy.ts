import type { SessionDraft } from './session-autosave';

/** What a person is told when a design opens without the browser's copy of it. */
export const UNREADABLE_COPY = 'The previous browser draft could not be read. It is still stored.';

/** The browser could not keep its copy of a design: its storage is full, or switched off. */
export class BrowserCopyError extends Error {}

export interface BrowserCopies {
  write(draft: SessionDraft, activate?: boolean): Promise<void>;
  /** Drops the copy only: the design itself is not deleted. */
  discard(id: string): void;
}

/** Writes the browser's copy. With no room for it, answers with the error: whether that matters is up to the cloud save. */
export async function tryCopy(copies: BrowserCopies, draft: SessionDraft): Promise<BrowserCopyError | null> {
  try { await copies.write(draft, false); return null; } catch (error) {
    if (error instanceof BrowserCopyError) return error;
    throw error;
  }
}

/**
 * Keeps the browser's copy of a design the cloud holds. With no room for it, the older copy goes too: it would open in
 * place of the newer cloud design, or come back as a "Recovered copy".
 */
export async function copySaved(copies: BrowserCopies, draft: SessionDraft): Promise<void> {
  if (await tryCopy(copies, draft)) copies.discard(draft.document.id);
}
