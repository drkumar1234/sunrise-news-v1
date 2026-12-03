const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { auditHost, compareHosts, statusSummary, databaseSummary, sessionHeader, fingerprint, HOSTS } = require('../scripts/production-readiness.cjs');

const hash = 'a'.repeat(64), employeeHash = 'b'.repeat(64);
const session = 'sunrise_admin=private_payload.private_signature';
const status = backend => ({ backend, databaseHash: hash, employeesHash: employeeHash, counts: { articles: 1, revisions: 2, epapers: 1, subscribers: 3, employees: 1 } });
function fixture({ name = 'netlify', authenticated = true, backend = name, missingAuthor = false, wrongRole = false, missingFeature = false } = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    assert.equal(new URL(url).origin, HOSTS[name]);
    const path = new URL(url).pathname;
    const author = { id: 'employee-test', name: 'PRIVATE NAME MUST NOT APPEAR', role: wrongRole ? 'Editor' : 'Reporter', avatar: '/api/media/avatar.jpg' };
    const data = {
      '/api/catalog': { categories: [{ id: 'category-1' }], tags: [], authors: missingAuthor ? [] : [author] },
      '/api/epapers': { editions: [{ id: 'paper-1' }] },
      '/api/articles': { articles: [{ id: 'story-1', headline: 'PRIVATE CONTENT MUST NOT APPEAR', body: 'Article body' }], total: 1 },
      '/api/auth/session': { user: { role: 'super_admin', name: 'PRIVATE OWNER MUST NOT APPEAR' } },
      '/api/admin/deployment-status': { requestOrigin: HOSTS[name], recoveryOrigin: HOSTS[name], backend, configured: { owner: true, backupCodes: true, recoveryEmail: true }, dataStatus: status(backend) },
      '/api/admin/employees': { employees: [{ id: author.id, name: author.name, email: 'private@example.test', role: 'editor', designation: 'Reporter', avatar: author.avatar }] },
    };
    if (['/api/auth/session', '/api/admin/deployment-status', '/api/admin/employees', '/admin', '/admin/epapers/generate'].includes(path) && !authenticated) return Response.json({ error: 'Sign in' }, { status: 401 });
    if (data[path]) return Response.json(data[path]);
    if (path === '/admin/login') return new Response('Newsroom sign in <a href="/admin/forgot-password">Forgot password?</a>');
    if (path === '/admin/forgot-password') return new Response('Reset owner password ' + (missingFeature ? '' : 'Send Recovery Code'));
    if (path === '/admin') return new Response(missingFeature ? 'Old dashboard' : '<a href="/admin/epapers/generate">Generate E-Paper</a>');
    if (path === '/admin/epapers/generate') return new Response('Select 10–15 published stories Generate E-Paper PDF');
    if (path === '/brand/epaper-masthead.jpg') return new Response(new Uint8Array([255, 216, 255, 217]));
    return new Response('Not found', { status: 404 });
  };
  return { fetchImpl, calls };
}

test('readiness uses GET only, scopes a single session to its host, and emits no content or credentials', async () => {
  const mock = fixture();
  const report = await auditHost('netlify', { fetchImpl: mock.fetchImpl, session });
  assert.equal(report.readyForPrimaryUse, true);
  assert.equal(report.checks.storageBackend.observed, 'netlify');
  assert.equal(report.checks.employeeAuthors.activeEmployees, 1);
  assert.equal(report.public.counts.publishedArticles, 1);
  assert.ok(mock.calls.every(call => call.options.method === 'GET' && call.options.redirect === 'manual'));
  for (const call of mock.calls.filter(call => new URL(call.url).pathname === '/api/articles')) assert.equal(call.options.headers.Cookie, undefined);
  assert.equal(mock.calls.find(call => new URL(call.url).pathname === '/api/admin/deployment-status').options.headers.Cookie, session);
  const output = JSON.stringify(report);
  for (const secret of ['PRIVATE NAME', 'PRIVATE OWNER', 'PRIVATE CONTENT', 'private@example.test', 'private_payload', 'private_signature', 'Article body']) assert.ok(!output.includes(secret));
});

test('public success or an offline status cannot claim authenticated Netlify runtime readiness', async () => {
  const mock = fixture();
  const report = await auditHost('netlify', { fetchImpl: mock.fetchImpl, offlineStatus: status('netlify') });
  assert.equal(report.readyForPrimaryUse, false);
  assert.equal(report.private.source, 'offline-status-file');
  assert.equal(report.checks.storageBackend.passed, false);
  assert.ok(!mock.calls.some(call => new URL(call.url).pathname === '/api/admin/deployment-status'));
  assert.ok(report.limitations.some(value => value.includes('No owner session')));
});

