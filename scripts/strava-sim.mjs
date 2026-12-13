#!/usr/bin/env node
// A local stand-in for Strava, for development only: OAuth, tokens, uploads and the few API calls
// TempoBuilder makes. See docs/SIMULATORS.md. Binds to 127.0.0.1 only.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    port: { type: 'string', default: process.env.STRAVA_SIM_PORT ?? '5175' },
    'process-ms': { type: 'string', default: '5000' },
    'token-ttl': { type: 'string', default: '21600' },
    quiet: { type: 'boolean', default: false },
  },
});
const port = Number(args.port);

const state = {
  codes: new Map(), // code -> { redirectUri, scope, athleteId }
  tokens: new Map(), // access token -> { athleteId, scope, expiresAt }
  refresh: new Map(), // refresh token -> { athleteId, scope, accessToken }
  uploads: [],
  activities: new Map(),
  nextUpload: 9_000_001,
  nextActivity: 7_000_001,
  faults: { rateLimit: false, revoked: false, uploadError: false, slowMs: 0, tokenTtl: Number(args['token-ttl']) },
  authorizeDefaultWrite: true,
  requests: 0,
};
const processMs = Number(args['process-ms']);
const ATHLETE = { id: 1_234_567, firstname: 'Sim', lastname: 'Rider', username: 'sim_rider', resource_state: 2 };

const log = (...parts) => { if (!args.quiet) console.log(new Date().toISOString().slice(11, 23), ...parts); };
const token = (prefix) => `${prefix}${randomBytes(20).toString('hex')}`;
const nowSec = () => Math.floor(Date.now() / 1000);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function send(res, status, body, headers = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'content-type': typeof body === 'string' ? 'text/html; charset=utf-8' : 'application/json', ...headers });
  res.end(text);
}
const authError = (field = 'access_token', code = 'invalid') => ({ message: 'Authorization Error', errors: [{ resource: 'Athlete', field, code }] });
const badRequest = (resource, field, code) => ({ message: 'Bad Request', errors: [{ resource, field, code }] });

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function readForm(req, body) {
  const type = req.headers['content-type'] ?? '';
  if (type.includes('application/json')) return JSON.parse(body.toString('utf8') || '{}');
  return Object.fromEntries(new URLSearchParams(body.toString('utf8')));
}

const html = (title, content) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{font:16px system-ui;margin:0;background:#fc4c02;min-height:100vh;display:grid;place-items:center}main{background:#fff;border-radius:12px;padding:28px;max-width:420px;box-shadow:0 8px 30px #0003}h1{font-size:20px;margin:0 0 8px}p{color:#444}label{display:flex;gap:8px;align-items:center;margin:14px 0}button{font:inherit;padding:10px 18px;border-radius:8px;border:1px solid #bbb;background:#fff;cursor:pointer}button.go{background:#fc4c02;color:#fff;border-color:#fc4c02}small{color:#777}</style><main>${content}</main>`;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function validRedirect(value) {
  try { const url = new URL(value); return (url.protocol === 'http:' || url.protocol === 'https:') && ['localhost', '127.0.0.1'].includes(url.hostname); } catch { return false; }
}

// ── OAuth ────────────────────────────────────────────────────────────────────

