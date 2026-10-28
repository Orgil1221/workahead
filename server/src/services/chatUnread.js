// The badge shows exact counts through 99 and +99 at 100+, so cap the query.
export const UNREAD_LIMIT = 100;

export function afterRead(cursor) {
  return { OR: [
    { createdAt: { gt: cursor.readAt } },
    ...(cursor.readMessageId ? [{ createdAt: cursor.readAt, id: { gt: cursor.readMessageId } }] : []),
  ] };
}

export async function unreadCount(db, user) {
  const blocks = await db.chatBlock.findMany({
    where: { OR: [{ userId: user.id }, { blockedId: user.id }] },
    select: { userId: true, blockedId: true },
  });
  const hidden = blocks.map(b => b.userId === user.id ? b.blockedId : b.userId);
  const [general, memberships] = await Promise.all([
    db.chatMember.findUnique({ where: { roomId_userId: { roomId: 'all', userId: user.id } } }),
    db.chatMember.findMany({ where: {
      userId: user.id,
      room: { kind: 'DIRECT', members: { none: { userId: { in: hidden } } } },
    }, select: { roomId: true, readAt: true, readMessageId: true } }),
  ]);
  const cursors = [{ roomId: 'all', readAt: general?.readAt || user.createdAt, readMessageId: general?.readMessageId }, ...memberships];
  const messages = await db.chatMessage.findMany({ where: {
    deletedAt: null, userId: { not: user.id, notIn: hidden },
    OR: cursors.map(cursor => ({ roomId: cursor.roomId, ...afterRead(cursor) })),
  }, select: { id: true }, take: UNREAD_LIMIT });
  return messages.length;
}

export async function advanceRead(db, user, message) {
  if (message.roomId === 'all') {
    await db.chatMember.upsert({
      where: { roomId_userId: { roomId: 'all', userId: user.id } },
      create: { roomId: 'all', userId: user.id, readAt: user.createdAt }, update: {},
    });
  }
  // A delayed request from another tab/device must never move the cursor backward.
  const result = await db.chatMember.updateMany({ where: {
    roomId: message.roomId, userId: user.id,
    OR: [
      { readAt: { lt: message.createdAt } },
      { readAt: message.createdAt, readMessageId: { lt: message.id } },
    ],
  }, data: { readAt: message.createdAt, readMessageId: message.id } });
  return result.count > 0;
}
