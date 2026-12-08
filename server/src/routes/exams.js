import { Router } from 'express';
import prisma from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { userHasExamAccess, paymentRequired } from '../services/access.js';
import { shuffleChoicesForAttempt } from '../services/shuffle.js';

const router = Router();
const hasChoiceSet = (choices) => Array.isArray(choices) && choices.length >= 2 && choices.length <= 4;

// Exam detail — questions without solutions (answers revealed only after attempt finishes)
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const exam = await prisma.exam.findUnique({
      where: { id: req.params.id },
      include: {
        program: { select: { id: true, name: true, university: { select: { name: true } } } },
        questions: {
          orderBy: { order: 'asc' },
          include: {
            _count: { select: { flags: true } },
          },
        },
      },
    });
    if (!exam) return res.status(404).json({ error: 'Шалгалт олдсонгүй' });

    const hasAccess = await userHasExamAccess(req.user.id, exam.id);
    if (!hasAccess) {
      const planExam = await prisma.planExam.findFirst({
        where: { examId: exam.id },
        include: { plan: { select: { title: true } } },
      });
      return next(paymentRequired(planExam?.plan?.title));
    }

    const bookmarks = await prisma.bookmark.findMany({
      where: { userId: req.user.id, questionId: { in: exam.questions.map((q) => q.id) } },
      select: { questionId: true },
    });
    const bookmarked = new Set(bookmarks.map((b) => b.questionId));

    // Shuffle per-attempt if attemptId provided — each student gets random order, each attempt different
    const attemptId = req.query.attemptId || req.query.attempt_id;
    let attemptForShuffle = null;
    if (attemptId) {
      attemptForShuffle = await prisma.testAttempt.findFirst({ where: { id: String(attemptId), userId: req.user.id } });
    }

    res.json({
      exam: {
        ...exam,
        questions: exam.questions.map((q) => {
          let choices = hasChoiceSet(q.choices) ? q.choices : undefined;
          // Per-attempt random: shuffle choices deterministically so each attempt has different positions
          if (choices && attemptForShuffle) {
            const shuffled = shuffleChoicesForAttempt(choices, q.correctChoice, attemptForShuffle.id, q.id);
            choices = shuffled.choices;
          }
          return {
            id: q.id,
            order: q.order,
            type: q.type,
            topic: q.topic,
            level: q.level,
            year: q.year,
            points: q.points,
            prompt: q.prompt,
            tags: q.tags,
            flagCount: q._count.flags,
            bookmarked: bookmarked.has(q.id),
            choices,
          };
        }),
      },
    });
  } catch (e) { next(e); }
});

// Solution lookup for bookmarked / review questions (student-facing).
// Зөвхөн тухайн шалгалтад эрхтэй БӨГӨӨД уг шалгалтыг дор хаяж нэг удаа дуусгасан
// хэрэглэгчид бодолтыг өгнө — шалгалт өгч байх үед эсвэл эрх дууссаны дараа
// асуултын ID-гаар хариу авах боломжийг хаана.
router.get('/solution/:questionId', requireAuth, async (req, res, next) => {
  try {
    const question = await prisma.question.findUnique({
      where: { id: String(req.params.questionId) },
      select: { examId: true, modelSolution: true, answer: true },
    });
    if (!question) return res.status(404).json({ error: 'Асуулт олдсонгүй' });
    if (req.user.role !== 'ADMIN') {
      if (!(await userHasExamAccess(req.user.id, question.examId))) return next(paymentRequired());
      const finished = await prisma.testAttempt.findFirst({
        where: { userId: req.user.id, examId: question.examId, finishedAt: { not: null } },
        select: { id: true },
      });
      if (!finished) return res.status(403).json({ error: 'Шалгалтаа дуусгасны дараа бодолт харагдана', code: 'ATTEMPT_NOT_FINISHED' });
    }
    res.json({ modelSolution: question.modelSolution, answer: question.answer });
  } catch (e) { next(e); }
});

export default router;
