import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

// Isolated in-memory Postgres; never loads .env or touches production services.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.OTP_HASH_SECRET = crypto.randomBytes(32).toString('hex');
process.env.CSRF_SECRET = crypto.randomBytes(32).toString('hex');
process.env.ADMIN_OTP_RECIPIENT = 'private-security-mailbox@example.test';
process.env.RATE_LIMIT_DISABLED = '1';
delete process.env.REDIS_URL;
const run = promisify(execFile);
const PASSWORD = 'avatar-integration-password-123';
let db, pg, socket, http, base;
const deliveries = [];

before(async () => {
  const schema = fileURLToPath(new URL('../prisma/schema.prisma', import.meta.url));
  const cli = fileURLToPath(new URL('../node_modules/prisma/build/index.js', import.meta.url));
  pg = await PGlite.create();
  process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/postgres';
  const { stdout } = await run(process.execPath, [cli, 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', schema, '--script'], { env: process.env, timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
  await pg.exec(stdout);
  socket = new PGLiteSocketServer({ db: pg, port: 0, host: '127.0.0.1', maxConnections: 1 });
  await socket.start();
  const port = socket.getServerConn().match(/(?:127\.0\.0\.1|localhost):(\d+)/)[1];
  process.env.DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?connection_limit=1&sslmode=disable`;
  db = (await import('../src/db.js')).default;
  await db.$connect();
  const { createAuthRouter } = await import('../src/routes/auth.js');
  const { installCsrf } = await import('../src/middleware/csrf.js');
  const app = express();
  app.use(express.json(), cookieParser());
  installCsrf(app);
  app.use('/api/auth', createAuthRouter({ sendOtpEmail: async (to, otp) => { deliveries.push({ to, otp }); return true; } }));
  app.use('/api/chat', (await import('../src/routes/chat.js')).default);
  app.use('/api/avatars', (await import('../src/routes/avatars.js')).default);
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  http = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => http.once('listening', resolve));
  base = `http://127.0.0.1:${http.address().port}`;
}, { timeout: 120000 });

after(async () => {
  if (http) { http.closeAllConnections(); await new Promise((resolve) => http.close(resolve)); }
  if (db) await db.$disconnect();
  if (socket) await socket.stop();
  if (pg) await pg.close();
}, { timeout: 20000 });

function browser() {
  const cookies = new Map();
  const cookieHeader = () => [...cookies].map(([key, value]) => `${key}=${value}`).join('; ');
  async function send(path, { method = 'GET', json, form, csrf = true, headers = {} } = {}) {
    if (csrf && method !== 'GET') headers = { 'x-csrf-token': (await send('/api/auth/csrf')).data.csrfToken, ...headers };
    const response = await fetch(base + path, {
      method,
      headers: { cookie: cookieHeader(), ...(json === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
      body: form ?? (json === undefined ? undefined : JSON.stringify(json)),
      signal: AbortSignal.timeout(20000),
    });
    for (const item of response.headers.getSetCookie()) {
      const first = item.split(';')[0]; const split = first.indexOf('=');
      if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(item)) cookies.delete(first.slice(0, split));
      else cookies.set(first.slice(0, split), first.slice(split + 1));
    }
    const type = response.headers.get('content-type') || '';
    const data = type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    return { status: response.status, headers: response.headers, data };
  }
  return { send };
}

async function signIn(role = 'STUDENT', name = 'Сурагч') {
  const user = await db.user.create({ data: { email: `${crypto.randomUUID()}@test.invalid`, name, role, isVerified: true, passwordHash: await bcrypt.hash(PASSWORD, 4) } });
  const b = browser();
  const login = await b.send('/api/auth/login', { method: 'POST', json: { email: user.email, password: PASSWORD } });
  assert.equal(login.status, 200, JSON.stringify(login.data));
  if (role === 'ADMIN') {
    const verify = await b.send('/api/auth/verify-admin-login', { method: 'POST', json: { email: user.email, otp: deliveries.at(-1).otp } });
    assert.equal(verify.status, 200, JSON.stringify(verify.data));
  }
  return { user, b };
}

const photoForm = async (buffer, type = 'image/jpeg') => {
  const form = new FormData();
  form.append('avatar', new Blob([buffer], { type }), 'avatar.jpg');
  return form;
};
const exifPhoto = () => sharp({ create: { width: 640, height: 480, channels: 3, background: { r: 30, g: 140, b: 200 } } })
  .withExif({ IFD0: { Model: 'SecretPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '47/1 55/1 0/1' } }).jpeg().toBuffer();

test('upload → served as cached WebP without EXIF → visible in chat', async () => {
  const { user, b } = await signIn();
  const noCsrf = await b.send('/api/avatars/me', { method: 'PUT', form: await photoForm(await exifPhoto()), csrf: false });
  assert.equal(noCsrf.status, 403);

  const upload = await b.send('/api/avatars/me', { method: 'PUT', form: await photoForm(await exifPhoto()) });
  assert.equal(upload.status, 200, JSON.stringify(upload.data));
  const version = Date.parse(upload.data.avatarAt);
  assert.ok(version > 0);

  const image = await b.send(`/api/avatars/${user.id}?v=${version}`);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/webp');
  assert.match(image.headers.get('cache-control'), /private.*immutable/);
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
  const meta = await sharp(image.data).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height, meta.exif], ['webp', 256, 256, undefined]);
  assert.ok(!image.data.includes(Buffer.from('SecretPhone')));

  // fetch() нь If-None-Match-тай хүсэлтэд Cache-Control: no-cache нэмдэг — browser-ийн revalidation-ийг дуурайна
  const cached = await b.send(`/api/avatars/${user.id}?v=${version}`, { headers: { 'if-none-match': image.headers.get('etag'), 'cache-control': 'max-age=0' } });
  assert.equal(cached.status, 304);

  const me = await b.send('/api/auth/me');
  assert.equal(Date.parse(me.data.user.avatarAt), version);
  const bootstrap = await b.send('/api/chat/bootstrap');
  assert.equal(bootstrap.status, 200);
  assert.equal(Date.parse(bootstrap.data.me.avatarAt), version);

  const removed = await b.send('/api/avatars/me', { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.equal((await b.send(`/api/avatars/${user.id}?v=${version}`)).status, 404);
  assert.equal((await b.send('/api/auth/me')).data.user.avatarAt, null);
});

test('rejects anonymous viewers, SVG, fake images and oversized files', async () => {
  const { user, b } = await signIn();
  assert.equal((await browser().send(`/api/avatars/${user.id}`)).status, 401);
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>');
  assert.equal((await b.send('/api/avatars/me', { method: 'PUT', form: await photoForm(svg, 'image/svg+xml') })).status, 400);
  assert.equal((await b.send('/api/avatars/me', { method: 'PUT', form: await photoForm(Buffer.from('GIF89a… not really'), 'image/jpeg') })).status, 400);
  assert.equal((await b.send('/api/avatars/me', { method: 'PUT', form: await photoForm(Buffer.alloc(2 * 1024 * 1024 + 10, 7)) })).status, 413);
  assert.equal((await db.user.findUnique({ where: { id: user.id } })).avatarAt, null);
});

test('report → admin removes and locks → student cannot re-upload until unlocked', async () => {
  const owner = await signIn('STUDENT', 'Зурагтай');
  const peer = await signIn('STUDENT', 'Мэдээлэгч');
  const admin = await signIn('ADMIN', 'Админ');
  assert.equal((await owner.b.send('/api/avatars/me', { method: 'PUT', form: await photoForm(await exifPhoto()) })).status, 200);

  assert.equal((await owner.b.send(`/api/avatars/${owner.user.id}/report`, { method: 'POST', json: { reason: 'өөрийгөө' } })).status, 400);
  const report = await peer.b.send(`/api/avatars/${owner.user.id}/report`, { method: 'POST', json: { reason: 'Зохисгүй зураг' } });
  assert.equal(report.status, 200, JSON.stringify(report.data));
  assert.equal((await peer.b.send('/api/avatars/reports')).status, 403);
  assert.equal((await peer.b.send(`/api/avatars/${owner.user.id}`, { method: 'DELETE', json: { lock: true } })).status, 403);

  const list = await admin.b.send('/api/avatars/reports');
  assert.equal(list.status, 200);
  const item = list.data.reports.find((entry) => entry.target.id === owner.user.id);
  assert.equal(item.reason, 'Зохисгүй зураг');
  assert.equal(item.reporter.id, peer.user.id);
  assert.ok(item.target.avatarAt);

  const removal = await admin.b.send(`/api/avatars/${owner.user.id}`, { method: 'DELETE', json: { lock: true } });
  assert.equal(removal.status, 200, JSON.stringify(removal.data));
  const state = await admin.b.send(`/api/avatars/${owner.user.id}/moderation`);
  assert.deepEqual([state.data.avatarAt, state.data.locked, state.data.reports], [null, true, 0]);
  assert.equal((await admin.b.send('/api/avatars/reports')).data.reports.some((entry) => entry.target.id === owner.user.id), false);

  const blocked = await owner.b.send('/api/avatars/me', { method: 'PUT', form: await photoForm(await exifPhoto()) });
  assert.equal(blocked.status, 403);
  assert.match(blocked.data.error, /хаасан/);

  assert.equal((await admin.b.send(`/api/avatars/${owner.user.id}/lock`, { method: 'PUT', json: { locked: false } })).status, 200);
  assert.equal((await owner.b.send('/api/avatars/me', { method: 'PUT', form: await photoForm(await exifPhoto()) })).status, 200);
});
