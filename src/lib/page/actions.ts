'use server';

import { z } from 'zod';
import type { Json } from '@/lib/supabase/database.types';
import { createServerSupabase } from '@/lib/supabase/server';
import { learnPage } from './knowledge';
import { emptyDraft, LIMITS, pageDraftSchema, type PageDraft } from './schema';
import type { ActionError, ActionResult, OwnerPage, PageStats, StatsDays } from './types';
import { parseUsername } from './username';

type Supabase = Awaited<ReturnType<typeof createServerSupabase>>;
type Owner = { id: string; email?: string };

const pageIdSchema = z.uuid();
const revisionSchema = z.number().int().nonnegative();
const daysSchema = z.literal([7, 30, 90]);

const DATABASE_ERRORS: Record<string, ActionError> = {
  revision_conflict: 'conflict',
  // The browser is now signed in to another account
  page_not_found: 'signed_out',
  username_required: 'username_required',
};

const fail = (error: ActionError) => ({ ok: false, error }) as const;

function databaseError(error: { code?: string; message: string }) {
  if (error.code === '23505') return fail('username_taken');
  const known = DATABASE_ERRORS[error.message];
  if (known) return fail(known);
  console.error('Database error', error);
  return fail('unavailable');
}

async function asOwner<T>(run: (supabase: Supabase, owner: Owner) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.getUser();
  if (data.user) return run(supabase, data.user);
  if (error?.name === 'AuthRetryableFetchError') return fail('unavailable');
  return fail('signed_out');
}

export async function getOrCreateOwnerPage(): Promise<ActionResult<{ page: OwnerPage; user: { id: string; email: string } }>> {
  return asOwner(async (supabase, owner) => {
    const find = () =>
      supabase
        .from('pages')
        .select('id, username, title, bio, avatar_url, theme, revision, published_revision, published_version_id, blocks (id, type, content, is_visible, position)')
        .eq('owner_id', owner.id)
        .order('position', { referencedTable: 'blocks' })
        // React reuses identical reads within one render; a signal opts out, so the read after the insert is fresh
        .abortSignal(new AbortController().signal)
        .maybeSingle();

    let { data: page, error } = await find();
    if (!page && !error) {
      const title = owner.email?.split('@')[0].slice(0, LIMITS.title) || 'Linkora';
      const created = await supabase.from('pages').insert({ owner_id: owner.id, title, theme: emptyDraft().theme });
      // 23505: another tab created it at the same moment
      if (created.error && created.error.code !== '23505') return databaseError(created.error);
      ({ data: page, error } = await find());
    }
    if (error) return databaseError(error);
    if (!page) return fail('unavailable');

    let publishedVersion: number | null = null;
    if (page.published_version_id) {
      const version = await supabase.from('page_versions').select('version_number').eq('id', page.published_version_id).single();
      if (version.error) return databaseError(version.error);
      publishedVersion = version.data.version_number;
    }

    const draft = pageDraftSchema.safeParse({
      title: page.title,
      bio: page.bio,
      avatarUrl: page.avatar_url,
      theme: page.theme,
      blocks: page.blocks.map(({ id, type, content, is_visible }) => ({ id, type, content, isVisible: is_visible })),
    });
    if (!draft.success) {
      console.error('Stored draft is invalid', page.id, draft.error);
      return fail('unavailable');
    }
    return {
      ok: true,
      data: {
        user: { id: owner.id, email: owner.email ?? '' },
        page: {
          pageId: page.id,
          username: page.username,
          revision: page.revision,
          publishedVersion,
          hasUnpublishedChanges: publishedVersion !== null && page.published_revision !== page.revision,
          draft: draft.data,
        },
      },
    };
  });
}

export async function saveDraft(pageId: string, expectedRevision: number, draft: PageDraft, editorId: string): Promise<ActionResult<{ revision: number }>> {
  const input = z
    .object({ pageId: pageIdSchema, revision: revisionSchema, draft: pageDraftSchema, editorId: z.uuid() })
    .safeParse({ pageId, revision: expectedRevision, draft, editorId });
  if (!input.success) return fail('invalid');
  return asOwner(async (supabase) => {
    const { data, error } = await supabase.rpc('save_draft', {
      p_page_id: input.data.pageId,
      p_expected_revision: input.data.revision,
      p_draft: input.data.draft as Json,
      p_editor_id: input.data.editorId,
    });
    return error ? databaseError(error) : { ok: true, data: { revision: data } };
  });
}

/** Only for a page that was never edited, so an import cannot overwrite work. */
export async function importLegacyPage(pageId: string, legacyProfileId: string, draft: PageDraft): Promise<ActionResult<{ revision: number }>> {
  if (!z.uuid().safeParse(legacyProfileId).success) return fail('invalid');
  const saved = await saveDraft(pageId, 0, draft, crypto.randomUUID());
  if (!saved.ok) return saved;
  return asOwner(async (supabase) => {
    const { error } = await supabase.from('pages').update({ legacy_profile_id: legacyProfileId }).eq('id', pageId);
    // The content is already imported; without this only the old link does not redirect
    if (error) console.error('Could not keep the old page id', error);
    return saved;
  });
}

export async function setUsername(pageId: string, input: string): Promise<ActionResult<{ username: string }>> {
  const parsed = parseUsername(String(input));
  if (!parsed.ok || !pageIdSchema.safeParse(pageId).success) return fail('invalid');
  return asOwner(async (supabase) => {
    const { data, error } = await supabase.from('pages').update({ username: parsed.username }).eq('id', pageId).select('id');
    if (error) return databaseError(error);
    return data.length ? { ok: true, data: { username: parsed.username } } : fail('unavailable');
  });
}

export async function publishPage(pageId: string, expectedRevision: number): Promise<ActionResult<{ version: number }>> {
  if (!pageIdSchema.safeParse(pageId).success || !revisionSchema.safeParse(expectedRevision).success) return fail('invalid');
  return asOwner(async (supabase) => {
    const { data, error } = await supabase.rpc('publish_page', { p_page_id: pageId, p_expected_revision: expectedRevision });
    if (error) return databaseError(error);
    await learnPage(pageId);
    return { ok: true, data: { version: data } };
  });
}

export async function getPageStats(pageId: string, days: StatsDays, timezone: string): Promise<ActionResult<PageStats>> {
  if (!pageIdSchema.safeParse(pageId).success || !daysSchema.safeParse(days).success) return fail('invalid');
  return asOwner(async (supabase) => {
    const { data, error } = await supabase.rpc('get_page_stats', { p_page_id: pageId, p_days: days, p_timezone: timezone });
    return error ? databaseError(error) : { ok: true, data: data as unknown as PageStats };
  });
}
