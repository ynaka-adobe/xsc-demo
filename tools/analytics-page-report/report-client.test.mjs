import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_CONFIG } from './report-config.js';
import {
  buildPageReportPayload,
  decodeDayItemId,
  fetchPageReport,
  parsePageReportResponse,
  resolvePageName,
} from './report-client.js';

// Synthetic response fixture; it is not data from an Adobe Analytics account.
const SYNTHETIC_REPORT = {
  columns: { columnIds: ['pageviews', 'visits', 'visitors'] },
  rows: [
    { itemId: '1261123', value: 'Dec 23, 2026', data: [9, 6, 4] },
    { itemId: '1261122', value: 'Dec 22, 2026', data: [7, 5, 3] },
  ],
  summaryData: { totals: [16, 10, 5] },
};

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

test('maps the DA authored path to the exact Analytics pageName with optional overrides', () => {
  assert.equal(resolvePageName('demos/page-one'), '/demos/page-one');
  assert.equal(
    resolvePageName('/demos/source-page', { '/demos/source-page': '/demos/published-page' }),
    '/demos/published-page',
  );
  assert.throws(() => resolvePageName('/demos/page?cid=private'), /mapped safely/);
  assert.throws(() => resolvePageName('/demos/../other'), /mapped safely/);
});

test('maps the authored homepage to its collected root pageName without rewriting other pages', () => {
  for (const path of ['index', '/index', '/']) {
    assert.equal(resolvePageName(path, REPORT_CONFIG.pageNameMap), '/');
  }
  for (const path of ['/demos/visitor-profile-personalization', '/demos/index']) {
    assert.equal(resolvePageName(path, REPORT_CONFIG.pageNameMap), path);
  }
  assert.equal(resolvePageName('/index', { '/index': '/custom-home' }), '/custom-home');
});

test('builds a report-suite-scoped 30-day daily request with an exact pageName breakdown', () => {
  const body = buildPageReportPayload({ pageName: '/demos/page-one' });
  assert.equal(body.rsid, 'acsmarketingxsc-demo');
  assert.equal(body.globalFilters[0].dateRange, 'td-29d/td+1d');
  assert.equal(body.dimension, 'variables/daterangeday');
  assert.deepEqual(body.metricContainer.metrics.map(({ id }) => id), [
    'metrics/pageviews',
    'metrics/visits',
    'metrics/visitors',
  ]);
  assert.deepEqual(body.metricContainer.metricFilters, [{
    id: 'page',
    type: 'breakdown',
    dimension: 'variables/page',
    itemValue: '/demos/page-one',
  }]);
  assert.ok(body.metricContainer.metrics.every((metric) => (
    metric.filters.length === 1 && metric.filters[0] === 'page'
  )));
});

test('decodes day item IDs as Gregorian dates, not localized labels', () => {
  assert.equal(decodeDayItemId('1261123'), '2026-12-23');
  assert.equal(decodeDayItemId('1251028'), '2025-11-28');
  assert.throws(() => decodeDayItemId('1261232'), /invalid calendar date/);
});

test('uses full-period summary totals instead of summing daily unique visitors', () => {
  const parsed = parsePageReportResponse({
    ...SYNTHETIC_REPORT,
    summaryData: { totals: [100, 50, 40] },
  });
  assert.deepEqual(parsed.daily.map(({ date }) => date), ['2026-12-22', '2026-12-23']);
  assert.equal(parsed.totals.visitors, 40);
  assert.notEqual(
    parsed.totals.visitors,
    parsed.daily.reduce((sum, row) => sum + row.visitors, 0),
  );
});

test('discovers a sole IMS organization and company, then sends one read-only report request', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/discovery/me')) {
      return jsonResponse({
        imsOrgs: [{
          imsOrgId: 'synthetic@AdobeOrg',
          companies: [{ globalCompanyId: 'synthetic-company', companyName: 'Synthetic Company' }],
        }],
      });
    }
    return jsonResponse(SYNTHETIC_REPORT);
  };
  const result = await fetchPageReport({
    clientId: 'public-client-id',
    accessToken: 'synthetic-token',
    pageName: '/demos/page-one',
    fetchImpl,
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.headers['x-api-key'], 'public-client-id');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer synthetic-token');
  assert.ok(!calls[0].url.includes('synthetic-token'));
  assert.equal(calls[1].options.method, 'POST');
  assert.equal(calls[1].options.headers['x-gw-ims-org-id'], 'synthetic@AdobeOrg');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer synthetic-token');
  assert.ok(!calls[1].url.includes('synthetic-token'));
  assert.equal(JSON.parse(calls[1].options.body).rsid, 'acsmarketingxsc-demo');
  assert.equal(result.totals.visitors, 5);
});

