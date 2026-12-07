import { useEffect, useState } from 'react';
import { getFestiveMode, setFestiveMode } from '../festive.js';

const NEXT = { auto: 'on', on: 'off', off: 'auto' };
const LABEL = { auto: 'Баярын чимэглэл: Авто', on: 'Баярын чимэглэл: Асаалттай', off: 'Баярын чимэглэл: Унтраалттай' };
const SHORT = { auto: 'Авто', on: 'Баяр', off: 'Унтраалт' };

function SnowflakeIcon({ dim }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ opacity: dim ? 0.45 : 1 }}>
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M17 19l-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1" />
    </svg>
  );
}

export default function FestiveToggle({ compact }) {
  const [mode, setMode] = useState(getFestiveMode);

  useEffect(() => {
    const update = () => setMode(getFestiveMode());
    window.addEventListener('wa-festive-change', update);
    return () => window.removeEventListener('wa-festive-change', update);
  }, []);

  return (
    <button
      type="button"
      className={`btn secondary small theme-toggle${compact ? ' icon-only' : ''}`}
      onClick={() => setFestiveMode(NEXT[mode])}
      aria-label={LABEL[mode]}
      title={LABEL[mode]}
      data-festive-mode={mode}
    >
      <SnowflakeIcon dim={mode === 'off'} />
      {!compact && <span style={{ marginLeft: 6 }}>{SHORT[mode]}</span>}
    </button>
  );
}
