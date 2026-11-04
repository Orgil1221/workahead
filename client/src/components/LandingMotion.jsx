import { useEffect, useRef } from 'react';
import './LandingMotion.css';

const targets = '.wa-button, .wa-login, .wa-bank__link, .wa-nav__links a, .wa-motion-control, .theme-toggle, .wa-bank__status button, .wa-example__choice, .wa-faq summary';
const papers = [
  { side: 'left', top: '20%', delay: '-2s', tilt: '-12deg', text: 'x² + y²' },
  { side: 'right', top: '37%', delay: '-20s', tilt: '10deg', text: '∫ f(x) dx' },
  { side: 'left', top: '72%', delay: '-14s', tilt: '8deg', text: 'a + b' },
  { side: 'right', top: '78%', delay: '-8s', tilt: '-9deg', text: 'f(x) = ?' },
];

function useLandingCursor(rootRef, cursorRef, paused) {
  useEffect(() => {
    const root = rootRef.current;
    const cursor = cursorRef.current;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!root || !cursor || paused) return;
    let frame = 0, previousTime = 0, visible = false, hovered = null;
    const point = { x: 0, y: 0 };
    const current = { x: 0, y: 0, width: 12, height: 12, radius: 6 };

    const hide = () => {
      visible = false; hovered = null;
      cancelAnimationFrame(frame); frame = 0; previousTime = 0;
      cursor.style.opacity = '0';
      cursor.removeAttribute('data-pressed');
      delete root.dataset.cursor;
    };
    const targetAt = (element) => {
      const candidate = element instanceof Element ? element.closest(targets) : null;
      hovered = candidate && root.contains(candidate) && !candidate.matches(':disabled, [aria-disabled="true"]') ? candidate : null;
    };
    const draw = (time) => {
      frame = 0;
      if (!visible) return;
      const rect = hovered?.isConnected ? hovered.getBoundingClientRect() : null;
      const destination = rect ? {
        x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
        width: rect.width + 8, height: rect.height + 8,
        radius: (parseFloat(getComputedStyle(hovered).borderTopLeftRadius) || 0) + 4,
      } : { ...point, width: 12, height: 12, radius: 6 };
      const elapsed = previousTime ? Math.min(40, time - previousTime) : 16;
      previousTime = time;
      const ease = 1 - Math.exp(-elapsed / 48);
      let moving = false;
      for (const key of Object.keys(current)) {
        const difference = destination[key] - current[key];
        current[key] = Math.abs(difference) < .1 ? destination[key] : current[key] + difference * ease;
        if (Math.abs(difference) >= .1) moving = true;
      }
      cursor.style.transform = `translate3d(${current.x - current.width / 2}px, ${current.y - current.height / 2}px, 0)`;
      cursor.style.width = `${current.width}px`;
      cursor.style.height = `${current.height}px`;
      cursor.style.borderRadius = `${current.radius}px`;
      if (moving) frame = requestAnimationFrame(draw);
      else previousTime = 0;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const move = (event) => {
      if (!finePointer.matches || event.pointerType !== 'mouse' || document.visibilityState !== 'visible') { hide(); return; }
      point.x = event.clientX; point.y = event.clientY;
      targetAt(event.target);
      if (!visible) {
        visible = true;
        Object.assign(current, { ...point, width: 12, height: 12, radius: 6 });
        cursor.style.opacity = '1';
        root.dataset.cursor = 'active';
      }
      schedule();
    };
    const reposition = () => {
      if (!visible) return;
      const element = document.elementFromPoint(point.x, point.y);
      if (!element || !root.contains(element)) { hide(); return; }
      targetAt(element); schedule();
    };
    const press = () => { if (visible) cursor.dataset.pressed = 'true'; };
    const release = () => cursor.removeAttribute('data-pressed');
    const keyboard = (event) => { if (event.key === 'Tab' || event.key === 'Escape') hide(); };
    root.addEventListener('pointermove', move, { passive: true });
    root.addEventListener('pointerleave', hide);
    root.addEventListener('pointerdown', press, { passive: true });
    root.addEventListener('contextmenu', hide);
    window.addEventListener('pointerup', release);
    window.addEventListener('blur', hide);
    window.addEventListener('keydown', keyboard);
    window.addEventListener('scroll', reposition, { passive: true });
    window.addEventListener('resize', reposition);
    document.addEventListener('visibilitychange', hide);
    finePointer.addEventListener('change', hide);
    return () => {
      hide();
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerleave', hide);
      root.removeEventListener('pointerdown', press);
      root.removeEventListener('contextmenu', hide);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('blur', hide);
      window.removeEventListener('keydown', keyboard);
      window.removeEventListener('scroll', reposition);
      window.removeEventListener('resize', reposition);
      document.removeEventListener('visibilitychange', hide);
      finePointer.removeEventListener('change', hide);
    };
  }, [rootRef, cursorRef, paused]);
}

export default function LandingMotion({ rootRef, paused }) {
  const cursorRef = useRef(null);
  useLandingCursor(rootRef, cursorRef, paused);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const visibility = () => { root.dataset.pageHidden = String(document.visibilityState !== 'visible'); };
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => { document.removeEventListener('visibilitychange', visibility); delete root.dataset.pageHidden; };
  }, [rootRef]);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || paused || !('IntersectionObserver' in window)) return;
    const elements = [...root.querySelectorAll('.wa-bank, .wa-section__heading, .wa-steps > li, .wa-feature, .wa-faq > div, .wa-start')];
    const reveal = (element) => { element.dataset.waReveal = 'visible'; observer.unobserve(element); };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) reveal(entry.target);
    }, { threshold: .08, rootMargin: '0px 0px -24px 0px' });
    elements.forEach((element, index) => {
      // Content is visible by default, including when scripting or motion is off.
      if (element.getBoundingClientRect().top < window.innerHeight - 24) return;
      element.dataset.waReveal = 'pending';
      element.style.setProperty('--wa-reveal-delay', `${index % 4 * 65}ms`);
      observer.observe(element);
    });
    const onFocus = (event) => {
      const element = event.target.closest('[data-wa-reveal]');
      if (element) reveal(element);
    };
    root.addEventListener('focusin', onFocus);
    return () => {
      observer.disconnect(); root.removeEventListener('focusin', onFocus);
      elements.forEach(element => { delete element.dataset.waReveal; element.style.removeProperty('--wa-reveal-delay'); });
    };
  }, [rootRef, paused]);

  return <>
    <div className="wa-ambient" aria-hidden="true">
      <div className="wa-aurora wa-aurora--warm" /><div className="wa-aurora wa-aurora--rose" /><div className="wa-aurora wa-aurora--cool" />
      {papers.map((paper, index) => <div key={index} className={`wa-notebook-sheet wa-notebook-sheet--${paper.side}`} style={{ top: paper.top, '--paper-delay': paper.delay, '--paper-tilt': paper.tilt }}><span>{paper.text}</span><i /></div>)}
    </div>
    <div ref={cursorRef} className="wa-cursor" aria-hidden="true" />
  </>;
}
