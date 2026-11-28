import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { location: { search: '' }, hlx: { rum: { isSelected: false } } };
globalThis.document = { querySelector: () => null };
const { default: loadGuidesWidget } = await import('./guides-widget.js');

function mockDocument(key, { discoveryChat = false, existing = false, fail = false } = {}) {
  const scripts = [];
  return {
    scripts,
    head: {
      querySelectorAll: () => (key ? [{ content: key }] : []),
      append(script) {
        scripts.push(script);
        if (fail) script.onerror();
        else script.onload();
      },
    },
    querySelector(selector) {
      if (selector === '.discovery-chat, #fb-widget-loader-root') return discoveryChat ? {} : null;
      if (selector.startsWith('script[src^=')) return existing || scripts.length ? {} : null;
      return null;
    },
    createElement() {
      return { setAttribute(name, value) { this[name] = value; } };
    },
  };
}

test('only loads the official widget for a configured key and avoids duplicates', async () => {
  globalThis.document = mockDocument('public-example-key');
  await loadGuidesWidget();
  await loadGuidesWidget();
  assert.equal(document.scripts.length, 1);
  const script = document.scripts[0];
  const url = new URL(script.src);
  assert.equal(`${url.origin}${url.pathname}`, 'https://guidesai.adobe.io/widget/flameback-widget-loader.js');
  assert.equal(url.searchParams.get('apiKey'), 'public-example-key');
  assert.equal(script.defer, '');
});

test('does not request a widget without a usable key or alongside existing chat', async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    for (const [key, options] of [
      ['', {}], ['fb_sk_****', {}], ['<masked>', {}],
      ['public-example-key', { discoveryChat: true }],
      ['public-example-key', { existing: true }],
    ]) {
      globalThis.document = mockDocument(key, options);
      await loadGuidesWidget();
      assert.equal(document.scripts.length, 0);
    }
  } finally {
    console.error = originalError;
  }
});

test('reports a loader failure without exposing the key', async () => {
  globalThis.document = mockDocument('public-example-key', { fail: true });
  const messages = [];
  const originalError = console.error;
  console.error = (...args) => messages.push(args.join(' '));
  try {
    await loadGuidesWidget();
    assert.deepEqual(messages, ['[guides-widget] Failed to load the widget script.']);
  } finally {
    console.error = originalError;
  }
});
