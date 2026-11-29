import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { location: { search: '' }, hlx: { rum: { isSelected: false } } };
globalThis.document = { querySelector: () => null };
const { default: loadGuidesWidget } = await import('./guides-widget.js');

function mockDocument(key, {
  discoveryChat = false, inlineChat = false, existing = false, fail = false, fromHome = false,
} = {}) {
  const scripts = [];
  return {
    scripts,
    head: {
      querySelectorAll: (selector) => {
        const content = selector.includes('guides-ai-widget-from-home') ? (fromHome ? 'true' : '') : key;
        return content ? [{ content }] : [];
      },
      append(script) {
        scripts.push(script);
        if (fail) script.onerror();
        else script.onload();
      },
    },
    querySelector(selector) {
      if (selector === '.discovery-chat, .guides-answers, #fb-widget-loader-root') {
        return discoveryChat || inlineChat ? {} : null;
      }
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

test('uses the home page key only when explicitly configured', async () => {
  globalThis.document = mockDocument('', { fromHome: true });
  const originalFetch = globalThis.fetch;
  const originalParser = globalThis.DOMParser;
  let requested;
  globalThis.fetch = async (path) => {
    requested = path;
    return { ok: true, text: async () => 'home HTML' };
  };
  globalThis.DOMParser = class {
    parseFromString() { return mockDocument('home-public-key'); }
  };
  try {
    await loadGuidesWidget();
    assert.equal(requested, '/');
    assert.equal(new URL(document.scripts[0].src).searchParams.get('apiKey'), 'home-public-key');
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.DOMParser = originalParser;
  }
});

test('prefers an explicitly configured page key over the home page', async () => {
  globalThis.document = mockDocument('page-public-key', { fromHome: true });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Home page must not be fetched'); };
  try {
    await loadGuidesWidget();
    assert.equal(new URL(document.scripts[0].src).searchParams.get('apiKey'), 'page-public-key');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('reports an unavailable home configuration without loading a widget', async () => {
  globalThis.document = mockDocument('', { fromHome: true });
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const messages = [];
  globalThis.fetch = async () => ({ ok: false });
  console.error = (...args) => messages.push(args.join(' '));
  try {
    await loadGuidesWidget();
    assert.equal(document.scripts.length, 0);
    assert.deepEqual(messages, ['[guides-widget] Could not read the home page widget configuration.']);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test('does not request a widget without a usable key or alongside existing chat', async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    for (const [key, options] of [
      ['', {}], ['fb_sk_****', {}], ['<masked>', {}],
      ['public-example-key', { discoveryChat: true }],
      ['public-example-key', { inlineChat: true }],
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
