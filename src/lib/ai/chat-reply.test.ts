import { expect, it } from 'vitest';
import { readChatReply } from './chat-reply';

const answer = { kind: 'answer', text: 'Giá 5.000.000đ', sources: [{ title: 'Gói cưới', blockId: 'b1', pageNumber: null }] };

function streamed(...parts: string[]) {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) {
      parts.forEach((part) => controller.enqueue(encoder.encode(part)));
      controller.close();
    },
  }));
}

it('reads the answer after the status', async () => {
  const body = `event: status\ndata: {"state":"answering"}\n\nevent: answer\ndata: ${JSON.stringify(answer)}\n\n`;
  expect(await readChatReply(streamed(body))).toEqual({ ok: true, answer });
  const middle = body.indexOf('Giá') + 1;
  expect(await readChatReply(streamed(body.slice(0, middle), body.slice(middle)))).toEqual({ ok: true, answer });
});

it('reports the reason of an error', async () => {
  expect(await readChatReply(streamed('event: error\ndata: {"reason":"limit_page"}\n\n'))).toEqual({ ok: false, reason: 'limit_page' });
});

it('reports a stream that stops halfway, a failed request and an unknown reply', async () => {
  expect(await readChatReply(streamed('event: status\ndata: {}\n\nevent: ans'))).toEqual({ ok: false, reason: 'failed' });
  expect(await readChatReply(new Response(null, { status: 503 }))).toEqual({ ok: false, reason: 'unavailable' });
  expect(await readChatReply(streamed('event: error\ndata: {"reason":"new"}\n\n'))).toEqual({ ok: false, reason: 'failed' });
});
