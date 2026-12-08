const KEY = process.env.GEMINI_API_KEY;
// Эхнийх нь env-ээс; ажиллахгүй (404/хуучирсан) бол дараагийн model руу автоматаар шилжинэ.
const MODELS = [...new Set([process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'].filter(Boolean))];
const endpoint = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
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
    res = await fetch(endpoint(model), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
  } catch (error) {
    console.error(`[ai-grade] Gemini ${model} request error: ${error.name === 'TimeoutError' ? 'timeout' : error.message}`);
    return { retry: true };
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    logFailure(model, res.status, body);
    if (res.status === 404 || (res.status === 400 && /model|not found|not supported/i.test(body))) return { retryNextModel: true };
    if (res.status === 429 || res.status >= 500) return { retry: true };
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
      if (result.retry) { await sleep(1200 * (attempt + 1)); continue; }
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
