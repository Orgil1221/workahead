import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { connectChat } from './chatStream.js';

export default function useChatUnread(userId) {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    let pending = false;
    let queued = false;
    let timer;
    const refresh = async () => {
      if (!active || document.visibilityState !== 'visible') return;
      if (pending) { queued = true; return; }
      pending = true;
      try {
        const result = await api('/chat/unread');
        if (active) setState({ userId, count: result.count, hasVisited: result.hasVisited });
      } catch {} finally {
        pending = false;
        if (active && queued) { queued = false; schedule(); }
      }
    };
    const schedule = () => { clearTimeout(timer); timer = setTimeout(refresh, 250); };
    const stop = connectChat((event) => {
      if (['connected', 'refresh', 'deleted', 'read'].includes(event.type)) schedule();
    });
    refresh();
    const poll = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false; stop(); clearTimeout(timer); clearInterval(poll);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [userId]);
  return state?.userId === userId ? state : { count: 0, hasVisited: null };
}
