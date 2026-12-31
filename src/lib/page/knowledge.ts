'use server';

import { after } from 'next/server';
import { z } from 'zod';
import { callAiService, isAiConfigured } from '@/lib/ai/service';
import { createServerSupabase } from '@/lib/supabase/server';
import type { ActionResult, Knowledge, KnowledgeFile } from './types';

type Supabase = Awaited<ReturnType<typeof createServerSupabase>>;

const BUCKET = 'knowledge-files';
const LINK_SECONDS = 600;
const INDEX_TIMEOUT_MS = 280_000;
// A run that takes longer was cut off
const STUCK_MS = 5 * 60_000;

const fail = (error: 'invalid' | 'unavailable' | 'signed_out') => ({ ok: false, error }) as const;

export async function getKnowledge(pageId: string): Promise<ActionResult<Knowledge>> {
  if (!z.uuid().safeParse(pageId).success) return fail('invalid');
  const supabase = await createServerSupabase();
  const [page, files, index] = await Promise.all([
    supabase.from('pages').select('published_version_id').eq('id', pageId).maybeSingle(),
    supabase.from('knowledge_files').select('id, name, status, error').eq('page_id', pageId).order('slot'),
    supabase.from('knowledge_indexes').select('version_id, status, updated_at').eq('page_id', pageId).maybeSingle(),
  ]);
  if (page.error || files.error || index.error) return fail('unavailable');
  if (!page.data) return fail('signed_out');

  async function state(): Promise<Knowledge['state']> {
    const versionId = page.data?.published_version_id;
    if (!isAiConfigured) return 'off';
    if (!versionId) return 'unpublished';
    const version = await supabase.from('page_versions').select('snapshot').eq('id', versionId).single();
    const { blocks } = (version.data?.snapshot ?? { blocks: [] }) as { blocks: { type: string }[] };
    if (blocks.every((block) => block.type !== 'ai')) return 'unpublished';
    if (index.data?.version_id !== versionId) return 'outdated';
    const isStuck = index.data.status === 'indexing' && Date.now() - Date.parse(index.data.updated_at) > STUCK_MS;
    return isStuck ? 'failed' : (index.data.status as Knowledge['state']);
  }
  return { ok: true, data: { state: await state(), files: files.data as KnowledgeFile[], updatedAt: index.data?.updated_at ?? null } };
}

/** Starts after the reply is sent, so nobody waits for it. */
export async function learnPage(pageId: string): Promise<void> {
  if (!isAiConfigured || !z.uuid().safeParse(pageId).success) return;
  const supabase = await createServerSupabase();
  // Only the owner sees this row
  const { data: page } = await supabase.from('pages').select('published_version_id').eq('id', pageId).maybeSingle();
  if (!page?.published_version_id) return;
  const files = await createLinks(supabase, pageId);
  after(() => callAiService('/v1/index', INDEX_TIMEOUT_MS, { pageId, files }));
}

async function createLinks(supabase: Supabase, pageId: string) {
  const { data: files } = await supabase.from('knowledge_files').select('id, path').eq('page_id', pageId);
  if (!files?.length) return [];
  const { data: links } = await supabase.storage.from(BUCKET).createSignedUrls(files.map(({ path }) => path), LINK_SECONDS);
  return files.flatMap(({ id, path }) => {
    const url = links?.find((link) => link.path === path)?.signedUrl;
    return url ? [{ id, url }] : [];
  });
}

/** The file is already in storage; this makes it part of the page's knowledge. */
export async function addKnowledgeFile(pageId: string, name: string, path: string): Promise<ActionResult<null>> {
  const input = z.object({ pageId: z.uuid(), name: z.string().trim().min(1).max(200), path: z.string().max(200) }).safeParse({ pageId, name, path });
  if (!input.success) return fail('invalid');
  const supabase = await createServerSupabase();
  const { data: files, error } = await supabase.from('knowledge_files').select('slot').eq('page_id', pageId);
  if (error) return fail('unavailable');
  const slot = [1, 2, 3].find((number) => files.every((file) => file.slot !== number));
  if (!slot) return fail('invalid');
  const added = await supabase.from('knowledge_files').insert({ page_id: pageId, slot, name: input.data.name, path });
  if (added.error) return fail('unavailable');
  await learnPage(pageId);
  return { ok: true, data: null };
}

export async function removeKnowledgeFile(pageId: string, fileId: string): Promise<ActionResult<null>> {
  if (!z.uuid().safeParse(fileId).success) return fail('invalid');
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from('knowledge_files').delete().eq('id', fileId).eq('page_id', pageId).select('path');
  if (error || !data.length) return fail('unavailable');
  const removed = await supabase.storage.from(BUCKET).remove(data.map(({ path }) => path));
  // The AI no longer uses the file; only its stored copy is left
  if (removed.error) console.error('Could not delete a knowledge file', removed.error);
  await learnPage(pageId);
  return { ok: true, data: null };
}
