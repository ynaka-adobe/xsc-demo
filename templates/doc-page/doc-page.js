const slug = (text) => text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const samePath = (href) => {
  const strip = (p) => p.replace(/(\.html|\/)$/, '') || '/';
  return strip(new URL(href, window.location.origin).pathname) === strip(window.location.pathname);
};

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  node.append(...children);
  return node;
}

/* Left menu: the top-nav section (L1) that contains the current page. */
async function buildSideNav(aside) {
  const resp = await fetch('/nav.plain.html');
  if (!resp.ok) return;
  const nav = el('div');
  nav.innerHTML = await resp.text();
  const l1 = [...nav.querySelectorAll(':scope > div > ul > li')]
    .find((li) => [...li.querySelectorAll('a')].some((a) => samePath(a.href)));
  if (!l1) {
    aside.remove();
    return;
  }
  const title = l1.querySelector(':scope > p, :scope > a');
  const list = el('ul');
  l1.querySelectorAll(':scope > ul > li').forEach((group) => {
    const label = group.querySelector(':scope > p');
    const links = [...group.querySelectorAll('a')];
    if (label) list.append(el('li', { class: 'doc-sidenav-group' }, [label.textContent]));
    links.forEach((a) => {
      const link = el('a', { href: new URL(a.href).pathname }, [a.textContent]);
      if (samePath(a.href)) link.setAttribute('aria-current', 'page');
      list.append(el('li', {}, [link]));
    });
  });
  if (samePath('/aem-guides/enhanced-answers')) {
    const content = el('div', { id: 'doc-sidenav-content' }, [list]);
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<rect x="3" y="4" width="18" height="16" rx="2"></rect>'
      + '<path d="M8 4v16"></path><path class="doc-sidenav-toggle-arrow" d="M18 12h-7m0 0 3-3m-3 3 3 3"></path>';
    const toggle = el('button', {
      type: 'button',
      class: 'doc-sidenav-toggle',
      'aria-controls': content.id,
      'aria-expanded': 'true',
      'aria-label': 'Hide section navigation',
      title: 'Hide section navigation',
    }, [icon]);
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      const label = expanded ? 'Show section navigation' : 'Hide section navigation';
      toggle.setAttribute('aria-expanded', String(!expanded));
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
      content.hidden = expanded;
      aside.closest('.doc-layout').classList.toggle('doc-sidenav-collapsed', expanded);
    });
    aside.append(el('div', { class: 'doc-sidenav-header' }, [
      el('p', { class: 'doc-sidenav-title' }, [title?.textContent || '']), toggle,
    ]), content);
  } else {
    aside.append(el('p', { class: 'doc-sidenav-title' }, [title?.textContent || '']), list);
  }
}

/* Right menu: this page's h1/h2 headings, highlighted while scrolling. */
function buildToc(aside, body) {
  const headings = [...body.querySelectorAll('h1, h2')];
  if (headings.length < 2) {
    aside.remove();
    return;
  }
  const links = headings.map((h) => {
    if (!h.id) h.id = slug(h.textContent);
    return el('a', { href: `#${h.id}` }, [h.textContent]);
  });
  aside.append(
    el('p', { class: 'doc-toc-title' }, ['On this page']),
    el('ul', {}, links.map((a) => el('li', {}, [a]))),
  );
  const observer = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e) => {
      links.forEach((a) => a.classList.toggle('active', a.hash === `#${e.target.id}`));
    });
  }, { rootMargin: '0px 0px -70% 0px' });
  headings.forEach((h) => observer.observe(h));
}

/* L3 header: breadcrumb (Portfolio / Product / Feature demos) and meta line from page metadata. */
function buildHeader(body) {
  const meta = (name) => document.head.querySelector(`meta[name="${name}"]`)?.content?.trim();
  const h1 = body.querySelector('h1');
  if (!h1) return;
  const crumbs = [meta('portfolio'), meta('product'), meta('type') && `${meta('type')} demos`].filter(Boolean);
  if (crumbs.length) {
    h1.before(el('ol', { class: 'doc-crumb', 'aria-label': 'Breadcrumb' }, crumbs.map((c) => el('li', {}, [c]))));
  }
  const facts = [meta('type') && `${meta('type')} demo`, meta('duration'), meta('level')].filter(Boolean);
  if (facts.length) {
    const lead = h1.nextElementSibling?.tagName === 'P' ? h1.nextElementSibling : h1;
    lead.after(el('ul', { class: 'doc-meta' }, facts.map((f) => el('li', {}, [f]))));
  }
}

export default function decorate(main) {
  buildHeader(main);
  const body = el('div', { class: 'doc-body' }, [...main.children]);
  const sidenav = el('nav', { class: 'doc-sidenav', 'aria-label': 'Section' });
  const toc = el('aside', { class: 'doc-toc', 'aria-label': 'On this page' });
  const layoutClass = samePath('/aem-guides/enhanced-answers')
    ? 'doc-layout doc-layout-guides-answers' : 'doc-layout';
  main.append(el('div', { class: layoutClass }, [sidenav, body, toc]));
  buildToc(toc, body);
  buildSideNav(sidenav);
}
