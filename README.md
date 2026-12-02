# AEM Block Collection

This project provides a foundation for starting an AEM Edge Delivery Services project. It includes many common blocks and features a project might need.

## DA compatible

This specific repo has been _slightly_ modified to be compatible with DA's live preview.

## Getting started

### 1. Github
1. Use this template to make a new repo.
1. Install [AEM Code Sync](https://github.com/apps/aem-code-sync).

### 2. DA content
1. Browse to https://da.live/start.
2. Follow the steps.

### 3. Local development
1. Clone your new repo to your computer.
1. Install the AEM CLI using your terminal: `sudo npm install -g @adobe/aem-cli`
1. Start the AEM CLI: `aem up`.
1. Open the `{repo}` folder in your favorite code editor and buil something.
1. **Recommended:** Install common npm packages like linting and testing: `npm i`.

## Full-width feature pages

For a feature page using the `doc-page` template, set `Theme` to
`feature-page` in DA metadata. The page uses the available browser width while
keeping the existing navigation and readable prose widths. Other `doc-page`
pages retain their normal layout.

## Discovery simulations

The `discovery-search` and `discovery-chat` audience rows accept either a
SureSmile-relative landing path or an absolute customer URL. External URLs
are used without SureSmile demo parameters. In `discovery-chat`, optional
`heading` and `cta` rows customize the product-list heading and featured
button text; omitted rows retain the SureSmile defaults. These are illustrative
simulations, not live search results or chatbot responses.

## Guides Knowledge AI chatbot

The chatbot is opt-in per page. In the page's DA metadata, set
`guides-ai-widget-key` to the **unmasked, browser-approved widget key** from
the Guides Knowledge AI widget embed settings. This value is public in the
page HTML; never use a private answer API key or access-control signing key.
Without a key, no widget request is made. Pages with the discovery-chat
simulation or the inline Guides chat block do not load the floating widget.
To reuse the home page's public widget configuration on another page instead,
set `guides-ai-widget-from-home` to `true` in that page's metadata. A page's own
`guides-ai-widget-key`, when set, takes precedence.

In the widget settings, add each site origin (including preview origins) to
**Allowed URLs**; Adobe states that the widget will not load without an
allowed origin. The site's CSP must allow the loader script and iframe from
`https://guidesai.adobe.io`. See Adobe's
[chatbot widget documentation](https://guides.adobe.com/knowledge-ai/integrations/widget-integration.html).

### Inline Guides chat

The `guides-answers` block requires a separately deployed same-origin
`POST /api/guides-ai/answer` proxy. It sends JSON with `question` and either
`new_conversation: true` or `conversation_id`. The proxy returns JSON with a
nonempty `answer`, a nonempty `conversation_id`, and an optional
`final_document_list` array of references (`title` or `guid`, optionally
`published_url`). Non-success responses must use an appropriate HTTP error
status. The browser times out after 60 seconds and never sends credentials.

The proxy must keep its approved Answer API credential server-side, validate
requests, bound upstream execution, and apply appropriate abuse controls. It
must not use the access-control HMAC signing secret as an API key. The proxy
is not included here; the block cannot answer until it is deployed. The
authored example questions are static and are not the deferred suggestions API.
