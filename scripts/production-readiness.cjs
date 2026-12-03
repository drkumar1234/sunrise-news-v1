#!/usr/bin/env node
'use strict';

// GET-only production audit. No login, email, upload, migration or deployment writes.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const HOSTS = Object.freeze({
  netlify: 'https://sunrise-news-v1.netlify.app',
  cloudflare: 'https://sunrise-news-v1.drkumarpdr.workers.dev',
});
const sha256 = value => createHash('sha256').update(value).digest('hex');
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value;
}
const fingerprint = value => sha256(JSON.stringify(stable(value)));
function statusSummary(value) {
  if (!value || !['netlify', 'cloudflare'].includes(value.backend)
    || !/^[a-f0-9]{64}$/.test(value.databaseHash || '') || !/^[a-f0-9]{64}$/.test(value.employeesHash || '')) throw new Error('Invalid migration status format.');
  const counts = {};
  for (const key of ['articles', 'revisions', 'epapers', 'subscribers', 'employees']) {
    if (!Number.isSafeInteger(value.counts?.[key]) || value.counts[key] < 0) throw new Error('Invalid migration status counts.');
    counts[key] = value.counts[key];
  }
  // Deliberately drop every other field; never persist an export or credentials.
  return { backend: value.backend, databaseHash: value.databaseHash, employeesHash: value.employeesHash, counts };
}
function databaseSummary(value, backend) {
  if (!HOSTS[backend] || !value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid database snapshot.');
  const counts = {};
  for (const key of ['articles', 'revisions', 'epapers', 'subscribers']) {
    if (!Array.isArray(value[key])) throw new Error('Invalid database snapshot collections.');
    counts[key] = value[key].length;
  }
  // Match the application's raw JSON fingerprint; never retain private records.
  return { backend, databaseHash: sha256(JSON.stringify(value)), counts };
}
function sessionHeader(value) {
  if (!value) return undefined;
  // Accept a single existing newsroom cookie only, never a browser cookie dump.
  if (value.length > 2200 || !/^sunrise_admin=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) throw new Error('Session must contain only the sunrise_admin cookie.');
  return value;
}
async function auditHost(name, { fetchImpl = fetch, session, offlineStatus, expectedMastheadHash, minimumEmployees = 0 } = {}) {
  const origin = HOSTS[name];
  if (!origin) throw new Error('Only the named Netlify and Cloudflare production hosts are supported.');
  const cookie = sessionHeader(session);
  const result = { origin, checks: {}, public: null, private: null, limitations: [] };
  async function get(path, authenticated = false) {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Invalid audit path.');
    try {
      const response = await fetchImpl(origin + path, {
        method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(20000),
        headers: authenticated && cookie ? { Cookie: cookie, 'Cache-Control': 'no-cache' } : { 'Cache-Control': 'no-cache' },
      });
      if (response.status >= 300 && response.status < 400) return { status: response.status, redirected: true };
      if (response.status !== 200) return { status: response.status };
      // Do not let a custom transport forward credentials to a different origin.
      if (response.url && new URL(response.url).origin !== origin) return { status: 0, wrongOrigin: true };
      return { status: 200, response };
    } catch { return { status: 0 }; }
  }
  async function json(path, authenticated = false) {
    const item = await get(path, authenticated);
    if (!item.response) return item;
    try { return { status: 200, body: await item.response.json() }; } catch { return { status: 200, invalidJson: true }; }
  }
  const login = await get('/admin/login');
  const loginText = login.response ? await login.response.text() : '';
  result.checks.loginPage = { passed: login.status === 200 && loginText.includes('Newsroom sign in'), status: login.status };
  result.checks.forgotPasswordLink = { passed: loginText.includes('/admin/forgot-password') };
  const recovery = await get('/admin/forgot-password');
  const recoveryText = recovery.response ? await recovery.response.text() : '';
  result.checks.recoveryPage = { passed: recovery.status === 200 && recoveryText.includes('Reset owner password'), status: recovery.status };
  result.checks.emailRecoveryControl = { passed: /Send Recovery Code|Resend Recovery Code/.test(recoveryText) };
  const masthead = await get('/brand/epaper-masthead.jpg');
  const mastheadHash = masthead.response ? sha256(Buffer.from(await masthead.response.arrayBuffer())) : null;
  result.checks.suppliedMasthead = { passed: !!mastheadHash && (!expectedMastheadHash || mastheadHash === expectedMastheadHash), status: masthead.status, hash: mastheadHash };

  const [catalog, editions] = await Promise.all([json('/api/catalog'), json('/api/epapers')]);
  const articles = []; let total, complete = false;
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = await json('/api/articles?status=published&limit=100&offset=' + offset);
    if (!Array.isArray(page.body?.articles) || !Number.isSafeInteger(page.body.total) || page.body.total < 0) break;
    if (total !== undefined && total !== page.body.total) break;
    total = page.body.total; articles.push(...page.body.articles);
    if (articles.length >= total) { complete = articles.length === total && new Set(articles.map(item => item.id)).size === total; break; }
    if (!page.body.articles.length) break;
  }
  const catalogValid = ['categories', 'tags', 'authors'].every(key => Array.isArray(catalog.body?.[key]));
  const editionsValid = Array.isArray(editions.body?.editions);
  result.checks.publicSnapshot = { passed: complete && catalogValid && editionsValid };
  if (result.checks.publicSnapshot.passed) result.public = {
    counts: { publishedArticles: total, categories: catalog.body.categories.length, tags: catalog.body.tags.length, authors: catalog.body.authors.length, publishedEpapers: editions.body.editions.length },
    // Entire public records are hashed in memory; article text and names are never printed.
    articlesHash: fingerprint([...articles].sort((a, b) => String(a.id).localeCompare(String(b.id)))),
    catalogHash: fingerprint(Object.fromEntries(['categories', 'tags', 'authors'].map(key => [key, [...catalog.body[key]].sort((a, b) => String(a.id).localeCompare(String(b.id)))]))),
    epapersHash: fingerprint([...editions.body.editions].sort((a, b) => String(a.id).localeCompare(String(b.id)))),
  };
  if (!complete) result.limitations.push('Public article snapshot incomplete, changed during read, or exceeded the 1,000-record safety cap.');

  if (cookie) {
    const current = await json('/api/auth/session', true);
    const owner = current.status === 200 && current.body?.user?.role === 'super_admin';
    result.checks.ownerSession = { passed: owner, status: current.status };
    if (owner) {
      const deployment = await json('/api/admin/deployment-status', true);
      const diagnostic = deployment.body;
      const sameOrigin = diagnostic?.requestOrigin === origin && diagnostic?.recoveryOrigin === origin;
      result.checks.runtimeOrigin = { passed: deployment.status === 200 && sameOrigin, status: deployment.status };
      result.checks.recoveryEmailConfigured = { passed: diagnostic?.configured?.recoveryEmail === true };
      result.checks.recoveryConfigured = { passed: diagnostic?.configured?.recoveryEmail === true || diagnostic?.configured?.backupCodes === true };
      result.releaseCommit = /^[a-f0-9]{40}$/i.test(diagnostic?.releaseCommit || '') ? diagnostic.releaseCommit : null;
      try { result.private = { source: 'live', ...statusSummary(diagnostic?.dataStatus) }; } catch { result.limitations.push('Live private backend/count/hash status could not be verified.'); }
      const dashboard = await get('/admin', true);
      const dashboardText = dashboard.response ? await dashboard.response.text() : '';
      result.checks.dashboardGenerator = { passed: dashboard.status === 200 && dashboardText.includes('/admin/epapers/generate') && dashboardText.includes('Generate E-Paper'), status: dashboard.status };
      const generator = await get('/admin/epapers/generate', true);
      const generatorText = generator.response ? await generator.response.text() : '';
      result.checks.generatorPage = { passed: generator.status === 200 && generatorText.includes('Select 10') && generatorText.includes('Generate E-Paper PDF'), status: generator.status };
      const employees = await json('/api/admin/employees', true);
      if (Array.isArray(employees.body?.employees) && catalogValid) {
        const active = employees.body.employees.filter(employee => !employee.removedAt);
        const authors = new Map(catalog.body.authors.map(author => [author.id, author]));
        result.checks.employeeAuthors = {
          passed: active.length >= minimumEmployees && employees.body.employees.length === result.private?.counts.employees && active.every(employee => { const author = authors.get(employee.id); return author && author.name === employee.name && author.role === (employee.designation || 'Editor') && (!employee.avatar || author.avatar === employee.avatar); }),
          minimumExpectedActiveEmployees: minimumEmployees,
          activeEmployees: active.length,
          missingAuthorEntries: active.filter(employee => !authors.has(employee.id)).length,
          designationOrPhotoMismatches: active.filter(employee => { const author = authors.get(employee.id); return author && (author.role !== (employee.designation || 'Editor') || (!!employee.avatar && author.avatar !== employee.avatar)); }).length,
        };
      } else result.limitations.push('Active employee author/photo/designation projection could not be verified.');
    }
  } else result.limitations.push('No owner session supplied: dashboard, generator, active employees and live backend are unverified.');
  if (offlineStatus && !result.private) result.private = { source: 'offline-status-file', ...statusSummary(offlineStatus) };
  result.checks.storageBackend = { passed: result.private?.source === 'live' && result.private.backend === name, observed: result.private?.backend || 'unverified' };
  result.limitations.push('This GET-only audit does not send recovery email, change passwords, save content, upload files or generate/download a PDF. Complete those browser smoke checks separately.');
  result.readyForPrimaryUse = ['loginPage', 'forgotPasswordLink', 'recoveryPage', 'emailRecoveryControl', 'suppliedMasthead', 'publicSnapshot', 'ownerSession', 'runtimeOrigin', 'recoveryConfigured', 'recoveryEmailConfigured', 'dashboardGenerator', 'generatorPage', 'employeeAuthors', 'storageBackend'].every(key => result.checks[key]?.passed);
  return result;
}
function compareHosts(netlify, cloudflare) {
  const comparison = { authoritativeHost: HOSTS.netlify, writesPerformed: false, privateComparisonComplete: [netlify.private, cloudflare.private].every(value => value && /^[a-f0-9]{64}$/.test(value.employeesHash || '') && /^[a-f0-9]{64}$/.test(value.databaseHash || '')), differences: [] };
  for (const scope of ['public', 'private']) {
    const a = netlify[scope], b = cloudflare[scope];
    if (!a || !b) { comparison.differences.push(scope + ':unverified'); continue; }
    for (const key of new Set([...Object.keys(a.counts || {}), ...Object.keys(b.counts || {})])) {
      if (a.counts?.[key] === undefined || b.counts?.[key] === undefined) comparison.differences.push(scope + '.counts.' + key + ':unverified');
      else if (a.counts[key] !== b.counts[key]) comparison.differences.push(scope + '.counts.' + key);
    }
    for (const key of scope === 'public' ? ['articlesHash', 'catalogHash', 'epapersHash'] : ['databaseHash', 'employeesHash']) {
      if (!a[key] || !b[key]) comparison.differences.push(scope + '.' + key + ':unverified');
      else if (a[key] !== b[key]) comparison.differences.push(scope + '.' + key);
    }
  }
  comparison.recordsAgree = comparison.differences.length === 0;
  return comparison;
}
async function main(args = process.argv.slice(2)) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--offline-only') { options[flag] = true; continue; }
    const value = args[++i];
    if (!['--output', '--netlify-status', '--cloudflare-status', '--netlify-database', '--cloudflare-database', '--minimum-employees'].includes(flag) || !value) throw new Error('Invalid audit option.');
    options[flag] = value;
  }
  const minimumEmployees = Number(options['--minimum-employees'] || 3);
  if (!Number.isSafeInteger(minimumEmployees) || minimumEmployees < 0 || minimumEmployees > 1000) throw new Error('Invalid minimum employee count.');
  const expectedMastheadHash = await fs.readFile(require('node:path').join(__dirname, '../public/brand/epaper-masthead.jpg')).then(sha256).catch(() => undefined);
  const reports = {};
  for (const name of ['netlify', 'cloudflare']) {
    const offlineStatus = options['--' + name + '-status'] ? statusSummary(JSON.parse(await fs.readFile(options['--' + name + '-status'], 'utf8'))) : undefined;
    const offlineDatabase = options['--' + name + '-database'] ? databaseSummary(JSON.parse(await fs.readFile(options['--' + name + '-database'], 'utf8')), name) : undefined;
    if (offlineStatus && offlineDatabase && offlineStatus.databaseHash !== offlineDatabase.databaseHash) throw new Error('Status and database files disagree.');
    if (options['--offline-only']) reports[name] = {
      origin: HOSTS[name], checks: {}, public: null,
      private: offlineStatus ? { source: 'offline-status-file', ...offlineStatus } : offlineDatabase ? { source: 'offline-database-file', ...offlineDatabase } : null,
      limitations: ['Offline comparison only: live deployment, runtime, media and authentication are not verified.', ...(offlineDatabase && !offlineStatus ? ['Employee registry/count/hash are not present in the raw database file and remain unverified.'] : [])],
      readyForPrimaryUse: false,
    };
    else reports[name] = await auditHost(name, {
      session: process.env['SUNRISE_' + name.toUpperCase() + '_SESSION'], expectedMastheadHash, minimumEmployees, offlineStatus,
    });
  }
  const report = { checkedAt: new Date().toISOString(), primaryHost: HOSTS.netlify, ...reports, reconciliation: compareHosts(reports.netlify, reports.cloudflare) };
  const output = JSON.stringify(report, null, 2) + '\n';
  if (options['--output']) await fs.writeFile(options['--output'], output, { mode: 0o600 });
  process.stdout.write(output);
  if (!report.netlify.readyForPrimaryUse || !report.reconciliation.recordsAgree) process.exitCode = 2;
}
module.exports = { HOSTS, auditHost, compareHosts, statusSummary, databaseSummary, sessionHeader, fingerprint, main };
if (require.main === module) main().catch(() => { process.stderr.write('Readiness audit could not complete. Check connectivity, input format and private local session configuration. No credentials or response bodies were printed.\n'); process.exitCode = 1; });