function authorizePage(url, res) {
  const q = url.searchParams;
  const redirectUri = q.get('redirect_uri') ?? '';
  if (!q.get('client_id')) return send(res, 400, badRequest('Application', 'client_id', 'invalid'));
  if (q.get('response_type') !== 'code') return send(res, 400, badRequest('Authorize', 'response_type', 'invalid'));
  if (!validRedirect(redirectUri)) return send(res, 400, badRequest('Application', 'redirect_uri', 'invalid'));
  const scope = q.get('scope') ?? '';
  const hidden = ['client_id', 'redirect_uri', 'state', 'scope', 'approval_prompt'].map((name) => `<input type="hidden" name="${name}" value="${escapeHtml(q.get(name) ?? '')}">`).join('');
  const wantsWrite = scope.split(/[\s,]+/).includes('activity:write');
  send(res, 200, html('Authorize TempoBuilder (simulated Strava)', `<h1>Authorize TempoBuilder (simulated Strava)</h1>
<p>TempoBuilder wants to: view your profile${wantsWrite ? ' and upload activities' : ''}.</p>
<form method="post" action="/oauth/authorize">${hidden}
${wantsWrite ? `<label><input type="checkbox" name="allow_write" value="1" ${state.authorizeDefaultWrite ? 'checked' : ''}> Upload your activities to Strava (activity:write)</label>` : ''}
<p><small>Scopes requested: ${escapeHtml(scope || 'none')}</small></p>
<button class="go" type="submit" name="decision" value="authorize">Authorize</button>
<button type="submit" name="decision" value="cancel">Cancel</button></form>`));
}

async function authorizeDecision(req, res) {
  const form = await readForm(req, await readBody(req));
  const redirectUri = form.redirect_uri ?? '';
  if (!validRedirect(redirectUri)) return send(res, 400, badRequest('Application', 'redirect_uri', 'invalid'));
  const target = new URL(redirectUri);
  if (form.state) target.searchParams.set('state', form.state);
  if (form.decision !== 'authorize') {
    target.searchParams.set('error', 'access_denied');
  } else {
    const requested = (form.scope ?? '').split(/[\s,]+/).filter(Boolean);
    const granted = ['read', ...requested.filter((scope) => scope !== 'read' && (scope !== 'activity:write' || form.allow_write === '1'))];
    const code = token('code_');
    state.codes.set(code, { redirectUri, scope: granted.join(','), athleteId: ATHLETE.id });
    target.searchParams.set('code', code);
    target.searchParams.set('scope', granted.join(','));
  }
  log('authorize ->', target.search);
  res.writeHead(302, { location: target.toString() });
  res.end();
}

function issueTokens(athleteId, scope) {
  const accessToken = token('at_');
  const refreshToken = token('rt_');
  const expiresAt = nowSec() + state.faults.tokenTtl;
  state.tokens.set(accessToken, { athleteId, scope, expiresAt });
  state.refresh.set(refreshToken, { athleteId, scope, accessToken });
  return { token_type: 'Bearer', access_token: accessToken, refresh_token: refreshToken, expires_at: expiresAt, expires_in: state.faults.tokenTtl };
}

async function tokenEndpoint(req, res) {
  const form = await readForm(req, await readBody(req));
  if (!form.client_id || !form.client_secret) return send(res, 401, authError('client_secret', 'invalid'));
  if (form.grant_type === 'authorization_code') {
    const entry = state.codes.get(form.code);
    state.codes.delete(form.code);
    if (!entry) return send(res, 400, badRequest('RequestToken', 'code', 'invalid'));
    log('token: code exchange');
    return send(res, 200, { ...issueTokens(entry.athleteId, entry.scope), athlete: ATHLETE });
  }
  if (form.grant_type === 'refresh_token') {
    const entry = state.refresh.get(form.refresh_token);
    if (state.faults.revoked || !entry) return send(res, 400, badRequest('RefreshToken', 'refresh_token', 'invalid'));
    const current = state.tokens.get(entry.accessToken);
    // Strava returns the unchanged access token while it has more than an hour left.
    if (current && current.expiresAt - nowSec() > 3600) {
      log('token: refresh (unchanged)');
      return send(res, 200, { token_type: 'Bearer', access_token: entry.accessToken, refresh_token: form.refresh_token, expires_at: current.expiresAt, expires_in: current.expiresAt - nowSec() });
    }
    state.refresh.delete(form.refresh_token);
    state.tokens.delete(entry.accessToken);
    log('token: refresh (new tokens)');
    return send(res, 200, issueTokens(entry.athleteId, entry.scope));
  }
  return send(res, 400, badRequest('Application', 'grant_type', 'invalid'));
}

