# Adobe Analytics page report for Experience Workspace

This is a read-only DA App SDK library plugin for the currently authored page.
It calls Adobe Analytics 2.0 `GET /discovery/me` and `POST /api/{globalCompanyId}/reports`.
It does not send tracking hits or call Analytics write/admin endpoints.

The report suite is `acsmarketingxsc-demo`. The panel requests Page Views,
Visits, and Visitors for the last 30 report-suite calendar days, including
today, using `td-29d/td+1d`. Adobe evaluates date formulas in the report suite
timezone. The overall Unique Visitors KPI comes from the API's full-period
`summaryData.totals`; it is never calculated by adding daily Visitors values.

## Credentials and permissions

`report-config.js` contains the user-approved public Client ID. The panel
discovers the IMS Organization ID and available Analytics company through
`GET /discovery/me` using the in-memory DA App SDK token. If multiple IMS
organizations are returned, configure the verified `organizationId`; if
multiple Analytics companies are returned for that organization, configure the
verified `globalCompanyId`. These identifiers are public metadata, not client
secrets. The panel does not mint or persist tokens, place them in URLs, or log
request headers.

The Analytics API requires an `x-api-key` Client ID, an IMS bearer token, and
the `x-gw-ims-org-id` Organization ID. Adobe's Analytics OAuth guide also
requires the integration's Analytics product profile to include the report
suite, metrics, and dimensions. The report suite's read access is confirmed,
but the DA SDK token's compatibility with the Developer Console client and
Analytics product profile still needs a live `discovery/me` check before the
panel can claim it is connected.
Do not put OAuth Server-to-Server client secrets in this browser app. If the
existing integration requires a secret-based token flow, this panel needs an
approved backend rather than a frontend workaround.

If the token can see multiple Analytics companies, set the correct
`globalCompanyId` in `report-config.js`; otherwise the panel uses the sole
company returned by `discovery/me`. It does not guess among multiple companies.

## Page name mapping

The current site collector in `scripts/analytics.js` sets `pageName` to
`entry.page.path`, and that path is the published page's `window.location.pathname`.
The panel maps the DA SDK's authored `context.path` to an exact leading-slash
path, with optional exact source-path overrides in `pageNameMap`. It does not
infer names from page titles or include query parameters. Review overrides
against the published route conventions before connecting the panel.

For xsc-demo, `pageNameMap` explicitly maps the authored homepage `/index` to
the collected pathname `/`. This does not rewrite nested `/index` pages.
All three metrics reference one shared exact `variables/page` breakdown filter;
the panel never removes that filter to substitute site-wide totals.

## Local test

Run the request-contract and response-parser tests with:

```sh
node --test tools/analytics-page-report/report-client.test.mjs
```

Tests use synthetic fixtures only. They validate request construction,
date decoding, full-period unique visitor handling, and error states; they do
not verify access to a live Analytics company, report suite, or OAuth token.
