// eslint-disable-next-line import/no-unresolved
import DA_SDK from 'https://da.live/nx/utils/sdk.js';
import { REPORT_CONFIG } from './report-config.js';
import { fetchPageReport, resolvePageName } from './report-client.js';

const status = document.getElementById('report-status');
const pageName = document.getElementById('page-name');
const reportContent = document.getElementById('report-content');
const metricCards = document.getElementById('metric-cards');
const trend = document.getElementById('pageview-trend');
const trendEmpty = document.getElementById('trend-empty');
const dailyRows = document.getElementById('daily-rows');
const formatNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

function showStatus(message, state = 'loading') {
  status.hidden = false;
  status.dataset.state = state;
  status.textContent = message;
}

function renderMetrics(totals) {
  metricCards.replaceChildren();
  [
    ['Page views', totals.pageviews],
    ['Visits', totals.visits],
    ['Unique visitors', totals.visitors],
  ].forEach(([label, value]) => {
    const card = document.createElement('div');
    card.className = 'metric-card';
    const name = document.createElement('span');
    name.className = 'metric-label';
    name.textContent = label;
    const metric = document.createElement('strong');
    metric.textContent = formatNumber.format(value);
    card.append(name, metric);
    metricCards.append(card);
  });
}

function renderDaily(daily) {
  dailyRows.replaceChildren();
  trend.replaceChildren();
  trendEmpty.hidden = daily.length > 0;
  trendEmpty.textContent = daily.length ? '' : 'No daily rows were returned for this page and period.';
  const maxPageviews = Math.max(0, ...daily.map((row) => row.pageviews));
  daily.forEach((row) => {
    const bar = document.createElement('span');
    bar.className = 'pageview-bar';
    bar.title = `${row.date}: ${formatNumber.format(row.pageviews)} page views`;
    bar.setAttribute('aria-label', bar.title);
    if (maxPageviews === 0) {
      bar.dataset.zero = 'true';
    } else {
      bar.style.height = `${Math.max(2, (row.pageviews / maxPageviews) * 100)}%`;
    }
    trend.append(bar);

    const tr = document.createElement('tr');
    [row.date, row.pageviews, row.visits, row.visitors].forEach((value) => {
      const cell = document.createElement('td');
      cell.textContent = typeof value === 'number' ? formatNumber.format(value) : value;
      tr.append(cell);
    });
    dailyRows.append(tr);
  });
}

function validateConfig() {
  if (!REPORT_CONFIG.clientId) {
    throw new Error('Setup required: configure the Developer Console Client ID in report-config.js.');
  }
}

async function init() {
  try {
    const { context, token } = await DA_SDK;
    const mappedPageName = resolvePageName(context?.path, REPORT_CONFIG.pageNameMap);
    pageName.textContent = mappedPageName;
    validateConfig();
    showStatus('Loading read-only report data from Adobe Analytics…');

    const report = await fetchPageReport({
      reportSuiteId: REPORT_CONFIG.reportSuiteId,
      clientId: REPORT_CONFIG.clientId,
      organizationId: REPORT_CONFIG.organizationId,
      globalCompanyId: REPORT_CONFIG.globalCompanyId,
      accessToken: token,
      pageName: mappedPageName,
    });
    renderMetrics(report.totals);
    renderDaily(report.daily);
    reportContent.hidden = false;
    status.hidden = true;
  } catch (error) {
    showStatus(error instanceof Error ? error.message : 'Unable to load the Adobe Analytics report.', 'error');
  }
}

init();
