import type { ReportReason } from '@/lib/page/reports';
import type { PageDraft } from '@/lib/page/schema';

export const PAGE_FILTERS = ['all', 'reported', 'hidden'] as const;
export type PageFilter = (typeof PAGE_FILTERS)[number];
export const PAGES_SHOWN = 50;

export type AdminOverview = { openReports: number; pages: number; hidden: number };
export type AdminPageRow = {
  id: string;
  username: string | null;
  /** Null for a page that was never published. */
  title: string | null;
  email: string;
  state: 'live' | 'hidden' | 'unpublished';
  reports: number;
};
export type AdminPage = {
  id: string;
  username: string | null;
  email: string;
  createdAt: string;
  hiddenAt: string | null;
  hiddenReason: string | null;
  publishedAt: string | null;
  published: PageDraft | null;
  /** Of the last 30 days, as is `aiMessages`. */
  views: number;
  aiMessages: number;
  reports: { reason: ReportReason; details: string; createdAt: string; isOlderVersion: boolean }[];
};
export type AdminAiUsage = {
  daily: { date: string; tokens: number }[];
  pages: { id: string; username: string | null; requests: number; tokens: number }[];
};
export type AdminInvite = { email: string; createdAt: string; hasAccount: boolean };
