import { test } from 'node:test';
import assert from 'node:assert/strict';
import decorate from './guides-answers.js';

class Element {
  constructor() { this.children = []; this.textContent = ''; this.listeners = {}; }
  setAttribute() {}
  addEventListener(type, handler) { this.listeners[type] = handler; }
  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
}

test('opens chat or submits the authored question only when the widget is ready', () => {
  const events = [];
  let openCount = 0;
  let ready = false;
  const launcher = {};
  const root = { querySelector: (selector) => (selector === '.fb-launcher' ? launcher : null) };
  globalThis.window = { FlamebackWidget: { open: () => { openCount += 1; } } };
  globalThis.document = {
    createElement: () => new Element(),
    getElementById: () => root,
    dispatchEvent: (event) => events.push(event),
  };
  globalThis.getComputedStyle = () => ({ display: ready ? 'flex' : 'none' });
  globalThis.CustomEvent = class { constructor(type, options) { this.type = type; this.detail = options.detail; } };
  const row = (label, question = '') => ({ children: [{ textContent: label }, { textContent: question }] });
  const block = new Element();
  block.children = [row('Open chat'), row('Ask about reuse', 'How is content reused?')];
  decorate(block);
  const [controls, status] = block.children;
  controls.children[0].listeners.click();
  assert.match(status.textContent, /not ready/i);
  assert.equal(openCount, 0);
  ready = true;
  controls.children[0].listeners.click();
  controls.children[1].listeners.click();
  assert.equal(openCount, 1);
  assert.equal(events[0].type, 'fb-widget-ask');
  assert.equal(events[0].detail.question, 'How is content reused?');
  assert.equal(status.textContent, '');
});

test('questions also work when the chat frame is already open', () => {
  const events = [];
  const launcher = {};
  const frame = {};
  const root = { querySelector: (selector) => (selector === '.fb-launcher' ? launcher : frame) };
  globalThis.window = { FlamebackWidget: {} };
  globalThis.document = {
    createElement: () => new Element(),
    getElementById: () => root,
    dispatchEvent: (event) => events.push(event),
  };
  globalThis.getComputedStyle = (element) => ({ display: element === frame ? 'block' : 'none' });
  globalThis.CustomEvent = class { constructor(type, options) { this.type = type; this.detail = options.detail; } };
  const block = new Element();
  block.children = [{ children: [{ textContent: 'Ask' }, { textContent: 'Test question' }] }];
  decorate(block);
  block.children[0].children[0].listeners.click();
  assert.equal(events[0].detail.question, 'Test question');
});
