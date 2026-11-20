// OTP email diagnostics — checks each configured provider's key validity and
// sender/domain verification state, then optionally sends one real test email
// through the production chain (Resend → Brevo → SMTP → console).
//
// Usage (from server/):
//   1. Create server/.env with RESEND_API_KEY / BREVO_API_KEY / EMAIL_FROM (same as Render)
//   2. node scripts/email-check.mjs [test@address.mn]
import 'dotenv/config';
import { sendOtpEmail, isEmailConfigured } from '../src/services/email.js';

const to = process.argv[2];
const from = process.env.EMAIL_FROM || process.env.BUSINESS_MAIL || 'noreply@workahead.me';

const mask = (v) => (v ? `${v.slice(0, 10)}…(${v.length} chars)` : '(not set)');

async function get(url, headers) {
  try {
    const res = await fetch(url, { headers });
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch { body = text.slice(0, 300); }
    return { status: res.status, ok: res.ok, body };
  } catch (e) {
    return { status: 0, ok: false, body: e.message };
  }
}

const bad = (msg) => console.log(`  ✗ ${msg}`);
const good = (msg) => console.log(`  ✓ ${msg}`);

console.log(`EMAIL_FROM:    ${from}`);
console.log(`RESEND_API_KEY: ${mask(process.env.RESEND_API_KEY)}`);
console.log(`BREVO_API_KEY:  ${mask(process.env.BREVO_API_KEY)}`);
console.log(`SMTP_HOST:      ${process.env.SMTP_HOST || '(not set)'}`);
console.log(`isEmailConfigured(): ${isEmailConfigured()}`);

for (const [name, key] of [['RESEND_API_KEY', process.env.RESEND_API_KEY], ['BREVO_API_KEY', process.env.BREVO_API_KEY]]) {
  if (key && (key.startsWith('"') || key.startsWith("'") || key !== key.trim())) {
    bad(`${name} has quotes or whitespace — remove them in Render (.env must be KEY=value without quotes)`);
  }
}

if (process.env.RESEND_API_KEY) {
  console.log('\nResend (GET /domains):');
  const r = await get('https://api.resend.com/domains', { Authorization: `Bearer ${process.env.RESEND_API_KEY}` });
  if (!r.ok) bad(`HTTP ${r.status}: ${JSON.stringify(r.body).slice(0, 300)} — key invalid/restricted, or quota/account issue`);
  else {
    const domains = Array.isArray(r.body?.data) ? r.body.data : [];
    if (!domains.length) bad('no domains in this Resend account — sender domain must be added & verified');
    for (const d of domains) console.log(`  domain ${d.name}: status=${d.status}`);
  }

  console.log('Resend (GET /usage):');
  const u = await get('https://api.resend.com/usage', { Authorization: `Bearer ${process.env.RESEND_API_KEY}` });
  if (!u.ok) console.log(`  (usage endpoint HTTP ${u.status}: ${JSON.stringify(u.body).slice(0, 200)})`);
  else {
    const d = u.body?.emails?.daily, m = u.body?.emails?.monthly;
    if (d) console.log(`  daily:   ${d.used}/${d.limit ?? '∞'} used — resets at ${d.resets_at} (UTC) = ${d.resets_at ? new Date(d.resets_at).toLocaleString('en-GB', { timeZone: 'Asia/Ulaanbaatar' }) + ' UB' : ''}`);
    if (m) console.log(`  monthly: ${m.used}/${m.limit ?? '∞'} used — resets at ${m.resets_at}`);
  }
}

if (process.env.BREVO_API_KEY) {
  console.log('\nBrevo (GET /account):');
  const acc = await get('https://api.brevo.com/v3/account', { 'api-key': process.env.BREVO_API_KEY, Accept: 'application/json' });
  if (!acc.ok) bad(`HTTP ${acc.status}: ${JSON.stringify(acc.body).slice(0, 300)} — key invalid, IP-restricted, or account not activated`);
  else good(`account ${acc.body.email} (plan: ${acc.body.plan?.[0]?.type || 'n/a'}) — key works`);

  console.log('Brevo (GET /senders):');
  const senders = await get('https://api.brevo.com/v3/senders', { 'api-key': process.env.BREVO_API_KEY, Accept: 'application/json' });
  if (!senders.ok) bad(`HTTP ${senders.status}: ${JSON.stringify(senders.body).slice(0, 300)}`);
  else {
    const list = Array.isArray(senders.body?.senders) ? senders.body.senders : [];
    if (!list.length) bad('no senders — add a sender email in Brevo first');
    for (const s of list) console.log(`  sender ${s.email}: active=${s.active}`);
  }

  console.log('Brevo (GET /senders/domains):');
  const domains = await get('https://api.brevo.com/v3/senders/domains', { 'api-key': process.env.BREVO_API_KEY, Accept: 'application/json' });
  if (!domains.ok) bad(`HTTP ${domains.status}: ${JSON.stringify(domains.body).slice(0, 300)}`);
  else {
    const list = Array.isArray(domains.body?.domains) ? domains.body.domains : [];
    if (!list.length) bad('no authenticated domains — DNS (DKIM/SPF) not set up; only verified single senders will work');
    for (const d of list) console.log(`  domain ${d.domain_name}: verified=${d.verified} authenticated=${d.authenticated}`);
  }
}

if (to) {
  console.log(`\nSending real test OTP to ${to} through the production chain…`);
  const ok = await sendOtpEmail(to, '998877', 'verify');
  console.log(ok ? 'Chain finished (check provider log line above).' : 'Chain failed.');
} else {
  console.log('\n(Add a test address to also send a real OTP: node scripts/email-check.mjs you@example.mn)');
}
