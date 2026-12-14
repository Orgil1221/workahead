// Профайл зураг: оруулах / устгах / харуулах, мэдээлэх, админы зохицуулалт.
// Зураг зөвхөн нэвтэрсэн хэрэглэгчдэд харагдана (сурагчдын зураг нийтэд ил биш).
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import prisma from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { rateLimitFlexible } from '../middleware/rateLimitFlexible.js';
import { AVATAR_MAX_BYTES, AvatarError, processAvatar } from '../services/avatar.js';
import { chatPeople, publicPerson } from '../services/chatBadges.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: AVATAR_MAX_BYTES, files: 1, fields: 0, parts: 1, fieldNameSize: 50 },
});
const idSchema = z.string().min(1).max(100);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const run = (handler) => async (req, res, next) => {
  try { await handler(req, res); } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ error: 'Оруулсан мэдээллээ шалгана уу.' });
    if (error instanceof AvatarError || (error.status && error.status < 500)) return res.status(error.status).json({ error: error.message });
    next(error);
  }
};
const noStore = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };

function receiveFile(req, res, next) {
  upload.single('avatar')(req, res, (error) => {
    if (!error) return next();
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'Зураг 2MB-аас бага байх ёстой.' : 'Зургийн файлыг хүлээж авч чадсангүй.' });
  });
}

async function removeAvatar(database, userId) {
  await database.userAvatar.deleteMany({ where: { userId } });
  await database.user.update({ where: { id: userId }, data: { avatarAt: null } });
}

router.use(requireAuth);

// ── Өөрийн зураг ──
router.put('/me', noStore, rateLimitFlexible('avatarUpload'), receiveFile, run(async (req, res) => {
  if (!req.file) fail(400, 'Зураг сонгоно уу.');
  const profile = await prisma.chatProfile.findUnique({ where: { userId: req.user.id }, select: { avatarLocked: true } });
  if (profile?.avatarLocked && req.user.role !== 'ADMIN') fail(403, 'Админ таны профайл зураг оруулах эрхийг түр хаасан байна.');
  const data = await processAvatar(req.file.buffer);
  const avatarAt = new Date();
  await prisma.$transaction([
    prisma.userAvatar.upsert({ where: { userId: req.user.id }, create: { userId: req.user.id, data }, update: { data } }),
    prisma.user.update({ where: { id: req.user.id }, data: { avatarAt } }),
  ]);
  res.json({ avatarAt });
}));

router.delete('/me', noStore, run(async (req, res) => {
  await prisma.$transaction((database) => removeAvatar(database, req.user.id));
  res.json({ avatarAt: null });
}));

// ── Админ: мэдээлэл, устгах, хаах ── (/:userId-ээс өмнө байх ёстой)
router.get('/reports', noStore, requireAdmin, run(async (_req, res) => {
  const reports = await prisma.avatarReport.findMany({ where: { resolved: false }, orderBy: { createdAt: 'desc' }, take: 50 });
  const people = await chatPeople(reports.flatMap((report) => [report.reporterId, report.targetId]));
  res.json({ reports: reports.map((report) => ({ id: report.id, reason: report.reason, createdAt: report.createdAt,
    reporter: publicPerson(people.get(report.reporterId)), target: publicPerson(people.get(report.targetId)) })) });
}));

router.put('/reports/:id', noStore, requireAdmin, run(async (req, res) => {
  await prisma.avatarReport.updateMany({ where: { id: idSchema.parse(req.params.id) }, data: { resolved: true } });
  res.json({ ok: true });
}));

router.get('/:userId/moderation', noStore, requireAdmin, run(async (req, res) => {
  const userId = idSchema.parse(req.params.userId);
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { avatarAt: true, chatProfile: { select: { avatarLocked: true } } } });
  if (!user) fail(404, 'Хэрэглэгч олдсонгүй.');
  const reports = await prisma.avatarReport.count({ where: { targetId: userId, resolved: false } });
  res.json({ avatarAt: user.avatarAt, locked: Boolean(user.chatProfile?.avatarLocked), reports });
}));

// Зургийг устгах (lock=true бол дахин оруулахыг хаана). Холбогдох мэдээллүүд шийдвэрлэгдэнэ.
router.delete('/:userId', noStore, requireAdmin, run(async (req, res) => {
  const userId = idSchema.parse(req.params.userId);
  const { lock } = z.object({ lock: z.boolean().default(false) }).parse(req.body || {});
  if (!(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))) fail(404, 'Хэрэглэгч олдсонгүй.');
  await prisma.$transaction(async (database) => {
    await removeAvatar(database, userId);
    await database.avatarReport.updateMany({ where: { targetId: userId, resolved: false }, data: { resolved: true } });
    if (lock) await database.chatProfile.upsert({ where: { userId }, create: { userId, avatarLocked: true }, update: { avatarLocked: true } });
  });
  res.json({ avatarAt: null, locked: lock || undefined });
}));

router.put('/:userId/lock', noStore, requireAdmin, run(async (req, res) => {
  const userId = idSchema.parse(req.params.userId);
  const { locked } = z.object({ locked: z.boolean() }).parse(req.body);
  if (!(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))) fail(404, 'Хэрэглэгч олдсонгүй.');
  await prisma.chatProfile.upsert({ where: { userId }, create: { userId, avatarLocked: locked }, update: { avatarLocked: locked } });
  res.json({ locked });
}));

// ── Зураг мэдээлэх ──
router.post('/:userId/report', noStore, rateLimitFlexible('chatReport'), run(async (req, res) => {
  const targetId = idSchema.parse(req.params.userId);
  const { reason } = z.object({ reason: z.string().trim().min(3).max(300) }).parse(req.body);
  if (targetId === req.user.id) fail(400, 'Өөрийн зургийг мэдээлэх боломжгүй.');
  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { avatarAt: true } });
  if (!target?.avatarAt) fail(404, 'Профайл зураг олдсонгүй.');
  await prisma.avatarReport.upsert({
    where: { reporterId_targetId: { reporterId: req.user.id, targetId } },
    create: { reporterId: req.user.id, targetId, reason },
    update: { reason, resolved: false, createdAt: new Date() },
  });
  res.json({ ok: true });
}));

// ── Зураг харуулах ── ?v=<avatarAt> хувилбартай URL тул browser удаан cache-лэнэ
router.get('/:userId', run(async (req, res) => {
  const userId = idSchema.parse(req.params.userId);
  const avatar = await prisma.userAvatar.findUnique({ where: { userId }, select: { data: true, updatedAt: true } });
  if (!avatar) {
    res.set('Cache-Control', 'no-store');
    return res.status(404).json({ error: 'Профайл зураг алга.' });
  }
  res.set({
    'Content-Type': 'image/webp',
    'Cache-Control': req.query.v ? 'private, max-age=31536000, immutable' : 'private, no-cache',
    ETag: `"av-${avatar.updatedAt.getTime()}"`,
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(Buffer.from(avatar.data));
}));

export default router;