async function revokeEndpoint(req, res, url) {
  const body = await readBody(req);
  const form = await readForm(req, body).catch(() => ({}));
  const basic = (req.headers.authorization ?? '').startsWith('Basic ');
  const value = form.token ?? form.access_token ?? url.searchParams.get('access_token');
  if (url.pathname.endsWith('/revoke') && !basic) return send(res, 401, authError('Authorization', 'invalid'));
  if (!value) return send(res, 400, badRequest('Token', 'token', 'missing'));
  const entry = state.refresh.get(value) ?? [...state.refresh.values()].find((candidate) => candidate.accessToken === value);
  if (entry) {
    for (const [key, candidate] of state.refresh) if (candidate.athleteId === entry.athleteId) state.refresh.delete(key);
    for (const [key, candidate] of state.tokens) if (candidate.athleteId === entry.athleteId) state.tokens.delete(key);
  }
  log('revoke', entry ? 'tokens removed' : 'unknown token');
  send(res, 200, url.pathname.endsWith('/deauthorize') ? { access_token: value } : '');
}

// ── API ──────────────────────────────────────────────────────────────────────

function authenticate(req, res) {
  const header = req.headers.authorization ?? '';
  const entry = header.startsWith('Bearer ') ? state.tokens.get(header.slice(7)) : undefined;
  if (state.faults.rateLimit) {
    send(res, 429, { message: 'Rate Limit Exceeded', errors: [{ resource: 'Application', field: 'rate limit', code: 'exceeded' }] }, { 'x-ratelimit-limit': '200,2000', 'x-ratelimit-usage': '215,2150', 'retry-after': '900' });
    return null;
  }
  if (state.faults.revoked || !entry || entry.expiresAt <= nowSec()) { send(res, 401, authError()); return null; }
  return entry;
}

/** What Strava would find in a TCX: enough to tell a real file from junk and to show what was uploaded. */
function inspectTcx(text) {
  const trackpoints = (text.match(/<Trackpoint>/g) ?? []).length;
  const time = text.match(/<Id>([^<]+)<\/Id>/)?.[1] ?? text.match(/<Time>([^<]+)<\/Time>/)?.[1] ?? null;
  const valid = text.trimStart().startsWith('<?xml') && /<TrainingCenterDatabase/.test(text) && /<\/TrainingCenterDatabase>\s*$/.test(text);
  return {
    valid, trackpoints, startTime: time,
    sport: text.match(/<Activity Sport="([^"]+)"/)?.[1] ?? null,
    hasPower: /<(?:\w+:)?Watts>/.test(text), hasHeartRate: /<HeartRateBpm>/.test(text), hasCadence: /<Cadence>/.test(text),
    laps: (text.match(/<Lap /g) ?? []).length,
  };
}

async function createUpload(req, res) {
  const entry = authenticate(req, res);
  if (!entry) return;
  if (!entry.scope.split(',').includes('activity:write')) return send(res, 401, authError('activity:write', 'missing'));
  let form;
  try {
    form = await new Response(await readBody(req), { headers: { 'content-type': req.headers['content-type'] ?? '' } }).formData();
  } catch { return send(res, 400, { id: null, error: 'Upload must be multipart/form-data.', status: 'There was an error processing your activity.', activity_id: null }); }
  const file = form.get('file');
  const dataType = String(form.get('data_type') ?? '');
  if (!(file instanceof Blob)) return send(res, 400, { message: 'Bad Request', errors: [{ resource: 'Upload', field: 'file', code: 'missing' }] });
  if (!['fit', 'fit.gz', 'tcx', 'tcx.gz', 'gpx', 'gpx.gz'].includes(dataType)) return send(res, 400, { message: 'Bad Request', errors: [{ resource: 'Upload', field: 'data_type', code: 'invalid' }] });
  if (state.faults.slowMs) await sleep(state.faults.slowMs);
  const bytes = Buffer.from(await file.arrayBuffer());
  const filename = file.name || 'upload';
  const id = state.nextUpload++;
  const text = dataType === 'tcx' ? bytes.toString('utf8') : '';
  const upload = {
    id, filename, dataType, bytes: bytes.length, body: bytes, contentType: file.type || 'application/octet-stream',
    name: String(form.get('name') ?? ''), description: String(form.get('description') ?? ''), externalId: String(form.get('external_id') ?? ''),
    createdAt: Date.now(), inspected: dataType === 'tcx' ? inspectTcx(text) : null, activityId: null, error: null, finished: false,
  };
  state.uploads.push(upload);
  log(`upload ${id}: ${filename} (${bytes.length} bytes, ${dataType})`, upload.inspected ?? '');
  send(res, 201, publicUpload(upload));
}

