const endpoint = '/api/guides-ai/answer';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function appendInline(parent, text) {
  const tokens = /(\*\*[^*\n]+\*\*|(?<!\*)\*[^*\n]+\*(?!\*)|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
  let end = 0;
  [...text.matchAll(tokens)].forEach((match) => {
    parent.append(document.createTextNode(text.slice(end, match.index)));
    const token = match[0];
    if (token.startsWith('**')) parent.append(el('strong', '', token.slice(2, -2)));
    else if (token.startsWith('*')) parent.append(el('em', '', token.slice(1, -1)));
    else if (token.startsWith('`')) parent.append(el('code', '', token.slice(1, -1)));
    else {
      const [, label, href] = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      const link = el('a', '', label);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      parent.append(link);
    }
    end = match.index + token.length;
  });
  parent.append(document.createTextNode(text.slice(end)));
}

export function appendAnswer(parent, text) {
  let paragraph = [];
  let list;
  let listType;
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const p = el('p');
    appendInline(p, paragraph.join(' '));
    parent.append(p);
    paragraph = [];
  };
  text.split(/\r?\n/).forEach((line) => {
    const item = line.match(/^\s*(?:([-*])\s+|(\d+)[.)]\s+)(.+)$/);
    if (item) {
      flushParagraph();
      const type = item[1] ? 'ul' : 'ol';
      if (type !== listType) {
        list = el(type);
        parent.append(list);
        listType = type;
      }
      const li = el('li');
      appendInline(li, item[3]);
      list.append(li);
    } else {
      listType = undefined;
      if (line.trim()) paragraph.push(line.trim());
      else flushParagraph();
    }
  });
  flushParagraph();
}

export async function requestAnswer(question, conversationId) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(conversationId
      ? { question, conversation_id: conversationId }
      : { question, new_conversation: true }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error('Answer request failed');
  const data = await response.json();
  if (typeof data.answer !== 'string' || !data.answer.trim()
      || typeof data.conversation_id !== 'string' || !data.conversation_id.trim()
      || (data.final_document_list != null && !Array.isArray(data.final_document_list))) {
    throw new Error('Invalid answer response');
  }
  return data;
}

function appendReferences(message, documents) {
  if (!documents?.length) return;
  const items = el('ul');
  documents.forEach((doc) => {
    if (!doc || typeof doc !== 'object') return;
    const title = typeof doc.title === 'string' && doc.title.trim()
      ? doc.title : (typeof doc.guid === 'string' && doc.guid.trim()) || 'Document';
    const item = el('li');
    let url;
    try {
      if (typeof doc.published_url === 'string') url = new URL(doc.published_url);
    } catch {
      // Reference titles remain visible when a URL is invalid.
    }
    if (url && ['https:', 'http:'].includes(url.protocol)) {
      const link = el('a', '', title);
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      item.append(link);
    } else {
      item.textContent = title;
    }
    items.append(item);
  });
  if (items.children.length) message.append(el('h3', '', 'References'), items);
}

export default function decorate(block) {
  const examples = [...block.children].map((row) => ({
    label: row.children[0]?.textContent.trim(),
    question: row.children[1]?.textContent.trim(),
  })).filter((row) => row.label && row.question);

  const chat = el('section', 'guides-answers-chat');
  chat.setAttribute('aria-label', 'Guides chat');
  const heading = el('h3', 'guides-answers-heading', 'Ask about AEM Guides');
  const messages = el('div', 'guides-answers-messages');
  messages.setAttribute('aria-live', 'polite');
  messages.setAttribute('aria-relevant', 'additions');
  const status = el('p', 'guides-answers-status');
  status.setAttribute('role', 'status');
  const form = el('form', 'guides-answers-form');
  const label = el('label', '', 'Your question');
  const input = el('textarea');
  input.rows = 2;
  input.required = true;
  input.placeholder = 'Ask a question about AEM Guides';
  label.append(input);
  const submit = el('button', 'guides-answers-send', 'Send');
  submit.type = 'submit';
  form.append(label, submit);
  const controls = el('div', 'guides-answers-controls');
  const buttons = [];
  let conversationId;
  let pending = false;

  async function send(question) {
    const text = question.trim();
    if (!text || pending) return;
    pending = true;
    submit.disabled = true;
    buttons.forEach((button) => { button.disabled = true; });
    status.textContent = 'Finding an answer…';
    const user = el('p', 'guides-answers-user', text);
    messages.append(user);
    input.value = '';
    try {
      const data = await requestAnswer(text, conversationId);
      conversationId = data.conversation_id;
      const answer = el('div', 'guides-answers-answer');
      appendAnswer(answer, data.answer);
      appendReferences(answer, data.final_document_list);
      messages.append(answer);
      status.textContent = 'Answer received. Check important details against the sources.';
    } catch (error) {
      user.remove();
      input.value = text;
      status.textContent = error.name === 'TimeoutError'
        ? 'The answer took too long. Please try again.'
        : 'Could not get an answer. Please try again later.';
    } finally {
      pending = false;
      submit.disabled = false;
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    send(input.value);
  });
  examples.forEach(({ label: text, question }) => {
    const button = el('button', '', text);
    button.type = 'button';
    button.addEventListener('click', () => send(question));
    buttons.push(button);
    controls.append(button);
  });
  chat.append(heading, messages, status, form);
  if (buttons.length) chat.append(el('p', 'guides-answers-examples', 'Example questions'), controls);
  block.replaceChildren(chat);
}
