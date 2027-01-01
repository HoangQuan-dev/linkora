export const REPORT_REASONS = ['scam', 'impersonation', 'inappropriate', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_LIMIT = 500;