test('wrong storage backend, old feature build and missing employee bylines fail readiness independently', async () => {
  for (const options of [{ backend: 'cloudflare' }, { missingFeature: true }, { missingAuthor: true }, { wrongRole: true }]) {
    const mock = fixture(options);
    const report = await auditHost('netlify', { fetchImpl: mock.fetchImpl, session });
    assert.equal(report.readyForPrimaryUse, false);
  }
});

test('redirects are not followed and invalid hosts or cookie dumps are rejected', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => { calls.push({ url, options }); return new Response(null, { status: 302, headers: { location: 'https://other.example' } }); };
  const report = await auditHost('netlify', { fetchImpl, session });
  assert.equal(report.readyForPrimaryUse, false);
  assert.ok(calls.every(call => new URL(call.url).origin === HOSTS.netlify && call.options.redirect === 'manual'));
  await assert.rejects(() => auditHost('https://other.example', { fetchImpl, session }));
  assert.throws(() => sessionHeader(session + '; other=value'));
  assert.throws(() => sessionHeader('Bearer secret'));
});

test('reconciliation identifies counts/hash differences without exposing records or inferring equality from counts alone', async () => {
  const a = await auditHost('netlify', { ...fixture(), session });
  const b = await auditHost('cloudflare', { ...fixture({ name: 'cloudflare' }), session });
  assert.equal(compareHosts(a, b).recordsAgree, true);
  b.private.databaseHash = 'c'.repeat(64);
  const result = compareHosts(a, b);
  assert.equal(result.recordsAgree, false);
  assert.deepEqual(result.differences, ['private.databaseHash']);
  assert.equal(result.authoritativeHost, HOSTS.netlify);
  assert.equal(result.writesPerformed, false);
  b.private = null;
  assert.equal(compareHosts(a, b).privateComparisonComplete, false);
  assert.ok(compareHosts(a, b).differences.includes('private:unverified'));
});

test('only validated status fields are retained; supplied image hash is checked exactly', async () => {
  const input = { ...status('netlify'), registry: { passwordHash: 'DO NOT RETAIN' }, unexpected: 'SECRET' };
  assert.deepEqual(statusSummary(input), status('netlify'));
  assert.throws(() => statusSummary({ ...input, backend: 'local' }));
  assert.throws(() => statusSummary({ ...input, counts: { ...input.counts, employees: -1 } }));
  assert.equal(fingerprint({ b: 1, a: 2 }), fingerprint({ a: 2, b: 1 }));
  const mock = fixture();
  const expected = createHash('sha256').update(new Uint8Array([255, 216, 255, 217])).digest('hex');
  assert.equal((await auditHost('netlify', { fetchImpl: mock.fetchImpl, session, expectedMastheadHash: expected })).checks.suppliedMasthead.passed, true);
  assert.equal((await auditHost('netlify', { fetchImpl: mock.fetchImpl, session, expectedMastheadHash: hash })).checks.suppliedMasthead.passed, false);
});

test('raw database summary exposes counts and a fingerprint but cannot prove employee reconciliation', () => {
  const database = { articles: [{ body: 'PRIVATE STORY' }], revisions: [{ privateNote: 'SECRET' }], epapers: [], subscribers: [{ email: 'private@example.test' }], settings: { privateField: 'SECRET' } };
  const summary = databaseSummary(database, 'netlify');
  assert.deepEqual(summary.counts, { articles: 1, revisions: 1, epapers: 0, subscribers: 1 });
  assert.equal(summary.databaseHash, createHash('sha256').update(JSON.stringify(database)).digest('hex'));
  assert.ok(!JSON.stringify(summary).includes('PRIVATE'));
  assert.ok(!JSON.stringify(summary).includes('private@example.test'));
  const report = compareHosts({ public: null, private: summary }, { public: null, private: status('cloudflare') });
  assert.equal(report.privateComparisonComplete, false);
  assert.equal(report.recordsAgree, false);
  assert.ok(report.differences.includes('private.employeesHash:unverified'));
  assert.ok(report.differences.includes('private.counts.employees:unverified'));
  assert.throws(() => databaseSummary({ articles: [] }, 'netlify'));
  assert.throws(() => databaseSummary(database, 'untrusted'));
});
