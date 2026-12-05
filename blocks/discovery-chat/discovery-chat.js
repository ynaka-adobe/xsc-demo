const SURESMILE = 'https://suresmile.ynaka-adobe.com';

function text(cell) {
  return cell?.textContent.trim() || '';
}

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

/** Tag SureSmile links for analytics without adding demo parameters to external sites. */
export function landingUrl(path, audience, source) {
  const url = new URL(path, SURESMILE);
  if (url.origin === SURESMILE) {
    url.searchParams.set('demo_audience', audience);
    url.searchParams.set('demo_source', source);
  }
  return url.toString();
}

function readRows(block) {
  return [...block.children].map((row) => {
    const cells = [...row.children];
    return { kind: text(cells[0]).toLowerCase(), cells: cells.slice(1) };
  });
}

function productCard(cells, featured, href, ctaLabel) {
  const [name, maker, list, link, media] = cells;
  const card = el('li', `discovery-chat-product${featured ? ' featured' : ''}`);
  const image = media?.querySelector('img');
  if (image) {
    const thumb = el('div', 'discovery-chat-thumb');
    thumb.append(image.cloneNode());
    card.append(thumb);
  }
  const body = el('div', 'discovery-chat-product-body');
  const title = el('h3');
  const anchor = el('a', null, text(name));
  anchor.href = href || link?.querySelector('a')?.href || '#';
  if (!featured) { anchor.target = '_blank'; anchor.rel = 'noopener noreferrer'; }
  title.append(anchor);
  body.append(title, el('p', 'discovery-chat-maker', `Manufacturer: ${text(maker)}`));
  if (list?.querySelector('ul')) body.append(list.querySelector('ul').cloneNode(true));
  if (featured) {
    const cta = el('a', 'button', ctaLabel);
    cta.href = href;
    body.append(cta);
  }
  card.append(body);
  return card;
}

/**
 * ChatGPT-style simulated conversation. One audience is shown at a time (?audience=endodontic).
 * Rows (first cell is the label): back | audience | product | featured | heading | cta.
 *  audience: id, label, question, answer, landing path or absolute URL.
 *  heading and cta: optional text overriding the SureSmile defaults.
 */
export default function decorate(block) {
  const rows = readRows(block);
  const audiences = rows.filter((row) => row.kind === 'audience');
  const wanted = (new URLSearchParams(window.location.search).get('audience') || '').toLowerCase();
  const chosen = audiences.find((row) => text(row.cells[0]).toLowerCase() === wanted)
    || audiences[0];
  if (!chosen) return;
  const [id, , question, answer, landing] = chosen.cells;
  const audience = text(id).toLowerCase();
  const back = rows.find((row) => row.kind === 'back')?.cells[0]?.querySelector('a');
  const heading = text(rows.find((row) => row.kind === 'heading')?.cells[0])
    || 'Clear aligner offerings to explore';
  const ctaLabel = text(rows.find((row) => row.kind === 'cta')?.cells[0])
    || 'Explore SureSmile';

  const shell = el('div', 'discovery-chat-shell');
  const bar = el('div', 'discovery-chat-bar');
  bar.append(el('span', 'discovery-chat-brand', 'ChatGPT'), el('span', 'discovery-chat-sim', 'Simulation'));
  if (back) {
    const link = el('a', 'discovery-chat-back', back.textContent);
    link.href = back.getAttribute('href');
    bar.append(link);
  }
  const thread = el('div', 'discovery-chat-thread');
  const user = el('div', 'discovery-chat-user', text(question));
  thread.append(user);
  const reply = el('div', 'discovery-chat-reply');
  const answerText = el('p', null, text(answer));
  const resourcesHeading = el('h2', null, heading);
  reply.append(answerText, resourcesHeading);
  const list = el('ol', 'discovery-chat-products');
  const href = landingUrl(text(landing) || '/en-us/', audience, 'chatgpt');
  rows.filter((row) => row.kind === 'product' || row.kind === 'featured').forEach((row) => {
    const featured = row.kind === 'featured';
    list.append(productCard(row.cells, featured, featured ? href : null, ctaLabel));
  });
  reply.append(list);
  const winnebagoChat = window.location.pathname?.replace(/\/$/, '') === '/customer-demo/winnebago/chatgpt'
    && audience === 'existing-owner';
  const animate = winnebagoChat && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let thinking;
  if (animate) {
    thinking = el('div', 'discovery-chat-thinking', 'Thinking');
    thinking.setAttribute('role', 'status');
    const dots = el('span', 'discovery-chat-thinking-dots');
    dots.setAttribute('aria-hidden', 'true');
    dots.append(el('span'), el('span'), el('span'));
    thinking.append(dots);
    thinking.hidden = true;
    thread.append(thinking);
    thread.className += ' is-animated';
  }
  thread.append(reply);
  const input = el('div', 'discovery-chat-input', 'Ask ChatGPT');
  input.setAttribute('aria-hidden', 'true');
  shell.append(bar, thread, input);
  shell.append(el('p', 'discovery-chat-note', 'Illustrative simulation only. Not a live ChatGPT response. No OpenAI endorsement.'));
  block.replaceChildren(shell);

  if (animate) {
    const prompt = text(question);
    const response = text(answer);
    user.textContent = '';
    user.hidden = true;
    reply.hidden = true;
    resourcesHeading.hidden = true;
    list.hidden = true;
    const started = Date.now();
    const answerStart = 650 + Math.max(0, prompt.length - 1) * 25 + 1500;
    const render = () => {
      const elapsed = Date.now() - started;
      const typedCharacters = Math.max(0, Math.floor((elapsed - 650) / 25) + 1);
      const promptLength = Math.min(prompt.length, typedCharacters);
      user.hidden = promptLength === 0;
      const promptText = prompt.slice(0, promptLength);
      if (user.textContent !== promptText) user.textContent = promptText;
      thinking.hidden = promptLength < prompt.length || elapsed >= answerStart;
      const answerLength = elapsed < answerStart
        ? 0 : Math.min(response.length, (Math.floor((elapsed - answerStart) / 75) + 1) * 8);
      reply.hidden = elapsed < answerStart;
      if (answerLength) {
        const partialAnswer = response.slice(0, answerLength);
        if (answerText.textContent !== partialAnswer) answerText.textContent = partialAnswer;
      }
      resourcesHeading.hidden = answerLength < response.length;
      list.hidden = answerLength < response.length;
      if (elapsed < answerStart || answerLength < response.length) window.setTimeout(render, 25);
    };
    window.setTimeout(render, 650);
  }
}
