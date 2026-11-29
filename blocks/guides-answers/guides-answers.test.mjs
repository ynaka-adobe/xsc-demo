import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestAnswer } from './guides-answers.js';

test('sends a new question and continues using the returned conversation id', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ answer: 'Answer', conversation_id: 'conversation-1' }) };
  };
  try {
    const first = await requestAnswer('First?', undefined);
    await requestAnswer('Follow-up?', first.conversation_id);
    assert.equal(calls[0].url, '/api/guides-ai/answer');
    assert.deepEqual(calls[0].body, { question: 'First?', new_conversation: true });
    assert.deepEqual(calls[1].body, { question: 'Follow-up?', conversation_id: 'conversation-1' });
    assert.equal(calls[0].headers['Content-Type'], 'application/json');
    assert.ok(calls[0].signal instanceof AbortSignal);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects failed and malformed proxy responses', async () => {
  const originalFetch = globalThis.fetch;
  try {
    for (const response of [
      { ok: false },
      { ok: true, json: async () => ({ answer: 'Answer' }) },
      { ok: true, json: async () => ({ answer: '', conversation_id: 'id' }) },
      { ok: true, json: async () => ({ answer: 'Answer', conversation_id: 'id', final_document_list: {} }) },
    ]) {
      globalThis.fetch = async () => response;
      await assert.rejects(requestAnswer('Question?'));
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
