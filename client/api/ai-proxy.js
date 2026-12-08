// Vercel serverless function (iad1 — АНУ) — Render server-ийн Gemini хүсэлтийг дамжуулна.
// Шалтгаан: Render-ийн Сингапур бүсийн IP-ээс Gemini API "User location is not supported"
// гэж татгалздаг. Энэ функц АНУ-аас Google руу хандана.
//
// Хамгаалалт: зөвхөн AI_PROXY_SECRET-тэй (Render ↔ Vercel хуваалцсан нууц) хүсэлтийг
// хүлээн авна; зөвхөн generateContent, зөвхөн gemini-* model. Gemini түлхүүрийг Render
// өөрөө x-goog-api-key header-ээр дамжуулна — Vercel дээр хадгалагдахгүй.
import { timingSafeEqual } from 'node:crypto';

const MODEL = /^gemini-[a-z0-9.-]{1,60}$/;
const MAX_BODY = 300_000;

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

const fail = (res, status, message) => res.status(status).setHeader('Cache-Control', 'no-store').json({ error: { message } });

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'AI proxy: method not allowed');
  const secret = process.env.AI_PROXY_SECRET;
  if (!secret || secret.length < 24) return fail(res, 503, 'AI proxy: AI_PROXY_SECRET is not configured on Vercel');
  if (!safeEqual(req.headers['x-ai-proxy-secret'], secret)) return fail(res, 401, 'AI proxy: unauthorized (AI_PROXY_SECRET mismatch)');

  const key = req.headers['x-goog-api-key'];
  const { model, payload } = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) || {};
  if (!key || !MODEL.test(String(model || '')) || !payload || typeof payload !== 'object') return fail(res, 400, 'AI proxy: bad request');
  const body = JSON.stringify(payload);
  if (body.length > MAX_BODY) return fail(res, 413, 'AI proxy: payload too large');

  try {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': String(key) },
      body,
      signal: AbortSignal.timeout(55_000),
    });
    const text = await upstream.text();
    res.status(upstream.status).setHeader('Content-Type', 'application/json').setHeader('Cache-Control', 'no-store').send(text);
  } catch (error) {
    fail(res, 502, 'AI proxy: upstream ' + (error.name === 'TimeoutError' ? 'timeout' : 'error'));
  }
}
