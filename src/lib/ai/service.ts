import 'server-only';

const { AI_SERVICE_URL, AI_SERVICE_TOKEN } = process.env;

/** Without the service, Ask AI blocks show their contact buttons only. */
export const isAiConfigured = Boolean(AI_SERVICE_URL && AI_SERVICE_TOKEN);

/** The answer when it is a success or today's ceiling (429). Null when the service is not set up or cannot be reached. */
export async function callAiService(path: string, timeoutMs: number, body?: unknown): Promise<Response | null> {
  if (!isAiConfigured) return null;
  try {
    const response = await fetch(new URL(path, AI_SERVICE_URL), {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${AI_SERVICE_TOKEN}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    // 429 in JSON is today's ceiling, which only some callers tell apart; Cloud Run's own 429 is not JSON
    if (response.ok || (response.status === 429 && response.headers.get('Content-Type')?.includes('json'))) return response;
    console.error('AI service answered', response.status, path);
  } catch (error) {
    console.error('AI service cannot be reached', path, error);
  }
  return null;
}