test('requires explicit organization/company selection when discovery is ambiguous', async () => {
  const fetchImpl = async () => jsonResponse({
    imsOrgs: [
      { imsOrgId: 'org-one@AdobeOrg', companies: [{ globalCompanyId: 'company-one' }] },
      { imsOrgId: 'org-two@AdobeOrg', companies: [{ globalCompanyId: 'company-two' }] },
    ],
  });
  await assert.rejects(
    fetchPageReport({
      clientId: 'public-client-id',
      accessToken: 'synthetic-token',
      pageName: '/page',
      fetchImpl,
    }),
    /Multiple IMS organizations/,
  );
});

test('rejects partial, malformed, and unauthorized reports instead of showing fallback data', async () => {
  assert.throws(
    () => parsePageReportResponse({
      columns: { columnIds: ['pageviews'] },
      rows: [],
      summaryData: { totals: [0] },
    }),
    /missing one or more requested metrics/,
  );
  const fetchImpl = async () => jsonResponse({}, 403);
  await assert.rejects(
    fetchPageReport({
      clientId: 'public-client-id',
      accessToken: 'synthetic-token',
      pageName: '/page',
      fetchImpl,
    }),
    (error) => error.message.includes('denied access') && !error.message.includes('synthetic-token'),
  );
});

test('shows bounded, sanitized Adobe API details for non-authentication errors', async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith('/discovery/me')) {
      return jsonResponse({
        imsOrgs: [{
          imsOrgId: 'synthetic@AdobeOrg',
          companies: [{ globalCompanyId: 'synthetic-company' }],
        }],
      });
    }
    return jsonResponse({
      message: 'Invalid report dimension. Authorization: Bearer abc123 client_secret=hidden',
    }, 400);
  };
  await assert.rejects(
    fetchPageReport({
      clientId: 'public-client-id',
      accessToken: 'synthetic-token',
      pageName: '/page',
      fetchImpl,
    }),
    (error) => error.message.includes('HTTP 400: Invalid report dimension.')
      && error.message.includes('Bearer [redacted]')
      && error.message.includes('client_secret=[redacted]')
      && !error.message.includes('abc123')
      && !error.message.includes('hidden'),
  );
});

test('reads Adobe Analytics camelCase error details without exposing credential values', async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith('/discovery/me')) {
      return jsonResponse({
        imsOrgs: [{
          imsOrgId: 'synthetic@AdobeOrg',
          companies: [{ globalCompanyId: 'synthetic-company' }],
        }],
      });
    }
    return jsonResponse({
      errorCode: 'invalid_json',
      errorDescription: 'Invalid report JSON: Authorization: Bearer abc123 client_secret=hidden',
      errorId: 'synthetic-error-id',
    }, 400);
  };
  await assert.rejects(
    fetchPageReport({
      clientId: 'public-client-id',
      accessToken: 'synthetic-token',
      pageName: '/page',
      fetchImpl,
    }),
    (error) => error.message.includes('HTTP 400: invalid_json: Invalid report JSON:')
      && error.message.includes('Bearer [redacted]')
      && error.message.includes('client_secret=[redacted]')
      && !error.message.includes('abc123')
      && !error.message.includes('hidden'),
  );
});

test('identifies unrecognized JSON error fields and non-JSON error responses safely', async () => {
  const discoveryResponse = () => jsonResponse({
        imsOrgs: [{
          imsOrgId: 'synthetic@AdobeOrg',
          companies: [{ globalCompanyId: 'synthetic-company' }],
        }],
      });
  const request = (fetchImpl) => fetchPageReport({
    clientId: 'public-client-id',
    accessToken: 'synthetic-token',
    pageName: '/page',
    fetchImpl,
  });
  await assert.rejects(
    request(async (url) => (url.endsWith('/discovery/me')
      ? discoveryResponse()
      : jsonResponse({ errorId: 'synthetic-error-id' }, 400))),
    /HTTP 400: response fields: errorId/,
  );
  await assert.rejects(
    request(async (url) => (url.endsWith('/discovery/me')
      ? discoveryResponse()
      : {
        ok: false,
        status: 400,
        headers: { get: () => 'text/html; charset=utf-8' },
        json: async () => { throw new SyntaxError('unexpected token'); },
      })),
    /HTTP 400: Response body was not valid JSON \(text\/html\)/,
  );
});
