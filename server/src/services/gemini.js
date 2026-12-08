const KEY = process.env.GEMINI_API_KEY;
// Эхнийх нь env-ээс; ажиллахгүй (404/хуучирсан) бол дараагийн model руу автоматаар шилжинэ.
// 2.5/2.0 flash хуучирсан (Google: "no longer available") — Google-ийн санал болгосон шинэ model-ууд.
const MODELS = [...new Set([process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'].filter(Boolean))];
const endpoint = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
// Render (Сингапур)-ийн IP-ээс Gemini "User location is not supported" гэдэг тул Vercel (АНУ)
// дээрх client/api/ai-proxy.js-ээр дамжуулна. Хоёулаа тохируулсан үед л proxy ашиглана.
// Dashboard-д хуулахад орсон хоосон зай / хашилтыг хасна
const cleanEnv = (value) => String(value || '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
const PROXY_URL = cleanEnv(process.env.AI_PROXY_URL);
const PROXY_SECRET = cleanEnv(process.env.AI_PROXY_SECRET);
const viaProxy = () => Boolean(PROXY_URL && PROXY_SECRET);

function postGenerate(model, payload, timeoutMs) {
  if (viaProxy()) {
    return fetch(PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY, 'x-ai-proxy-secret': PROXY_SECRET },
      body: JSON.stringify({ model, payload }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  }
  return fetch(endpoint(model), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });
}
const CALL_TIMEOUT_MS = 30000;
let workingModel = null; // анх амжилттай ажилласан model-ийг санана

export function aiConfigured() {
  return Boolean(KEY);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function logFailure(model, status, body) {
  // Түлхүүрийг хэзээ ч log-д бичихгүй — зөвхөн model, статус, Google-ийн алдааны мессеж
  let message = '';
  try { message = JSON.parse(body)?.error?.message || ''; } catch { message = String(body || ''); }
  console.error(`[ai-grade] Gemini ${model} failed: ${status} ${message.slice(0, 200)}`);
}

// Нэг model-оор дуудаж, текст хариуг буцаана. { text } | { retryNextModel } | { retry } | null
async function callModel(model, payload) {
  let res;
  try {
    res = await postGenerate(model, payload, CALL_TIMEOUT_MS);
  } catch (error) {
    console.error(`[ai-grade] Gemini ${model} request error: ${error.name === 'TimeoutError' ? 'timeout' : error.message}`);
    return { retry: true };
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    logFailure(model, res.status, body);
    if (/AI proxy:/.test(body) && res.status !== 502) return null; // proxy-ийн тохиргооны алдаа — бусад model ч адил унана
    if (/location is not supported/i.test(body)) return null; // бүх model адил — AI_PROXY_URL тохируулах хэрэгтэй
    if (res.status === 404 || (res.status === 400 && /model|not found|not supported/i.test(body))) return { retryNextModel: true };
    if (res.status === 429 || res.status >= 500) {
      // Google RetryInfo: "retryDelay": "23s" — богино бол хүлээгээд дахин, урт бол дараагийн model
      const delay = Number((body.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/) || [])[1] || 0);
      if (res.status === 429 && delay > 12) return { retryNextModel: true };
      return { retry: true, delayMs: delay ? delay * 1000 : 0 };
    }
    return null;
  }
  const data = await res.json();
  // "thinking" model-ууд бодлын хэсгийг тусад нь (thought: true) буцаадаг — алгасна
  const text = (data?.candidates?.[0]?.content?.parts || []).filter((part) => !part.thought).map((part) => part.text || '').join('');
  if (!text) { console.error(`[ai-grade] Gemini ${model} empty response (${data?.candidates?.[0]?.finishReason || 'no candidates'})`); return { retry: true }; }
  return { text };
}

function parseJson(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(cleaned); } catch {}
  const match = cleaned.match(/\{[\s\S]*\}/);
  return match ? JSON.parse(match[0]) : null;
}

// Grade one open-ended answer against the model solution via Gemini.
// Returns { pointsEarned, isCorrect, feedback } or null if not configured / failed.
// subjectContext: хичээлийн тодорхойлолт (сэдэв, салбар, үнэлгээний rubric).
// choices/correctChoice/explanation: тест горимд хэрэглэгчийн сонголтыг тайлбарлах.
export async function gradeAnswer({ prompt, modelSolution, answer, points, givenAnswer, subjectContext, choices, correctChoice, explanation }) {
  if (!KEY || !givenAnswer?.trim()) return null;

  const isTestMode = Array.isArray(choices) && choices.length >= 2 && correctChoice;
  const system = [
    'Чи бол Монголын их сургуулийн шалгалтыг үнэлэгч профессор.',
    subjectContext ? `Хичээлийн тодорхойлолт: ${subjectContext}` : '',
    'Оюутны хариултыг зөв хариулт болон иж бүрэн шийдэлтэй утгаар нь харьцуулж дүгнэ.',
    'Үсэг, тэмдэгт яг таарах албагүй: ижил утгатай, эквивалент илэрхийлэл (жишээ нь 0.5 = 1/2 = \\frac{1}{2}, x=2 ба 2), өөр үгээр бичсэн ч агуулга нь зөв тайлбар бол зөвд тооц.',
    'Хариулт LaTeX эсвэл ascii хэлбэрээр (\\frac{a}{b}, sqrt(x), x^2) бичигдсэн байж болно — утгыг нь уншиж үнэл.',
    'Дүнг оюутны ахисан алхмуудыг нь харгалзан шүү — зөвхөн эцсийн хариулт биш.',
    'Арга зүй зөв, зөвхөн тооцооллын жижиг алдаатай бол хэсэгчилсэн оноо өг. Онолын асуултад гол санаануудын хэдийг нь зөв дурдсанаар хэсэгчилсэн оноо өг.',
    'Хариулт асуулттай огт хамааралгүй эсвэл хоосон утгагүй бол 0 оноо.',
    isTestMode
      ? 'Энэ бол тест (сонголттой) асуулт. Хэрэглэгчийн сонгосон сонголт зөв эсэхийг шалгаад, буруу бол яагаад зөв сонголт зөв болохыг, буруу сонголт яагаад буруу болохыг тайлбарла.'
      : 'Томьёо, математик илэрхийллээ ЗААВАЛ KaTeX синтаксээр бич: inline бол $...$ хооронд.',
    'Emoji, смайлик хориглосон — цэвэр, албан ёсны академик хэлээр бич.',
    `Хариултаа ЗӨВХӨН JSON хэлбэрээр буцаа: {"pointsEarned": <0-${points} хүртэлх тоо>, "isCorrect": <boolean>, "feedback": "<2-4 өгүүлбэр монгол хэлээр: юу зөв байсан, юу буруу, ямар томьёо/арга/ойлголт ашиглах ёстой байсан тухай>"}`,
  ].filter(Boolean).join('\n');

  const user = [
    `Асуулт (${points} оноо):\n${prompt}`,
    modelSolution ? `\nИж бүрэн шийдэл:\n${modelSolution}` : '',
    answer ? `\nЗөв хариулт:\n${answer}` : '',
    isTestMode && choices ? `\nСонголтууд:\n${choices.map((c) => `${c.key}. ${c.text}`).join('\n')}` : '',
    isTestMode && correctChoice ? `\nЗөв сонголт: ${correctChoice}` : '',
    explanation && explanation !== modelSolution ? `\nТайлбар: ${explanation}` : '',
    `\n\nОюутны хариулт:\n${givenAnswer}`,
  ].filter(Boolean).join('\n');

  const payload = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
  };

  const order = workingModel ? [workingModel, ...MODELS.filter((m) => m !== workingModel)] : MODELS;
  for (const model of order) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await callModel(model, payload);
      if (!result) return null;
      if (result.retryNextModel) break;
      if (result.retry) { await sleep(result.delayMs || 1200 * (attempt + 1)); continue; }
      try {
        const parsed = parseJson(result.text);
        if (!parsed) throw new Error('no json');
        workingModel = model;
        const earned = Math.max(0, Math.min(Number(parsed.pointsEarned ?? 0) || 0, points));
        return {
          pointsEarned: Math.round(earned * 100) / 100,
          isCorrect: earned >= points || (Boolean(parsed.isCorrect) && earned >= points * 0.999),
          feedback: String(parsed.feedback || '')
            .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{2B00}-\u{2BFF}]/gu, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 700),
        };
      } catch {
        console.error(`[ai-grade] Gemini ${model} returned unparseable JSON`);
      }
    }
  }
  return null;
}

