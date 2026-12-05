#!/usr/bin/env node

/**
 * Read-only partner launch smoke test.
 *
 *   SMOKE_BASE_URL=https://www.getnextcall.com node scripts/partner-smoke.mjs
 *
 * No credentials, writes, emails, or cron runs. The script checks public routes,
 * auth redirects, static assets, and that both partner cron routes reject an
 * unauthenticated request. Health may be degraded without failing the smoke.
 */

const rawBase = process.env.SMOKE_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
let baseUrl;
try {
  const parsed = new URL(rawBase);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
  baseUrl = parsed.origin;
} catch {
  console.error(`Invalid SMOKE_BASE_URL: ${rawBase}`);
  process.exit(2);
}

const TIMEOUT_MS = 15000;
const results = [];

function join(path) {
  return `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
}

function locationPath(response) {
  const location = response.headers.get('location');
  if (!location) return null;
  try {
    return new URL(location, baseUrl).pathname;
  } catch {
    return location;
}
}

async function fetchProbe(path) {
  const response = await fetch(join(path), {
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'user-agent': 'nextcall-partner-smoke/1.0' },
  });
  const contentType = response.headers.get('content-type') || '';
  if (contentType.startsWith('image/') && !contentType.includes('svg')) {
    const bytes = (await response.arrayBuffer()).byteLength;
    return { response, contentType, bytes, body: '' };
  }
  const body = await response.text();
  return { response, contentType, bytes: Buffer.byteLength(body), body };
}

async function check(name, path, verify) {
  try {
    const probe = await fetchProbe(path);
    const outcome = await verify(probe);
    if (outcome?.warn) {
      results.push({ name, path, state: 'warn', detail: outcome.detail });
      return;
    }
    results.push({ name, path, state: 'pass', detail: outcome?.detail || `${probe.response.status}` });
  } catch (error) {
    results.push({
      name,
      path,
      state: 'fail',
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}

function expectStatus(probe, allowed) {
  if (!allowed.includes(probe.response.status)) {
    throw new Error(`expected ${allowed.join('/')} but received ${probe.response.status}`);
  }
}

function expectRedirect(probe, fragment) {
  expectStatus(probe, [301, 302, 303, 307, 308]);
  const path = locationPath(probe.response);
  if (!path) throw new Error('redirect had no Location header');
  if (!path.includes(fragment)) {
    throw new Error(`expected redirect to include ${fragment}, received ${path}`);
  }
  return { detail: `${probe.response.status} → ${path}` };
}

console.log(`Partner smoke test against ${baseUrl}\n`);

await check('Health endpoint responds', '/api/health', (probe) => {
  expectStatus(probe, [200, 503]);
  if (probe.response.status === 503) {
    return { warn: true, detail: '503 degraded (check required environment variables)' };
  }
  return { detail: '200 healthy' };
});

await check('Public partner program page', '/partners', (probe) => {
  expectStatus(probe, [200]);
  if (!probe.body.includes('NextCall Partner Program')) {
    throw new Error('page did not contain the partner program title');
  }
  return { detail: '200 with program copy' };
});

await check('Public partner terms page', '/partners/terms', (probe) => {
  expectStatus(probe, [200]);
  if (!/Partner Program Terms/i.test(probe.body)) {
    throw new Error('terms page did not contain the terms title');
  }
  return { detail: '200 with terms copy' };
});

await check('Invalid referral falls back home', '/r/NOTAREALCODE', (probe) => {
  const redirect = expectRedirect(probe, '');
  const path = locationPath(probe.response);
  if (path !== '/') throw new Error(`expected redirect to /, received ${path}`);
  return redirect;
});

await check('Partner dashboard requires auth', '/partner', (probe) => expectRedirect(probe, 'sign-in'));
await check('Partner asset page requires auth', '/partner/assets', (probe) => expectRedirect(probe, 'sign-in'));
await check('Admin partner area requires auth', '/admin/partners', (probe) => expectRedirect(probe, ''));

await check('Social PNG is served', '/partner-assets/nextcall-partner-banner-1200x630.png', (probe) => {
  expectStatus(probe, [200]);
  if (!probe.contentType.startsWith('image/png')) {
    throw new Error(`unexpected content-type: ${probe.contentType}`);
  }
  if (probe.bytes < 10000) throw new Error(`image is unexpectedly small: ${probe.bytes} bytes`);
  return { detail: `200 ${probe.bytes} bytes` };
});

await check('Editable SVG is served', '/partner-assets/nextcall-partner-banner-1200x630.svg', (probe) => {
  expectStatus(probe, [200]);
  if (!probe.contentType.includes('svg')) {
    throw new Error(`unexpected content-type: ${probe.contentType}`);
  }
  if (!probe.body.includes('<svg')) throw new Error('SVG body was not an SVG document');
  return { detail: `200 ${probe.bytes} bytes` };
});

await check('Notification cron rejects anonymous call', '/api/cron/partner-notifications', (probe) => {
  expectStatus(probe, [401]);
  return { detail: '401 unauthorized' };
});

await check('Statement cron rejects anonymous call', '/api/cron/partner-statements', (probe) => {
  expectStatus(probe, [401]);
  return { detail: '401 unauthorized' };
});

for (const result of results) {
  const mark = result.state === 'pass' ? '✓' : result.state === 'warn' ? '!' : '✗';
  console.log(`${mark} ${result.name}`);
  console.log(`  ${result.path} — ${result.detail}`);
}

const passed = results.filter((result) => result.state === 'pass').length;
const warned = results.filter((result) => result.state === 'warn').length;
const failed = results.filter((result) => result.state === 'fail').length;
console.log(`\n${passed} passed, ${warned} warnings, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
