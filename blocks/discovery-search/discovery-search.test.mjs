/* eslint-env node, es2021 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import decorate from './discovery-search.js';

const phrase = 'which Winnebago models have Winnebago Connect?';

function node(value = '') {
  return {
    textContent: value,
    children: [],
    classList: { add() {} },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    querySelector() { return null; },
  };
}

function run(pathname, reducedMotion = false) {
  const timers = [];
  globalThis.document = { createElement: () => node() };
  globalThis.window = {
    location: { pathname, search: '?audience=new-shopper' },
    matchMedia: () => ({ matches: reducedMotion }),
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
  };
  const block = node();
  block.children = [
    ['audience', 'new-shopper', 'New shopper', phrase, 'Overview', 'https://winnebago.xsc.demo.adobe.com/'],
    ['featured', 'Winnebago', 'Explore Winnebago', 'Description'],
  ].map((row) => ({ children: row.map((value) => node(value)) }));
  decorate(block);
  const [shell] = block.children;
  const [top, tabs, ai, results] = shell.children;
  return {
    searchBox: top.children[1], tabs, ai, results, timers,
  };
}

test('Winnebago search types the query before revealing the results', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  try {
    const {
      searchBox, tabs, ai, results, timers,
    } = run('/customer-demo/winnebago/search');
    assert.equal(searchBox.textContent, '');
    assert.ok([tabs, ai, results].every((element) => element.hidden));
    assert.equal(timers[0].delay, 650);
    timers.shift().callback();
    assert.equal(searchBox.textContent, 'w');
    assert.equal(timers[0].delay, 65);
    while (searchBox.textContent !== phrase) timers.shift().callback();
    assert.ok([tabs, ai, results].every((element) => element.hidden));
    assert.equal(timers[0].delay, 450);
    timers.shift().callback();
    assert.ok([tabs, ai, results].every((element) => !element.hidden));
    assert.equal(
      results.children[0].children[0].children[1].children[0].href,
      'https://winnebago.xsc.demo.adobe.com/',
    );
    assert.equal(timers.length, 0);
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
  }
});

test('reduced motion and other search demos show results immediately', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  try {
    [
      ['/customer-demo/winnebago/search', true],
      ['/customer-demo/grand-design-rv/search', false],
    ].forEach(([path, reduced]) => {
      const {
        searchBox, tabs, ai, results, timers,
      } = run(path, reduced);
      assert.equal(searchBox.textContent, phrase);
      assert.ok([tabs, ai, results].every((element) => !element.hidden));
      assert.equal(timers.length, 0);
    });
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
  }
});