// Админ оношилгоо: model бүрт жижиг тест хүсэлт илгээж, үр дүнг ангилна. Түлхүүрийг буцаахгүй.
function classify(status, message) {
  if (status === 0) return 'Сүлжээний алдаа эсвэл timeout';
  if (/AI proxy:/.test(message)) return 'Vercel AI proxy-ийн тохиргооны алдаа';
  if (/location is not supported/i.test(message)) return 'Server-ийн байршлаас Gemini хандах боломжгүй (AI proxy тохируулна уу)';
  if (status === 400 && /api key/i.test(message)) return 'API түлхүүр буруу байна';
  if (status === 401 || status === 403) return 'Түлхүүрт эрх алга (API идэвхгүй эсвэл билинг шаардлагатай)';
  if (status === 404 || /not found|not supported/i.test(message)) return 'Энэ model олдсонгүй';
  if (status === 429) return 'Квот дууссан / хэт олон хүсэлт';
  if (status >= 500) return 'Google талын түр алдаа';
  return 'Тодорхойгүй алдаа';
}
export async function diagnoseGemini() {
  if (!KEY) return { configured: false, models: [] };
  // Бүх model-ийг зэрэг шалгана — нийт хугацаа ~15с-ээс хэтрэхгүй (client timeout-д багтана)
  const models = await Promise.all(MODELS.map(async (model) => {
    const started = Date.now();
    try {
      const res = await postGenerate(model, { contents: [{ role: 'user', parts: [{ text: 'Reply with exactly this JSON: {"ok":true}' }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }, 15000);
      const body = await res.text();
      let message = '';
      try { message = JSON.parse(body)?.error?.message || ''; } catch {}
      return res.ok
        ? { model, ok: true, status: res.status, ms: Date.now() - started }
        : { model, ok: false, status: res.status, reason: classify(res.status, message), message: message.slice(0, 240), ms: Date.now() - started };
    } catch (error) {
      return { model, ok: false, status: 0, reason: classify(0, ''), message: error.name === 'TimeoutError' ? 'timeout (15с)' : String(error.message).slice(0, 160), ms: Date.now() - started };
    }
  }));
  return { configured: true, via: viaProxy() ? 'proxy' : 'direct', configuredModel: process.env.GEMINI_MODEL || null, working: models.find((m) => m.ok)?.model || null, models };
}
