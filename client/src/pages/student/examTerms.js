// Шалгалтын хичээлийн төрөл → UI нэр томьёо болон хариулт оруулах анхдагч горим.
// Exam.subject нь "math" | "other" | null. Хуучин (subject хоосон) шалгалтуудад
// гарчиг / хөтөлбөрийн нэр / AI тодорхойлолтоос таамаглана.

const MATH_HINT = /математ|тооцоол|алгебр|геометр|тригонометр|калькулус|дифференциал|интеграл|статистик|магадлал|эконометр|физик|math|calculus|algebra|geometry|statistic|physics|probabilit/i;

export function isMathExam(exam) {
  if (!exam) return false;
  const subject = String(exam.subject || '').trim().toLowerCase();
  if (subject === 'math') return true;
  if (subject) return false;
  return MATH_HINT.test([exam.title, exam.program?.name, exam.aiContext].filter(Boolean).join(' '));
}

const MATH_TERMS = {
  isMath: true,
  item: 'Бодлого',          // Бодлого 01
  itemLower: 'бодлого',
  itemGen: 'Бодлогын',      // Бодлогын алдаа
  itemDat: 'бодлогод',      // Хариулаагүй бодлогод
  itemRefl: 'Бодлогоо',     // Бодлогоо ажиллах
  items: 'бодлого',         // 12 бодлого
  answerLabel: 'Таны бодолт / хариулт',
};

const TEXT_TERMS = {
  isMath: false,
  item: 'Асуулт',
  itemLower: 'асуулт',
  itemGen: 'Асуултын',
  itemDat: 'асуултад',
  itemRefl: 'Асуултаа',
  items: 'асуулт',
  answerLabel: 'Таны хариулт',
};

export function examTerms(exam) {
  return isMathExam(exam) ? MATH_TERMS : TEXT_TERMS;
}
