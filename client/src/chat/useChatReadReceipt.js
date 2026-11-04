import { useEffect } from 'react';
import { api } from '../api/client.js';

export default function useChatReadReceipt({ roomId, message, enabled, scrollRef }) {
  const messageId = message?.roomId === roomId ? message.id : null;
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!enabled || !messageId || !scroll) return;
    let active = true;
    let sent = false;
    let pending = false;
    let timer;
    const read = async () => {
      // Opening a background tab or browsing older messages is not a read.
      if (!active || sent || pending || document.visibilityState !== 'visible' || !document.hasFocus()) return;
      if (scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 12) return;
      pending = true;
      try {
        await api(`/chat/rooms/${encodeURIComponent(roomId)}/read`, { method: 'POST', body: { throughMessageId: messageId } });
        sent = true;
      } catch {} finally { pending = false; }
    };
    const schedule = () => { clearTimeout(timer); timer = setTimeout(read, 300); };
    schedule();
    const retry = setInterval(read, 20000);
    scroll.addEventListener('scroll', schedule, { passive: true });
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('focus', schedule);
    return () => {
      active = false; clearTimeout(timer); clearInterval(retry);
      scroll.removeEventListener('scroll', schedule);
      document.removeEventListener('visibilitychange', schedule);
      window.removeEventListener('focus', schedule);
    };
  }, [enabled, messageId, roomId, scrollRef]);
}
