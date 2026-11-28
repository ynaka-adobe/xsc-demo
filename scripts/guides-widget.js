import { getMetadata, loadScript } from './aem.js';

const loader = 'https://guidesai.adobe.io/widget/flameback-widget-loader.js';

export default async function loadGuidesWidget() {
  const key = getMetadata('guides-ai-widget-key').trim();
  if (!key) return;
  if (/[\s*,<>…]/u.test(key) || key === 'YOUR_KEY') {
    // eslint-disable-next-line no-console
    console.error('[guides-widget] Configure an unmasked, browser-approved widget key.');
    return;
  }
  if (document.querySelector('.discovery-chat, #fb-widget-loader-root')
      || document.querySelector(`script[src^="${loader}"]`)) return;

  const url = new URL(loader);
  url.searchParams.set('apiKey', key);
  try {
    await loadScript(url.href, { defer: '' });
  } catch {
    // eslint-disable-next-line no-console
    console.error('[guides-widget] Failed to load the widget script.');
  }
}