function settle(upload) {
  if (upload.finished || Date.now() - upload.createdAt < processMs) return;
  upload.finished = true;
  const parsed = upload.inspected;
  const startKey = parsed?.startTime ?? null;
  const duplicate = state.uploads.find((other) => other !== upload && other.activityId
    && ((upload.externalId && other.externalId === upload.externalId) || (startKey && other.inspected?.startTime === startKey)));
  if (state.faults.uploadError) upload.error = `${upload.filename} There was an error processing your activity.`;
  else if (parsed && (!parsed.valid || parsed.trackpoints === 0)) upload.error = 'Improperly formatted XML (the file could not be parsed or has no trackpoints).';
  else if (duplicate) upload.error = `${upload.filename} duplicate of <a href='/activities/${duplicate.activityId}' target='_blank'>activity</a>`;
  else {
    upload.activityId = state.nextActivity++;
    state.activities.set(upload.activityId, {
      id: upload.activityId, name: upload.name, description: upload.description, sport_type: parsed?.sport === 'Biking' ? 'VirtualRide' : 'Ride', type: 'Ride',
      trainer: true, external_id: upload.externalId, upload_id: upload.id, start_date: parsed?.startTime, athlete: { id: ATHLETE.id }, resource_state: 3,
    });
  }
}

function publicUpload(upload) {
  settle(upload);
  const processing = !upload.finished;
  return {
    id: upload.id, id_str: String(upload.id), external_id: upload.externalId,
    error: upload.error,
    status: processing ? 'Your activity is still being processed.' : upload.error ? 'There was an error processing your activity.' : 'Your activity is ready.',
    activity_id: upload.activityId,
  };
}

async function api(req, res, url) {
  state.requests += 1;
  const path = url.pathname.replace(/^\/api\/v3/, '');
  if (path === '/athlete' && req.method === 'GET') { if (!authenticate(req, res)) return; return send(res, 200, { ...ATHLETE, resource_state: 3 }); }
  if (path === '/uploads' && req.method === 'POST') return createUpload(req, res);
  const upload = path.match(/^\/uploads\/(\d+)$/);
  if (upload && req.method === 'GET') {
    if (!authenticate(req, res)) return;
    if (state.faults.slowMs) await sleep(state.faults.slowMs);
    const found = state.uploads.find((candidate) => String(candidate.id) === upload[1]);
    return found ? send(res, 200, publicUpload(found)) : send(res, 404, { message: 'Record Not Found', errors: [{ resource: 'Upload', field: 'id', code: 'not found' }] });
  }
  const activity = path.match(/^\/activities\/(\d+)$/);
  if (activity && ['GET', 'PUT'].includes(req.method)) {
    if (!authenticate(req, res)) return;
    const found = state.activities.get(Number(activity[1]));
    if (!found) return send(res, 404, { message: 'Record Not Found', errors: [{ resource: 'Activity', field: 'id', code: 'not found' }] });
    if (req.method === 'PUT') Object.assign(found, JSON.parse((await readBody(req)).toString('utf8') || '{}'));
    return send(res, 200, found);
  }
  return send(res, 404, { message: 'Record Not Found', errors: [] });
}

// ── Simulator control ────────────────────────────────────────────────────────

