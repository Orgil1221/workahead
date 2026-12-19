import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createDaylight, createSkyLight, moodNow, MOODS } from './daylightEngine.js';
import './DaylightHero.css';

const TIMES = [
  { key: 'morning', label: 'Өглөө' },
  { key: 'noon', label: 'Үд' },
  { key: 'evening', label: 'Орой' },
];

const elevation = (key) => Math.round(Math.min(1, Math.max(0, (MOODS[key].sun[1] - 0.24) / 0.76)) * 72);
const withTimeout = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms))]);

export default function DaylightHero({ onLightChange }) {
  const sectionRef = useRef(null);
  const canvasRef = useRef(null);
  const titleRef = useRef(null);
  const barRef = useRef(null);
  const ghostRef = useRef(null);
  const loginRef = useRef(null);
  const readoutRef = useRef(null);
  const engineRef = useRef(null);
  const [mood, setMood] = useState(moodNow);
  const [open, setOpen] = useState(80);
  const [mode, setMode] = useState('loading');
  const initial = useRef({ mood, open });

  useEffect(() => {
    let cancelled = false;
    let engine = null;
    let revealTimer = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    (async () => {
      // The shader redraws the h1 from its real glyph positions, so wait for the real font.
      const style = titleRef.current ? getComputedStyle(titleRef.current) : null;
      if (style && document.fonts?.load) {
        try { await withTimeout(document.fonts.load(`${style.fontWeight} 100px ${style.fontFamily}`, titleRef.current.textContent), 2500); } catch { /* draw with what we have */ }
      }
      if (cancelled) return;
      try {
        engine = createDaylight({
          canvas: canvasRef.current, section: sectionRef.current, title: titleRef.current,
          glass: [barRef.current, ghostRef.current, loginRef.current], readout: readoutRef.current,
          reducedMotion, mood: initial.current.mood, open: initial.current.open / 100,
          onLost: () => { engineRef.current = null; setMode('fallback'); },
        });
      } catch (error) { console.warn('[daylight]', error); engine = null; }
      engineRef.current = engine;
      setMode(engine ? 'gl' : 'fallback');
      // Glass refraction joins each panel once it has risen into place.
      if (engine) revealTimer = setTimeout(() => engine.showGlass(), reducedMotion ? 0 : 3600);
    })();
    return () => { cancelled = true; clearTimeout(revealTimer); engine?.destroy(); engineRef.current = null; };
  }, []);
  useEffect(() => {
    engineRef.current?.setMood(mood);
    // The running engine writes the live sun angle itself; otherwise show the preset's angle.
    if (!engineRef.current && readoutRef.current) readoutRef.current.textContent = String(elevation(mood));
  }, [mood, mode]);
  useEffect(() => { engineRef.current?.setOpen(open / 100); }, [open]);
  // The rest of the page is lit by the same sun: share the time of day and the blinds.
  useEffect(() => { onLightChange?.({ mood, open }); }, [mood, open, onLightChange]);

  const onAnimationEnd = (event) => {
    const index = [barRef.current, ghostRef.current, loginRef.current].findIndex((element) => element && (event.target === element || event.target.contains(element)));
    if (index >= 0) engineRef.current?.showGlass(index);
  };

  return <section ref={sectionRef} className="dl-hero" data-mode={mode} aria-labelledby="dl-title" onAnimationEnd={onAnimationEnd}>
    <canvas ref={canvasRef} className="dl-canvas" aria-hidden="true" />
    <header className="dl-header dl-rise" style={{ '--i': 0 }}>
      <Link to="/" className="dl-logo">Work<span>·</span>Ahead</Link>
      <nav className="dl-links" aria-label="Танилцуулга"><a href="#question-bank">Асуултын сан</a><a href="#how">Хэрхэн ажиллах вэ</a><a href="#faq">Асуулт, хариулт</a></nav>
      <Link ref={loginRef} to="/login" className="dl-pill dl-pill--outline dl-glass">Нэвтрэх</Link>
    </header>
    <div className="dl-content">
      <h1 id="dl-title" ref={titleRef} className="dl-title" lang="en">Stay steps ahead</h1>
      <p className="dl-sub dl-rise" style={{ '--i': 1 }}>Монгол Улсын Их Сургуулийн шалгалтад бэлдэж буй оюутнуудад зориулав</p>
      <div className="dl-actions dl-rise" style={{ '--i': 2 }}>
        <Link to="/register" className="dl-pill dl-pill--primary">Бэлтгэлээ эхлүүлэх</Link>
        <a ref={ghostRef} href="#how" className="dl-pill dl-glass">Хэрхэн ажилладаг вэ</a>
      </div>
    </div>
    <div ref={barRef} className="dl-bar dl-glass dl-rise" style={{ '--i': 3 }} role="group" aria-label="Гэрлийн тохиргоо">
      <div className="dl-seg" role="radiogroup" aria-label="Өдрийн цаг">
        {TIMES.map((time) => <label key={time.key} className={mood === time.key ? 'is-active' : undefined}>
          <input type="radio" name="dl-time" value={time.key} checked={mood === time.key} onChange={() => setMood(time.key)} />
          <span>{time.label}</span>
        </label>)}
      </div>
      <label className="dl-range">
        <span>Жалюз</span>
        <input type="range" min="8" max="100" value={open} style={{ '--fill': `${(open - 8) / 92 * 100}%` }} onChange={(event) => setOpen(Number(event.target.value))} aria-valuetext={`${open} хувь нээлттэй`} />
      </label>
      <p className="dl-readout">Нар тэнгэрийн хаяанаас <span ref={readoutRef} />° дээр</p>
    </div>
  </section>;
}

// The light that follows the reader down the page: a fixed canvas behind the sections, with
// louvered windows in the left and right walls next to each section (alternating sides).
export function DaylightSky({ rootRef, mood, open }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const initial = useRef({ mood, open });

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const sections = root?.querySelector('.wa-sections');
    if (!root || !canvas || !sections) return undefined;
    const layout = () => {
      const scroll = window.scrollY;
      const hero = root.querySelector('.dl-hero')?.getBoundingClientRect();
      const blocks = [...sections.children].filter((element) => element.tagName === 'SECTION');
      const windows = blocks.slice(0, 6).map((element, index) => {
        const box = element.getBoundingClientRect();
        const top = box.top + scroll - 60;
        return [index % 2 ? -1 : 1, top, top + Math.min(560, Math.max(260, box.height * 0.6)), element.classList.contains('wa-start') ? 0.7 : 1];
      });
      const last = sections.getBoundingClientRect();
      return { heroBottom: hero ? hero.bottom + scroll : 0, end: last.bottom + scroll, windows };
    };
    let engine = null;
    try {
      engine = createSkyLight({
        canvas, layout, watch: [sections, root.querySelector('.dl-hero')],
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        mood: initial.current.mood || moodNow(), open: (initial.current.open ?? 80) / 100,
      });
    } catch (error) { console.warn('[daylight sky]', error); }
    engineRef.current = engine;
    if (!engine) canvas.hidden = true;
    return () => { engine?.destroy(); engineRef.current = null; };
  }, [rootRef]);
  useEffect(() => { if (mood) engineRef.current?.setMood(mood); }, [mood]);
  useEffect(() => { if (open != null) engineRef.current?.setOpen(open / 100); }, [open]);

  return <canvas ref={canvasRef} className="wa-sky" aria-hidden="true" />;
}
