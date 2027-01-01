import { afterEach, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function answerOf(response: Response) {
  vi.stubEnv('AI_SERVICE_URL', 'http://ai.test');
  vi.stubEnv('AI_SERVICE_TOKEN', 'token');
  vi.stubGlobal('fetch', async () => response);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { callAiService } = await import('./service');
  return callAiService('/v1/ceiling', 1000);
}

test('the 429 of the service is passed on, the one of the host is a failure', async () => {
  expect((await answerOf(Response.json({ detail: 'ceiling' }, { status: 429 })))?.status).toBe(429);
  expect(await answerOf(new Response('Rate exceeded.', { status: 429, headers: { 'Content-Type': 'text/html' } }))).toBeNull();
});
