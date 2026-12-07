import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import FestiveSnow from './FestiveSnow.jsx';
import { festiveActive, setFestiveMode } from '../festive.js';

const LIGHT_COUNT = 36;

// Дэлгэцийн дээд талд унжсан гэрлэн гирлянд (зөвхөн чимэглэл, дарахад саад болохгүй).
function FestiveLights() {
  return (
    <div className="fl" aria-hidden="true">
      {Array.from({ length: LIGHT_COUNT }, (_, index) => (
        <span key={index} className="fl-seg">
          <span className="fl-bulb" style={{ '--d': `${-((index * 0.73) % 2.6).toFixed(2)}s`, '--t': `${(2 + (index % 5) * 0.35).toFixed(2)}s` }} />
        </span>
      ))}
    </div>
  );
}

// Апп даяарх баярын давхарга: <html data-festive="on"> (палитр) + data-festive-decor="on" (цас, гэрэл).
// /student, /admin болон DEV /preview/* дээр идэвхжинэ — landing өөрийн системтэй.
export default function FestiveLayer() {
  const { pathname } = useLocation();
  const inApp = pathname.startsWith('/student')
    || pathname.startsWith('/admin')
    || (pathname.startsWith('/preview') && pathname !== '/preview/landing');
  const chatScreen = pathname === '/student/chat';              // Chat өөрийн бүрэн дэлгэцийн загвартай
  const examInProgress = pathname.startsWith('/student/attempt/'); // Шалгалтын үеэр анхаарал сарниулахгүй
  const [active, setActive] = useState(() => festiveActive());
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    // ?festive=on|off|auto — огноо хамаарахгүйгээр хүчээр үзэх (жилийн турш ашиглаж болно)
    const requested = new URLSearchParams(window.location.search).get('festive');
    if (requested === 'on' || requested === 'off' || requested === 'auto') setFestiveMode(requested);

    const update = () => setActive(festiveActive());
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = (event) => setReduced(event.matches);
    window.addEventListener('wa-festive-change', update);
    window.addEventListener('focus', update); // өдөр солигдоход авто горимыг дахин шалгах
    mq.addEventListener('change', onMotion);
    update(); // ?festive= параметрээр өөрчлөгдсөн байж болох тул listener бүртгэсний дараа дахин уншина
    return () => {
      window.removeEventListener('wa-festive-change', update);
      window.removeEventListener('focus', update);
      mq.removeEventListener('change', onMotion);
    };
  }, []);

  const on = inApp && active && !chatScreen;
  const decor = on && !examInProgress;

  useEffect(() => {
    const root = document.documentElement;
    if (on) root.dataset.festive = 'on'; else delete root.dataset.festive;
    if (decor) root.dataset.festiveDecor = 'on'; else delete root.dataset.festiveDecor;
  }, [on, decor]);

  if (!decor) return null;
  return (
    <>
      <FestiveSnow paused={reduced} />
      <FestiveLights />
    </>
  );
}
