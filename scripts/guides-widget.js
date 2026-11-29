import { getMetadata, loadScript } from './aem.js';

const loader = 'https://guidesai.adobe.io/widget/flameback-widget-loader.js';

export default async function loadGuidesWidget() {
  if (document.querySelector('.discovery-chat, .guides-answers, #fb-widget-loader-root')
      || document.querySelector(`script[src^="${loader}"]`)) return;

  let key = getMetadata('guides-ai-widget-key').trim();
  if (!key && getMetadata('guides-ai-widget-from-home').trim().toLowerCase() === 'true') {
    try {
      const response = await fetch('/');
      if (!response.ok) throw new Error('Home page unavailable');
      const home = new DOMParser().parseFromString(await response.text(), 'text/html');
      key = getMetadata('guides-ai-widget-key', home).trim();
      if (!key) throw new Error('Home page has no widget key');
    } catch {
      // eslint-disable-next-line no-console
      console.error('[guides-widget] Could not read the home page widget configuration.');
      return;
    }
  }
  if (!key) return;
  if (/[\s*,<>…]/u.test(key) || key === 'YOUR_KEY') {
    // eslint-disable-next-line no-console
    console.error('[guides-widget] Configure an unmasked, browser-approved widget key.');
    return;
  }
  const url = new URL(loader);
  url.searchParams.set('apiKey', key);
  try {
    await loadScript(url.href, { defer: '' });
  } catch {
    // eslint-disable-next-line no-console
    console.error('[guides-widget] Failed to load the widget script.');
  }
}
