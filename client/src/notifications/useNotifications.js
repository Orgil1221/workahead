import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { connectChat } from '../chat/chatStream.js';

export default function useNotifications(userId) {
  const [state, setState] = useState(null);
  const refreshRef = useRef(() => {});
  const readVersion = useRef(0);
  const refresh = useCallback(() => refreshRef.current(), []);

  useEffect(() => {
    if (!userId) return;
    let active = true, pending = false, queued = false, timer;
    const fetchNotifications = async () => {
      if (!active || document.visibilityState !== 'visible') return;
      if (pending) { queued = true; return; }
      pending = true;
      const version = readVersion.current;
      try {
        const result = await api('/notifications');
        if (active && version === readVersion.current) setState({ userId, ...result, error: '' });
        else queued = true;
      } catch (error) {
        if (active) setState(current => ({ ...(current?.userId === userId ? current : { userId, notifications: null, unreadCount: 0 }), error: error.message }));
      } finally {
        pending = false;
        if (active && queued) { queued = false; schedule(); }
      }
    };
    const schedule = () => { clearTimeout(timer); timer = setTimeout(fetchNotifications, 200); };
    refreshRef.current = fetchNotifications;
    const stop = connectChat(event => {
      if (['connected', 'notifications', 'notifications-read'].includes(event.type)) schedule();
    });
    fetchNotifications();
    const poll = setInterval(fetchNotifications, 30000);
    document.addEventListener('visibilitychange', fetchNotifications);
    window.addEventListener('focus', fetchNotifications);
    return () => {
      active = false; refreshRef.current = () => {}; stop(); clearInterval(poll); clearTimeout(timer);
      document.removeEventListener('visibilitychange', fetchNotifications);
      window.removeEventListener('focus', fetchNotifications);
    };
  }, [userId]);

  const markRead = useCallback(async (ids) => {
    if (!userId || !ids.length) return;
    const result = await api('/notifications/read', { method: 'POST', body: { ids } });
    readVersion.current += 1;
    const readIds = new Set(result.readIds);
    setState(current => {
      if (current?.userId !== userId || !current.notifications) return current;
      const notifications = current.notifications.map(item => readIds.has(item.id) ? { ...item, isRead: true } : item);
      return { ...current, notifications, unreadCount: notifications.filter(item => !item.isRead).length };
    });
    refresh();
  }, [userId, refresh]);

  return { ...(state?.userId === userId ? state : { notifications: null, unreadCount: 0, error: '' }), refresh, markRead };
}
