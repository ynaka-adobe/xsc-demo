import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendAnswer, requestAnswer } from './guides-answers.js';

test('renders answer formatting without interpreting model HTML or unsafe links', () => {
  const originalDocument = globalThis.document;
  const node = (tag, text = '') => ({
    tag,
    text,
    children: [],
    append(...children) { this.children.push(...children); },
  });
  globalThis.document = {
    createElement: (tag) => node(tag),
    createTextNode: (text) => node('#text', text),
  };
  try {
    const answer = node('div');
    appendAnswer(answer, '**Important** <img src=x onerror=alert(1)>\n\n- *First* item\n- [Guide](https://example.com)\n\n[bad](javascript:alert(1))');
    assert.deepEqual(answer.children.map((child) => child.tag), ['p', 'ul', 'p']);
    assert.equal(answer.children[0].children[1].tag, 'strong');
    assert.equal(answer.children[0].children[2].text, ' <img src=x onerror=alert(1)>');
    assert.equal(answer.children[1].children[0].children[1].tag, 'em');
    const link = answer.children[1].children[1].children[1];
    assert.equal(link.href, 'https://example.com');
    assert.equal(link.rel, 'noopener noreferrer');
    assert.equal(answer.children[2].children[0].text, '[bad](javascript:alert(1))');
  } finally {
    globalThis.document = originalDocument;
  }
});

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
