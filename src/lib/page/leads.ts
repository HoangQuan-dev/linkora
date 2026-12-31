'use server';

import { z } from 'zod';
import { createServerSupabase } from '@/lib/supabase/server';
import { LEAD_STATUSES, type ActionResult, type Lead, type LeadMessage, type LeadStatus } from './types';

// The database rules show owners their own requests only

const PAGE_SIZE = 20;
const idSchema = z.uuid();
const statusSchema = z.enum(LEAD_STATUSES);
const pagesSchema = z.number().int().min(1).max(45);

const fail = (error: 'invalid' | 'unavailable') => ({ ok: false, error }) as const;

/** The newest requests, `pages` times 20 of them. */
export async function listLeads(pageId: string, status: LeadStatus | null, pages: number): Promise<ActionResult<{ leads: Lead[]; hasMore: boolean }>> {
  const input = z.object({ pageId: idSchema, status: statusSchema.nullable(), pages: pagesSchema }).safeParse({ pageId, status, pages });
  if (!input.success) return fail('invalid');
  const size = input.data.pages * PAGE_SIZE;
  const supabase = await createServerSupabase();
  let query = supabase.from('leads').select('id, name, contact, answers, status, consented_at, conversation_id').eq('page_id', input.data.pageId);
  if (input.data.status) query = query.eq('status', input.data.status);
  // One more than shown tells whether there are others
  const { data, error } = await query.order('consented_at', { ascending: false }).range(0, size);
  if (error) return fail('unavailable');
  const leads = data.slice(0, size).map(
    (row): Lead => ({
      id: row.id,
      name: row.name,
      contact: row.contact,
      answers: row.answers as Lead['answers'],
      status: row.status as LeadStatus,
      consentedAt: row.consented_at,
      hasConversation: row.conversation_id !== null,
    }),
  );
  return { ok: true, data: { leads, hasMore: data.length > size } };
}

export async function countNewLeads(pageId: string): Promise<ActionResult<number>> {
  if (!idSchema.safeParse(pageId).success) return fail('invalid');
  const supabase = await createServerSupabase();
  const { count, error } = await supabase.from('leads').select('id', { count: 'exact', head: true }).eq('page_id', pageId).eq('status', 'new');
  return error ? fail('unavailable') : { ok: true, data: count ?? 0 };
}

/** The conversation up to the moment the visitor agreed to share it. */
export async function getLeadMessages(leadId: string): Promise<ActionResult<LeadMessage[]>> {
  if (!idSchema.safeParse(leadId).success) return fail('invalid');
  const supabase = await createServerSupabase();
  const lead = await supabase.from('leads').select('conversation_id, consented_at').eq('id', leadId).maybeSingle();
  if (lead.error) return fail('unavailable');
  if (!lead.data?.conversation_id) return { ok: true, data: [] };
  const { data, error } = await supabase
    .from('messages')
    .select('role, content')
    .eq('conversation_id', lead.data.conversation_id)
    .lte('created_at', lead.data.consented_at)
    .order('id');
  if (error) return fail('unavailable');
  return { ok: true, data: data.map(({ role, content }) => ({ role: role as LeadMessage['role'], text: content })) };
}

export async function setLeadStatus(leadId: string, status: LeadStatus): Promise<ActionResult<null>> {
  if (!idSchema.safeParse(leadId).success || !statusSchema.safeParse(status).success) return fail('invalid');
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from('leads').update({ status }).eq('id', leadId).select('id');
  return error || !data.length ? fail('unavailable') : { ok: true, data: null };
}

/** The conversation is deleted too: it holds the same personal details. */
export async function deleteLead(leadId: string): Promise<ActionResult<null>> {
  if (!idSchema.safeParse(leadId).success) return fail('invalid');
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc('delete_lead', { p_lead_id: leadId });
  return error ? fail('unavailable') : { ok: true, data: null };
}
