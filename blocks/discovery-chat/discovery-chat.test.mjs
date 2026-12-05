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

test('Winnebago owner chat types, thinks, then streams the answer before resources', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  const originalNow = Date.now;
  let now = 0;
  Date.now = () => now;
  const timers = [];
  globalThis.document = { createElement: (tag) => node(tag) };
  globalThis.window = {
    location: { pathname: '/customer-demo/winnebago/chatgpt', search: '?audience=existing-owner' },
    matchMedia: () => ({ matches: false }),
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
  };
  const prompt = 'I already own a Winnebago. Can I add Winnebago Connect to my RV, and how can I check if my model supports it?';
  const answer = 'Compatibility depends on your specific RV and its equipment.';
  try {
    const chat = block([
      ['audience', 'existing-owner', 'Owner', prompt, answer, 'https://winnebago.xsc.demo.adobe.com/'],
      ['featured', 'Winnebago Connect', 'Winnebago'],
    ]);
    decorateChat(chat);
    const [, thread] = chat.children[0].children;
    const [user, thinking, reply] = thread.children;
    const [answerNode, heading, resources] = reply.children;
    assert.ok(user.hidden && thinking.hidden && reply.hidden);
    assert.equal(timers[0].delay, 650);
    now += timers[0].delay;
    timers.shift().callback();
    assert.equal(user.textContent, 'I');
    assert.ok(thinking.hidden && reply.hidden);
    while (user.textContent !== prompt) {
      now += timers[0].delay;
      timers.shift().callback();
    }
    assert.equal(thinking.hidden, false);
    assert.equal(reply.hidden, true);
    now += 1500;
    timers.shift().callback();
    assert.ok(thinking.hidden && !reply.hidden && heading.hidden && resources.hidden);
    assert.equal(answerNode.textContent, answer.slice(0, 8));
    while (timers.length) {
      now += timers[0].delay;
      timers.shift().callback();
    }
    assert.equal(answerNode.textContent, answer);
    assert.equal(heading.hidden, false);
    assert.equal(resources.hidden, false);
    assert.equal(descendants(resources).find((n) => n.textContent === 'Explore SureSmile').href,
      'https://winnebago.xsc.demo.adobe.com/');
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
    Date.now = originalNow;
  }
});

test('reduced motion and other chat demos show complete content immediately', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  globalThis.document = { createElement: (tag) => node(tag) };
  try {
    [
      ['/customer-demo/winnebago/chatgpt', true],
      ['/customer-demo/grand-design-rv/chatgpt', false],
    ].forEach(([pathname, reduced]) => {
      const timers = [];
      globalThis.window = {
        location: { pathname, search: '?audience=existing-owner' },
        matchMedia: () => ({ matches: reduced }),
        setTimeout: (callback) => timers.push(callback),
      };
      const chat = block([
        ['audience', 'existing-owner', 'Owner', 'Question?', 'Answer.', 'https://winnebago.xsc.demo.adobe.com/'],
      ]);
      decorateChat(chat);
      const [, thread] = chat.children[0].children;
      const [user, reply] = thread.children;
      assert.equal(user.textContent, 'Question?');
      assert.equal(reply.children[0].textContent, 'Answer.');
      assert.equal(timers.length, 0);
    });
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
  }
});
