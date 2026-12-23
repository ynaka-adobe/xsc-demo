export const ANALYTICS_API = 'https://analytics.adobe.io';
export const REPORT_SUITE_ID = 'acsmarketingxsc-demo';
export const REPORT_DATE_RANGE = 'td-29d/td+1d';

export const METRICS = Object.freeze([
  Object.freeze({ columnId: 'pageviews', id: 'metrics/pageviews', label: 'Page views' }),
  Object.freeze({ columnId: 'visits', id: 'metrics/visits', label: 'Visits' }),
  Object.freeze({ columnId: 'visitors', id: 'metrics/visitors', label: 'Unique visitors' }),
]);

const PAGE_NAME_DIMENSION = 'variables/pageName';
const DAY_DIMENSION = 'variables/daterangeday';

export function resolvePageName(authoredPath, pageNameMap = {}) {
  if (typeof authoredPath !== 'string' || !authoredPath.trim()) {
    throw new TypeError('The Experience Workspace page path is unavailable.');
  }
  const path = authoredPath.trim();
  if (/[?#\\\s]/.test(path) || path.startsWith('//') || path.split('/').includes('..')) {
    throw new TypeError('The authored page path cannot be mapped safely to an Analytics pageName.');
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!pageNameMap || typeof pageNameMap !== 'object' || Array.isArray(pageNameMap)) {
    throw new TypeError('The pageNameMap must be an object.');
  }
  const mapped = Object.hasOwn(pageNameMap, normalizedPath)
    ? pageNameMap[normalizedPath]
    : normalizedPath;
  if (typeof mapped !== 'string' || !mapped.startsWith('/') || /[?#\\\s]/.test(mapped)) {
    throw new TypeError('The configured Analytics pageName mapping is invalid.');
  }
  return mapped;
}

export function buildPageReportPayload({ reportSuiteId = REPORT_SUITE_ID, pageName }) {
  if (typeof reportSuiteId !== 'string' || !reportSuiteId.trim()) {
    throw new TypeError('An Analytics report suite ID is required.');
  }
  if (typeof pageName !== 'string' || !pageName.startsWith('/')) {
    throw new TypeError('A mapped Analytics pageName is required.');
  }

  const metricFilters = METRICS.map((metric, index) => ({
    id: String(index),
    type: 'breakdown',
    dimension: PAGE_NAME_DIMENSION,
    itemValue: pageName,
  }));
  return {
    rsid: reportSuiteId,
    globalFilters: [{ type: 'dateRange', dateRange: REPORT_DATE_RANGE }],
    dimension: DAY_DIMENSION,
    metricContainer: {
      metrics: METRICS.map((metric, index) => ({
        columnId: metric.columnId,
        id: metric.id,
        filters: [String(index)],
      })),
      metricFilters,
    },
    settings: { dimensionSort: 'asc', limit: 35, page: 0 },
  };
}

export function decodeDayItemId(itemId) {
  const value = String(itemId || '');
  const match = value.match(/^(\d+)(\d{2})(\d{2})$/);
  if (!match) throw new TypeError('Adobe Analytics returned an invalid day item ID.');
  const [, yearOffset, monthOffset, day] = match;
  const date = new Date(Date.UTC(1900 + Number(yearOffset), Number(monthOffset), Number(day)));
  if (
    date.getUTCFullYear() !== 1900 + Number(yearOffset)
    || date.getUTCMonth() !== Number(monthOffset)
    || date.getUTCDate() !== Number(day)
  ) {
    throw new TypeError('Adobe Analytics returned an invalid calendar date.');
  }
  return date.toISOString().slice(0, 10);
}

function metricIndexes(columnIds) {
  if (!Array.isArray(columnIds)) {
    throw new TypeError('Adobe Analytics report is missing metric column metadata.');
  }
  const indexes = Object.fromEntries(
    METRICS.map((metric) => [metric.columnId, columnIds.indexOf(metric.columnId)]),
  );
  if (Object.values(indexes).some((index) => index < 0)) {
    throw new TypeError('Adobe Analytics report is missing one or more requested metrics.');
  }
  return indexes;
}

export function parsePageReportResponse(response) {
  if (!response || typeof response !== 'object') {
    throw new TypeError('Adobe Analytics returned an invalid report.');
  }
  const indexes = metricIndexes(response.columns?.columnIds);
  const totals = response.summaryData?.totals;
  const missingTotals = !Array.isArray(totals)
    || Object.values(indexes).some((index) => !Number.isFinite(totals[index]));
  if (missingTotals) {
    throw new TypeError('Adobe Analytics report is missing full-period metric totals.');
  }

  const rows = response.rows ?? [];
  if (!Array.isArray(rows)) {
    throw new TypeError('Adobe Analytics returned invalid daily trend rows.');
  }
  const daily = rows.map((row) => {
    if (!Array.isArray(row.data)) {
      throw new TypeError('Adobe Analytics returned an invalid daily trend row.');
    }
    const values = {
      pageviews: row.data[indexes.pageviews],
      visits: row.data[indexes.visits],
      visitors: row.data[indexes.visitors],
    };
    if (Object.values(values).some((value) => !Number.isFinite(value))) {
      throw new TypeError('Adobe Analytics returned a non-finite metric value.');
    }
    return { date: decodeDayItemId(row.itemId), ...values };
  });
  daily.sort((a, b) => a.date.localeCompare(b.date));
  return {
    totals: {
      pageviews: totals[indexes.pageviews],
      visits: totals[indexes.visits],
      visitors: totals[indexes.visitors],
    },
    daily,
  };
}

function errorDetail(payload) {
  const message = [
    payload?.errorDescription,
    payload?.error_description,
    payload?.message,
    typeof payload?.error === 'string' ? payload.error : '',
  ].find((value) => typeof value === 'string' && value.trim());
  const rawCode = payload?.errorCode;
  const code = typeof rawCode === 'string' && /^[\w.-]{1,80}$/.test(rawCode.trim())
    ? rawCode.trim()
    : '';
  if (!message) {
    const fields = payload && typeof payload === 'object'
      ? Object.keys(payload).slice(0, 8).join(', ')
      : '';
    return [code, fields ? `response fields: ${fields}` : ''].filter(Boolean).join('; ');
  }
  const detail = message
    .trim()
    .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\b(access[_ -]?token|client[_ -]?secret|api[_ -]?key)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .replace(/\s+/g, ' ')
    .slice(0, 240);
  return `${code ? `${code}: ` : ''}${detail}`;
}

function ensureResponse(response, operation, payload) {
  if (response.status === 206) {
    throw new Error('Adobe Analytics returned a partial report. Check report-suite, metric, and dimension permissions.');
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error('Adobe Analytics denied access. Verify the client, IMS user token, organization, and Analytics product profile.');
  }
  if (!response.ok) {
    const detail = errorDetail(payload);
    throw new Error(`Adobe Analytics ${operation} failed with HTTP ${response.status}${detail ? `: ${detail}` : '.'}`);
  }
}

async function readJson(response, operation) {
  let payload;
  try {
    payload = await response.json();
  } catch {
    const contentType = response.headers?.get?.('content-type')?.split(';', 1)[0].trim();
    const safeContentType = contentType && /^[\w.+-]+\/[\w.+-]+$/.test(contentType)
      ? contentType
      : '';
    ensureResponse(response, operation, {
      message: `Response body was not valid JSON${safeContentType ? ` (${safeContentType})` : ''}`,
    });
    throw new Error(`Adobe Analytics ${operation} returned invalid JSON.`);
  }
  ensureResponse(response, operation, payload);
  return payload;
}

function discoveryHeaders(clientId, accessToken) {
  return {
    Accept: 'application/json',
    'x-api-key': clientId,
    Authorization: `Bearer ${accessToken}`,
  };
}

function reportHeaders(clientId, organizationId, accessToken) {
  return {
    ...discoveryHeaders(clientId, accessToken),
    'Content-Type': 'application/json',
    'x-gw-ims-org-id': organizationId,
  };
}

export async function getAnalyticsCompany({
  clientId,
  organizationId = '',
  globalCompanyId = '',
  accessToken,
  fetchImpl = fetch,
}) {
  if (!clientId || !accessToken) {
    throw new TypeError('Analytics client ID and DA session token are required.');
  }
  const response = await fetchImpl(`${ANALYTICS_API}/discovery/me`, {
    method: 'GET',
    headers: discoveryHeaders(clientId, accessToken),
    cache: 'no-store',
  });
  const discovery = await readJson(response, 'company discovery');
  const organizations = Array.isArray(discovery.imsOrgs) ? discovery.imsOrgs : [];
  let org = null;
  if (organizationId) {
    org = organizations.find((entry) => entry.imsOrgId === organizationId);
  } else if (organizations.length === 1) {
    [org] = organizations;
  }
  if (!org) {
    if (organizationId) {
      throw new Error('The current DA session has no Analytics company in the configured IMS organization.');
    }
    if (organizations.length > 1) {
      throw new Error('Multiple IMS organizations are available. Configure the correct organizationId.');
    }
    throw new Error('The current DA session has no Analytics organization.');
  }
  if (typeof org.imsOrgId !== 'string' || !org.imsOrgId) {
    throw new TypeError('Adobe Analytics discovery returned an invalid IMS organization.');
  }
  const companies = Array.isArray(org.companies) ? org.companies : [];
  if (globalCompanyId) {
    const selected = companies.find((company) => company.globalCompanyId === globalCompanyId);
    if (!selected) {
      throw new Error('The configured Analytics company is not available to the current DA session.');
    }
    if (typeof selected.globalCompanyId !== 'string' || !selected.globalCompanyId) {
      throw new TypeError('Adobe Analytics discovery returned an invalid company ID.');
    }
    return { company: selected, organizationId: org.imsOrgId };
  }
  if (companies.length !== 1) {
    throw new Error('Multiple Analytics companies are available. Configure the correct globalCompanyId.');
  }
  if (typeof companies[0].globalCompanyId !== 'string' || !companies[0].globalCompanyId) {
    throw new TypeError('Adobe Analytics discovery returned an invalid company ID.');
  }
  return { company: companies[0], organizationId: org.imsOrgId };
}

export async function fetchPageReport({
  reportSuiteId = REPORT_SUITE_ID,
  clientId,
  organizationId,
  globalCompanyId = '',
  accessToken,
  pageName,
  fetchImpl = fetch,
}) {
  const company = await getAnalyticsCompany({
    clientId,
    organizationId,
    globalCompanyId,
    accessToken,
    fetchImpl,
  });
  const endpoint = `${ANALYTICS_API}/api/${encodeURIComponent(company.company.globalCompanyId)}/reports`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: reportHeaders(clientId, company.organizationId, accessToken),
    body: JSON.stringify(buildPageReportPayload({ reportSuiteId, pageName })),
    cache: 'no-store',
  });
  return parsePageReportResponse(await readJson(response, 'page report'));
}