async function control(req, res, url) {
  if (url.pathname === '/__sim/fault' && req.method === 'POST') {
    const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
    const on = body.on !== false;
    switch (body.name) {
      case 'rate-limit': state.faults.rateLimit = on; break;
      case 'revoked': state.faults.revoked = on; break;
      case 'upload-error': state.faults.uploadError = on; break;
      case 'slow': state.faults.slowMs = on ? Number(body.ms ?? 3000) : 0; break;
      case 'short-expiry': state.faults.tokenTtl = on ? Number(body.seconds ?? 120) : Number(args['token-ttl']); break;
      case 'expire-tokens': for (const entry of state.tokens.values()) entry.expiresAt = nowSec() - 1; break;
      case 'deny-write': state.authorizeDefaultWrite = !on; break;
      case 'clear': Object.assign(state.faults, { rateLimit: false, revoked: false, uploadError: false, slowMs: 0, tokenTtl: Number(args['token-ttl']) }); state.authorizeDefaultWrite = true; break;
      case 'reset': state.uploads.length = 0; state.activities.clear(); state.tokens.clear(); state.refresh.clear(); state.codes.clear(); break;
      default: return send(res, 400, { error: `Unknown fault ${body.name}` });
    }
    log('fault', body.name, on);
    return send(res, 200, { faults: state.faults });
  }
  if (url.pathname === '/__sim/state') {
    return send(res, 200, {
      faults: state.faults, authorizeDefaultWrite: state.authorizeDefaultWrite, requests: state.requests, connectedTokens: state.tokens.size,
      uploads: state.uploads.map((upload) => ({ ...publicUpload(upload), filename: upload.filename, dataType: upload.dataType, bytes: upload.bytes, name: upload.name, description: upload.description, file: upload.inspected })),
    });
  }
  const file = url.pathname.match(/^\/__sim\/uploads\/(\d+)\/file$/);
  if (file) {
    const found = state.uploads.find((upload) => String(upload.id) === file[1]);
    if (!found) return send(res, 404, { error: 'No such upload' });
    res.writeHead(200, { 'content-type': found.contentType, 'content-disposition': `attachment; filename="${found.filename}"` });
    return res.end(found.body);
  }
  return send(res, 404, { error: 'Unknown simulator path' });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
  // Only answer requests addressed to this machine, so a web page cannot reach it through DNS rebinding.
  if (!new Set([`127.0.0.1:${port}`, `localhost:${port}`]).has(req.headers.host ?? '')) return send(res, 421, 'Misdirected request');
  try {
    if (url.pathname.startsWith('/__sim/')) {
      // Test controls take JSON only, so a cross-site form or text/plain fetch cannot change faults.
      if (req.method === 'POST' && !(req.headers['content-type'] ?? '').startsWith('application/json')) return send(res, 415, 'Use application/json');
      return await control(req, res, url);
    }
    if (url.pathname.startsWith('/api/v3/')) return await api(req, res, url);
    if (url.pathname === '/oauth/authorize') return req.method === 'POST' ? await authorizeDecision(req, res) : authorizePage(url, res);
    if (url.pathname === '/oauth/token' && req.method === 'POST') return await tokenEndpoint(req, res);
    if ((url.pathname === '/oauth/revoke' || url.pathname === '/oauth/deauthorize') && req.method === 'POST') return await revokeEndpoint(req, res, url);
    if (url.pathname === '/') return send(res, 200, html('Strava simulator', '<h1>Strava simulator</h1><p>Running. <a href="/__sim/state">State</a></p>'));
    return send(res, 404, { message: 'Record Not Found', errors: [] });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) send(res, 500, { message: 'Internal Server Error', errors: [] });
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Strava simulator on http://127.0.0.1:${port}`);
  console.log(`  STRAVA_OAUTH_BASE_URL=http://127.0.0.1:${port}/oauth`);
  console.log(`  STRAVA_API_BASE_URL=http://127.0.0.1:${port}/api/v3`);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
