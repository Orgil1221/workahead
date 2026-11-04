import { Router } from 'express';
import { z } from 'zod';
import prisma from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { sendPushToUsers } from '../services/push.js';
import { emitChat } from '../services/chatEvents.js';

const router = Router();
router.use(requireAuth);
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
const visibleTo = (user) => user.role === 'ADMIN' ? {} : { OR: [{ programId: null }, ...(user.programId ? [{ programId: user.programId }] : [])] };

// List — student: only global + own program; admin: all
router.get('/', async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: visibleTo(req.user),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
      include: {
        program: { select: { name: true } },
        createdBy: { select: { name: true } },
        reads: { where: { userId: req.user.id }, select: { readAt: true } },
      },
    });
    const items = notifications.map(({ reads, ...notification }) => ({ ...notification, isRead: reads.length > 0 }));
    res.json({ notifications: items, unreadCount: items.filter(item => !item.isRead).length });
  } catch (e) { next(e); }
});

// Acknowledge only the displayed list; never consume future arrivals.
router.post('/read', async (req, res, next) => {
  const parsed = z.object({ ids: z.array(z.string().min(1).max(100)).min(1).max(50) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Мэдэгдлийн жагсаалт буруу байна.' });
  try {
    const readIds = await prisma.$transaction(async (db) => {
      const visible = await db.notification.findMany({ where: { ...visibleTo(req.user), id: { in: parsed.data.ids } }, select: { id: true } });
      if (visible.length) await db.notificationRead.createMany({ data: visible.map(item => ({ userId: req.user.id, notificationId: item.id })), skipDuplicates: true });
      return visible.map(item => item.id);
    });
    emitChat({ type: 'notifications-read' }, [req.user.id]);
    res.json({ readIds });
  } catch (e) { next(e); }
});

// Admin: send notification to a program (or all)
router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { title, body, programId } = req.body;
    if (!title?.trim() || !body?.trim())
      return res.status(400).json({ error: 'Гарчиг болон агуулга шаардлагатай' });
    const notification = await prisma.notification.create({
      data: {
        title: title.trim(),
        body: body.trim(),
        programId: programId || null,
        createdById: req.user.id,
      },
    });
    emitChat({ type: 'notifications' });
    // Push fan-out — in-app мэдэгдэл + систем notification зэрэг очно.
    // Push алдаа нь мэдэгдэл үүсгэхэд нөлөөлөхгүй.
    let push = null;
    try {
      const users = await prisma.user.findMany({
        where: programId ? { programId } : {},
        select: { id: true },
      });
      push = await sendPushToUsers(users.map((u) => u.id), {
        title: notification.title,
        body: notification.body,
        url: '/student/notifications',
      });
    } catch (e) {
      console.warn('notification push fan-out failed:', e?.message || e);
    }
    res.status(201).json({ notification, push });
  } catch (e) { next(e); }
});

// Admin: delete sent notification
router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const exists = await prisma.notification.findUnique({ where: { id } });
    if (!exists) return res.status(404).json({ error: 'Мэдэгдэл олдсонгүй' });
    await prisma.notification.delete({ where: { id } });
    emitChat({ type: 'notifications' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
