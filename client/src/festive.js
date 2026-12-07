// Баярын (New Year / Christmas) горим — апп даяар.
// Landing өөрийн улаан-улбар брэндээ хадгална; энэ нь зөвхөн /student, /admin (+ DEV /preview) дээр хэрэглэгдэнэ.
import { useEffect, useState } from 'react';

function ubDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date);
  const get = (type) => Number(parts.find((part) => part.type === type).value);
  return { year: get('year'), month: get('month'), day: get('day') };
}

// Dec 15 – Jan 10 (Улаанбаатарын цагаар) — landing-тай ижил логик (Landing.jsx isNewYearSeason).
export function isFestiveSeason(date = new Date()) {
  const { month, day } = ubDate(date);
  return (month === 12 && day >= 15) || (month === 1 && day <= 10);
}

// Хэрэглэгчийн сонголт: 'auto' (улирлаар), 'on' (албадан), 'off' (унтраах).
export function getFestiveMode() {
  try { return localStorage.getItem('wa_festive') || 'auto'; } catch { return 'auto'; }
}

export function setFestiveMode(mode) {
  try { localStorage.setItem('wa_festive', mode); } catch {}
  // FestiveLayer + FestiveToggle-ийг нэг даралтаар шинэчлэх
  window.dispatchEvent(new Event('wa-festive-change'));
}

// Үр дүн: горим идэвхтэй эсэх (сонголт + улирлыг нэгтгэнэ).
export function festiveActive(mode = getFestiveMode()) {
  if (mode === 'off') return false;
  if (mode === 'on') return true;
  return isFestiveSeason();
}

// Бодит хэрэглэгдэж буй төлөв (<html data-festive>) — FestiveLayer-ийн маршрутын шүүлтүүрийг ч тусгана.
export function useFestiveActive() {
  const [on, setOn] = useState(() => document.documentElement.dataset.festive === 'on');
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setOn(root.dataset.festive === 'on');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-festive'] });
    return () => observer.disconnect();
  }, []);
  return on;
}
