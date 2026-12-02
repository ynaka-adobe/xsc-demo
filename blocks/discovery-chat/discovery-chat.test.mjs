import { test } from 'node:test';
import assert from 'node:assert/strict';
import decorateChat, { landingUrl } from './discovery-chat.js';
import decorateSearch from '../discovery-search/discovery-search.js';

function node(tag = 'div', value = '') {
  return {
    tag,
    textContent: value,
    children: [],
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute(name, content) { this[name] = content; },
    querySelector() { return null; },
  };
}

function block(rows) {
  return { children: rows.map((row) => ({ children: row.map((value) => node('div', value)) })),
    replaceChildren(...children) { this.children = children; } };
}

function descendants(root) {
  return [root, ...root.children.flatMap(descendants)];
}

test('preserves SureSmile tracking and leaves external customer URLs untagged', () => {
  assert.equal(landingUrl('/en-us/', 'ortho', 'chatgpt'),
    'https://suresmile.ynaka-adobe.com/en-us/?demo_audience=ortho&demo_source=chatgpt');
  assert.equal(landingUrl('https://www.winnebago.com/', 'rv', 'chatgpt'),
    'https://www.winnebago.com/');
});

test('renders custom RV labels and links while retaining SureSmile defaults', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  globalThis.document = { createElement: (tag) => node(tag) };
  globalThis.window = { location: { search: '' } };
  try {
    const rv = block([
      ['audience', 'rv', 'RV', 'Question?', 'Answer.', 'https://www.winnebago.com/'],
      ['heading', 'Camper vans to explore'],
      ['cta', 'Explore Winnebago'],
      ['featured', 'Travato', 'Winnebago'],
    ]);
    decorateChat(rv);
    const rvNodes = descendants(rv);
    assert.ok(rvNodes.some((n) => n.textContent === 'Camper vans to explore'));
    const rvLink = rvNodes.find((n) => n.textContent === 'Explore Winnebago');
    assert.equal(rvLink.href, 'https://www.winnebago.com/');
    assert.ok(rvNodes.some((n) => n.textContent?.includes('Illustrative simulation only')));

    const original = block([
      ['audience', 'ortho', 'Ortho', 'Question?', 'Answer.', '/en-us/'],
      ['featured', 'SureSmile', 'Dentsply Sirona'],
    ]);
    decorateChat(original);
    const originalNodes = descendants(original);
    assert.ok(originalNodes.some((n) => n.textContent === 'Clear aligner offerings to explore'));
    assert.equal(originalNodes.find((n) => n.textContent === 'Explore SureSmile').href,
      'https://suresmile.ynaka-adobe.com/en-us/?demo_audience=ortho&demo_source=chatgpt');

    const search = block([
      ['audience', 'rv', 'RV', 'Search phrase', 'Overview', 'https://www.granddesignrv.com/'],
      ['featured', 'Grand Design RV', 'Imagine XLS', 'Travel trailers'],
    ]);
    decorateSearch(search);
    assert.equal(descendants(search).find((n) => n.textContent === 'Imagine XLS').href,
      'https://www.granddesignrv.com/');
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
  }
});
