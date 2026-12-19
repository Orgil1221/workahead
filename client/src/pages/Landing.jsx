import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import MathText from '../components/MathText.jsx';
import LandingMotion from '../components/LandingMotion.jsx';
import DaylightHero, { DaylightSky } from '../components/DaylightHero.jsx';
import './Landing.css';

const countFormat = new Intl.NumberFormat('en-US');
const navLinks = [['question-bank', 'Асуултын сан'], ['how', 'Хэрхэн ажиллах вэ'], ['faq', 'Асуулт, хариулт']];
const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
// Page offset without transforms, so a section still mid-reveal is measured where it will rest.
const pageTop = (element) => { let top = 0; for (let node = element; node; node = node.offsetParent) top += node.offsetTop; return top; };
const steps = [
  { number: '01', title: 'Шалгалтаа сонго', text: 'Хичээл, жил, хувилбараар нь өмнөх шалгалтуудаас сонгоно.' },
  { number: '02', title: 'Өөрөө бодож ажилла', text: 'Тестийн хариулт сонгох эсвэл математик гараар бодолтоо оруулна.' },
  { number: '03', title: 'Алдаагаа ойлгож давт', text: 'Оноо, зөв хариу, бодолтын тайлбараа харьцуулж, алдсан бодлогоо давтана.' },
];
const features = [
  { number: '01', title: 'Бодит шалгалтын сан', text: 'Өмнөх жилүүдийн улирлын болон явцын шалгалтуудыг хичээл тус бүрээр эмхэтгэсэн.', icon: 'book' },
  { number: '02', title: 'Хоёр төрлөөр ажиллах', text: 'Хугацаатай задгай бодолт эсвэл хугацаагүй тест. Даалгаварт тохирох горимоор бэлдэнэ.', icon: 'write' },
  { number: '03', title: 'Бодолт, үнэлгээний тайлбар', text: 'Зөв хариу, загвар бодолттой харьцуулна. AI үнэлгээ боломжтой үед задгай бодолтын тайлбар авна.', icon: 'spark' },
  { number: '04', title: 'Ахиц чинь нэг дор', text: 'Шалгалтын түүх, сэдэв бүрийн гүйцэтгэлээ харж, дахин давтах хэсгээ олно.', icon: 'chart' },
];
const questions = [
  { title: 'Ямар шалгалтуудад бэлдэж болох вэ?', text: 'Хичээлийн санд байгаа МУИС болон бусад их сургуулийн улирлын, явцын шалгалтуудаар бэлдэнэ. Бүртгэлээрээ нэвтэрч боломжтой хичээл, шалгалтуудыг хараарай.' },
  { title: 'Үнэгүй ажиллаж үзэж болох уу?', text: 'Үнэгүй гэж тэмдэглэсэн шалгалтуудыг бүртгэлээрээ нэвтрээд ажиллаж болно. Бусад шалгалтын эрх, багцын үнийг Төлбөр хэсгээс харна.' },
  { title: 'Утаснаасаа бодлого бодож болох уу?', text: 'Болно. Утас, таблет, компьютерээсээ ашиглаж, задгай хариултыг математик гараар оруулах боломжтой.' },
];

function ArrowIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" /></svg>;
}
function FeatureIcon({ name }) {
  const paths = { book: 'M4 4h6l2 2 2-2h6v16h-6l-2 2-2-2H4V4Zm8 2v16', write: 'm4 16 12-12 4 4L8 20H4v-4Zm9-9 4 4', spark: 'm12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z', chart: 'M4 4v16h16M8 16v-5m4 5V8m4 8V5' };
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function QuestionBank({ stats, status, onRetry }) {
  const count = (key) => stats ? countFormat.format(stats[key]) : '—';
  return <section className="wa-bank" id="question-bank" aria-labelledby="question-bank-title" aria-busy={status === 'loading'}>
    <div className="wa-bank__intro">
      <p className="wa-eyebrow">Асуултын сан</p>
      <h2 id="question-bank-title">Давтах бодлогууд чинь <span className="wa-lit">нэг дор.</span></h2>
      <p>Хичээлээ сонгоод өмнөх шалгалтын асуултуудаар ажилла. Хариугаа шалгаж, алдсан бодлогоо дахин давт.</p>
      <Link to="/register" className="wa-text-link">Асуултуудаа үзэх<ArrowIcon /></Link>
    </div>
    <div className="wa-bank__numbers">
      <dl className="wa-bank__total"><dt>Санд бүртгэлтэй нийт асуулт</dt><dd><span className="wa-louver">{count('questions')}</span><span className="wa-bank__unit">асуулт</span></dd></dl>
      <div className="wa-bank__detail">
        <dl><dt>Асуулттай шалгалт</dt><dd>{count('exams')}</dd></dl>
        <dl><dt>Бэлтгэх хичээл</dt><dd>{count('courses')}</dd></dl>
      </div>
      <div className="wa-bank__status" role="status">
        {status === 'loading' ? 'Сангийн мэдээллийг ачаалж байна…' : status === 'error' ? <>Тоог түр ачаалж чадсангүй.<button type="button" onClick={onRetry}>Дахин ачаалах</button></> : 'Асуултын сангийн одоогийн мэдээлэл'}
      </div>
    </div>
  </section>;
}

function ExampleQuestion() {
  const [answer, setAnswer] = useState(null);
  const correct = answer === 'B';
  return <div className="wa-example" id="example">
    <div className="wa-example__light" aria-hidden="true" />
    <div className="wa-example__card">
      <div className="wa-example__top"><span><span className="wa-status-dot" />Өөрийгөө сориорой</span><span className="wa-example__number">01</span></div>
      <div className="wa-example__subject">Математик / Хязгаар</div>
      <h3>Хязгаарын утгыг олоорой.</h3>
      <div className="wa-example__formula"><MathText text={'$\\displaystyle\\lim_{x\\to 0}\\frac{\\sin(3x)}{\\sin x} = ?$'} /></div>
      <fieldset className="wa-example__choices"><legend className="wa-visually-hidden">Зөв хариултыг сонгоно уу</legend>{[['A', '1'], ['B', '3'], ['C', '0'], ['D', '9']].map(([key, value]) => <label className={'wa-example__choice' + (answer === key ? correct ? ' is-correct' : ' is-incorrect' : '')} key={key}><input type="radio" name="landing-example" value={key} checked={answer === key} onChange={() => setAnswer(key)} /><span className="wa-example__letter">{key}</span><span className="wa-example__value">{value}</span>{answer === key && <span className="wa-example__mark" aria-hidden="true">{correct ? '✓' : '×'}</span>}</label>)}</fieldset>
      <div className={'wa-example__feedback' + (answer ? ' has-answer' : '') + (answer && correct ? ' is-correct' : '')} aria-live="polite">{answer ? <><strong>{correct ? 'Зөв хариуллаа!' : 'Зөв хариулт нь 3.'}</strong><span><MathText text={'$\\sin(ax)/(ax)\\to 1$ тул хязгаарын утга $3$.'} /></span></> : <span>Хариултаа сонгоод бодолтын тайлбарыг хараарай.</span>}</div>
      <div className="wa-example__foot">Жишээ бодлого · дүнгийн түүхэнд хадгалахгүй</div>
    </div>
    <p className="wa-example__caption">Бод. Шалга. Дахин давт.</p>
  </div>;
}

export default function Landing({ preview = false }) {
  const { user } = useAuth();
  const rootRef = useRef(null);
  const [stats, setStats] = useState(null);
  const [statsStatus, setStatsStatus] = useState('loading');
  const [statsRetry, setStatsRetry] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const localPreview = import.meta.env.DEV && preview;
  const [light, setLight] = useState({ mood: null, open: 80 });
  const [active, setActive] = useState(null);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    // The landing is always a dark room, whatever the app theme: paint the page behind it
    // dark too (overscroll) and switch off the app-wide animated aurora it would hide anyway.
    const html = document.documentElement;
    html.dataset.page = 'landing';
    return () => { if (html.dataset.page === 'landing') delete html.dataset.page; };
  }, []);

  useEffect(() => {
    // In-page links glide to their section instead of jumping; any wheel, touch or key stops it.
    const root = rootRef.current;
    if (!root) return undefined;
    let frame = 0;
    const stop = () => {
      cancelAnimationFrame(frame); frame = 0;
      window.removeEventListener('wheel', stop); window.removeEventListener('touchstart', stop); window.removeEventListener('keydown', stop);
    };
    const onClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.('a[href^="#"]');
      const id = link ? decodeURIComponent(link.getAttribute('href').slice(1)) : '';
      const target = id && document.getElementById(id);
      if (!target || !root.contains(target)) return;
      event.preventDefault();
      stop();
      const from = window.scrollY;
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      const to = Math.max(0, Math.min(pageTop(target) - margin, document.documentElement.scrollHeight - window.innerHeight));
      const arrive = () => {
        window.history.replaceState(window.history.state, '', `#${id}`);
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      };
      if (reducedMotion || Math.abs(to - from) < 2) { window.scrollTo({ top: to, behavior: 'instant' }); arrive(); return; }
      const duration = Math.min(1400, 600 + Math.abs(to - from) * 0.2);
      const began = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - began) / duration);
        window.scrollTo({ top: from + (to - from) * easeInOut(t), behavior: 'instant' });
        if (t < 1) frame = requestAnimationFrame(tick); else { stop(); arrive(); }
      };
      window.addEventListener('wheel', stop, { passive: true });
      window.addEventListener('touchstart', stop, { passive: true });
      window.addEventListener('keydown', stop);
      frame = requestAnimationFrame(tick);
    };
    root.addEventListener('click', onClick);
    return () => { stop(); root.removeEventListener('click', onClick); };
  }, [reducedMotion]);

  useEffect(() => {
    // Mark the section being read in the floating bar.
    const sections = navLinks.map(([id]) => document.getElementById(id)).filter(Boolean);
    if (!sections.length || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [user, localPreview]);

  useEffect(() => {
    if (user && !localPreview) return;
    let active = true;
    setStatsStatus('loading');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    fetch('/api/programs-public', { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error('Catalog unavailable'); return response.json(); })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!['questions', 'exams', 'courses'].every(key => Number.isSafeInteger(data.stats?.[key]) && data.stats[key] >= 0)) throw new Error('Stats unavailable');
        setStats(data.stats);
        setStatsStatus('ready');
      }).catch(() => { if (active) setStatsStatus('error'); }).finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [user, localPreview, statsRetry]);

  if (user && !localPreview) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/student'} replace />;

  return <div ref={rootRef} className="landing" data-motion={reducedMotion ? 'off' : 'on'}>
    <LandingMotion rootRef={rootRef} paused={reducedMotion} />
    <DaylightSky rootRef={rootRef} mood={light.mood} open={light.open} />
    <div className="wa-topbar">
      <Link to="/" className="wa-logo">Work<span>·</span>Ahead</Link>
      <nav aria-label="Хэсгүүд">{navLinks.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={active === id ? 'true' : undefined}>{label}</a>)}</nav>
      <div className="wa-topbar__actions"><Link to="/login" className="wa-topbar__login">Нэвтрэх</Link><Link to="/register" className="wa-button wa-button--primary wa-button--small">Бүртгүүлэх</Link></div>
    </div>
    <main className="wa-main">
      <DaylightHero onLightChange={setLight} />
      <div className="wa-sections">
        <QuestionBank stats={stats} status={statsStatus} onRetry={() => setStatsRetry(value => value + 1)} />
        <section className="wa-section" id="how" aria-labelledby="how-title">
          <div className="wa-section__heading"><div><p className="wa-eyebrow">Энгийн гурван алхам</p><h2 id="how-title">Сонго. Бод. <span className="wa-lit">Давт.</span></h2></div><p>Зөвхөн оноогоо харах биш, алдаагаа ойлгож дараагийн удаа зөв бод.</p></div>
          <div className="wa-how">
            <ol className="wa-steps">{steps.map((step) => <li key={step.number}><span className="wa-steps__number">{step.number}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></li>)}</ol>
            <ExampleQuestion />
          </div>
        </section>
        <section className="wa-section" id="features" aria-labelledby="features-title">
          <div className="wa-section__heading"><div><p className="wa-eyebrow">Нэг газар. Нэг зорилго.</p><h2 id="features-title">Бэлтгэлээ илүү <span className="wa-lit">цэгцтэй.</span></h2></div><p>Ажилласан бодлого, авсан оноо, давтах сэдвүүдээ нэг дор хадгал.</p></div>
          <div className="wa-features">{features.map((feature) => <article className="wa-feature" key={feature.number}><div className="wa-feature__top"><span className="wa-feature__icon"><FeatureIcon name={feature.icon} /></span><span className="wa-feature__number">{feature.number}</span></div><h3>{feature.title}</h3><p>{feature.text}</p></article>)}</div>
        </section>
        <section className="wa-section wa-faq" id="faq" aria-labelledby="faq-title">
          <div><p className="wa-eyebrow">Асуулт, хариулт</p><h2 id="faq-title">Эхлэхээс <span className="wa-lit">өмнө.</span></h2><p>Өөр асуух зүйл байвал<br /><a href="tel:+97666336691">+976 6633 6691</a></p></div>
          <div className="wa-faq__list">{questions.map((question) => <details key={question.title}><summary>{question.title}<span className="wa-faq__toggle" aria-hidden="true" /></summary><p>{question.text}</p></details>)}</div>
        </section>
        <section className="wa-start" aria-labelledby="start-title">
          <div className="wa-start__light" aria-hidden="true" />
          <p className="wa-eyebrow">Эхний шалгалтаа сонгоорой</p>
          <h2 id="start-title">Өөрийнхөө мэдлэгийг<br />шалгаад <span className="wa-lit">үзэх үү?</span></h2>
          <p>Үнэгүй шалгалтаар эхэлж, суралцах хэмнэлээ олоорой.</p>
          <Link to="/register" className="wa-button wa-button--primary">Бүртгүүлж эхлэх<ArrowIcon /></Link>
        </section>
      </div>
    </main>
    <footer className="wa-footer">
      <div className="wa-footer__main"><div><Link to="/" className="wa-logo">Work<span>·</span>Ahead</Link><p>Оюутны шалгалтын бэлтгэлийн орон зай.</p></div><nav aria-label="Холбоо барих"><Link to="/terms">Үйлчилгээний нөхцөл</Link><a href="tel:+97666336691">+976 6633 6691</a><a href="https://www.facebook.com/profile.php?id=100068091317280" target="_blank" rel="noreferrer">Facebook ↗</a></nav></div>
      <div className="wa-footer__bottom"><span>© {new Date().getFullYear()} WorkAhead</span><div className="wa-pay"><span>Төлбөрийн боломжууд</span><span className="wa-pay__logo"><img src="/logos/qpay.avif" alt="QPay" width="40" height="20" /></span><span className="wa-pay__logo"><img src="/logos/socialpay.png" alt="SocialPay" width="62" height="20" /></span></div></div>
    </footer>
    <div className="landing-ctabar"><Link to="/register" className="wa-button wa-button--primary">Бэлтгэлээ эхлүүлэх<ArrowIcon /></Link><Link to="/login" className="wa-button wa-button--glass">Нэвтрэх</Link></div>
  </div>;
}
