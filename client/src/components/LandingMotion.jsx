import { useEffect, useRef } from 'react';
import './LandingMotion.css';

const targets = '.wa-button, .wa-login, .wa-bank__link, .wa-nav__links a, .wa-motion-control, .theme-toggle, .wa-bank__status button, .wa-example__choice, .wa-faq summary';
const papers = [
  { side: 'left', top: '20%', delay: '-2s', tilt: '-12deg', text: 'x² + y²' },
  { side: 'right', top: '37%', delay: '-20s', tilt: '10deg', text: '∫ f(x) dx' },
  { side: 'left', top: '72%', delay: '-14s', tilt: '8deg', text: 'a + b' },
  { side: 'right', top: '78%', delay: '-8s', tilt: '-9deg', text: 'f(x) = ?' },
];

function useLandingCursor(rootRef, cursorRef, dotRef, paused) {
  useEffect(() => {
    const root = rootRef.current;
    const cursor = cursorRef.current;
    const dot = dotRef.current;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!root || !cursor || !dot || paused) return;
    let frame = 0, previousTime = 0, visible = false, hovered = null, targetRadius = 0, trackUntil = 0;
    const point = { x: 0, y: 0 };
    const current = { x: 0, y: 0, width: 18, height: 18, radius: 9 };
    const velocity = { x: 0, y: 0, width: 0, height: 0, radius: 0 };

    const hide = () => {
      visible = false; hovered = null;
      cancelAnimationFrame(frame); frame = 0; previousTime = 0;
      cursor.style.opacity = '0';
      dot.style.opacity = '0';
      cursor.removeAttribute('data-pressed');
      cursor.removeAttribute('data-hover');
      for (const key of Object.keys(velocity)) velocity[key] = 0;
      delete root.dataset.cursor;
    };
    const targetAt = (element, refresh = false) => {
      const candidate = element instanceof Element ? element.closest(targets) : null;
      const next = candidate && root.contains(candidate) && !candidate.matches(':disabled, [aria-disabled="true"]') ? candidate : null;
      if (next === hovered && !refresh) return;
      hovered = next;
      targetRadius = hovered ? parseFloat(getComputedStyle(hovered).borderTopLeftRadius) || 0 : 0;
      cursor.dataset.hover = String(Boolean(hovered));
    };
    const draw = (time) => {
      frame = 0;
      if (!visible) return;
      const rect = hovered?.isConnected ? hovered.getBoundingClientRect() : null;
      const destination = rect ? {
        x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
        width: rect.width + 10, height: rect.height + 10,
        // Pill controls often use 999px: interpolate their visible radius, not that raw value.
        radius: Math.min(targetRadius, rect.width / 2, rect.height / 2) + 5,
      } : { ...point, width: 18, height: 18, radius: 9 };
      const elapsed = (previousTime ? Math.min(40, time - previousTime) : 16) / 1000;
      previousTime = time;
      let moving = false;
      for (const key of Object.keys(current)) {
        // A critically damped spring preserves velocity when moving between controls.
        const frequency = key === 'x' || key === 'y' ? 38 : 28;
        const offset = current[key] - destination[key];
        const impulse = velocity[key] + frequency * offset;
        const decay = Math.exp(-frequency * elapsed);
        current[key] = destination[key] + (offset + impulse * elapsed) * decay;
        velocity[key] = (velocity[key] - frequency * impulse * elapsed) * decay;
        if (Math.abs(current[key] - destination[key]) < .05 && Math.abs(velocity[key]) < .5) {
          current[key] = destination[key]; velocity[key] = 0;
        } else moving = true;
      }
      current.width = Math.max(8, current.width); current.height = Math.max(8, current.height);
      cursor.style.transform = `translate3d(${current.x - current.width / 2}px, ${current.y - current.height / 2}px, 0)`;
      cursor.style.width = `${current.width}px`;
      cursor.style.height = `${current.height}px`;
      cursor.style.borderRadius = `${Math.max(0, Math.min(current.radius, current.width / 2, current.height / 2))}px`;
      // Keep following while the hovered control's own lift/tilt transition settles.
      if (moving || time < trackUntil) frame = requestAnimationFrame(draw);
      else previousTime = 0;
    };
    const schedule = () => {
      trackUntil = performance.now() + 400;
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const move = (event) => {
      if (!finePointer.matches || event.pointerType !== 'mouse' || document.visibilityState !== 'visible') { hide(); return; }
      point.x = event.clientX; point.y = event.clientY;
      // The tiny core stays at the actual click position; only its surrounding halo eases.
      dot.style.transform = `translate3d(${point.x - 2.5}px, ${point.y - 2.5}px, 0)`;
      targetAt(event.target);
      if (!visible) {
        visible = true;
        Object.assign(current, { ...point, width: 18, height: 18, radius: 9 });
        cursor.style.opacity = '1';
        dot.style.opacity = '1';
        root.dataset.cursor = 'active';
      }
      schedule();
    };
    const reposition = () => {
      if (!visible) return;
      const element = document.elementFromPoint(point.x, point.y);
      if (!element || !root.contains(element)) { hide(); return; }
      targetAt(element, true); schedule();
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
  }, [rootRef, cursorRef, dotRef, paused]);
}

function useExampleTilt(rootRef, paused) {
  useEffect(() => {
    const visual = rootRef.current?.querySelector('.wa-hero__visual');
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!visual || paused) return;
    let frame = 0, x = 0, y = 0;
    const reset = () => {
      cancelAnimationFrame(frame); frame = 0;
      visual.style.setProperty('--wa-tilt-x', '0deg');
      visual.style.setProperty('--wa-tilt-y', '0deg');
      delete visual.dataset.tiltActive;
    };
    const updateAvailability = () => {
      reset();
      if (finePointer.matches) visual.dataset.tiltReady = 'true';
      else delete visual.dataset.tiltReady;
    };
    const draw = () => {
      frame = 0;
      // Measure the stationary wrapper, so a moving card cannot feed back into its own tilt.
      const rect = visual.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const horizontal = Math.max(-1, Math.min(1, (x - rect.left) / rect.width * 2 - 1));
      const vertical = Math.max(-1, Math.min(1, (y - rect.top) / rect.height * 2 - 1));
      visual.style.setProperty('--wa-tilt-x', `${-vertical * 2}deg`);
      visual.style.setProperty('--wa-tilt-y', `${horizontal * 3}deg`);
      visual.dataset.tiltActive = 'true';
    };
    const move = (event) => {
      if (!finePointer.matches || event.pointerType !== 'mouse' || document.visibilityState !== 'visible') { reset(); return; }
      x = event.clientX; y = event.clientY;
      if (!frame) frame = requestAnimationFrame(draw);
    };
    updateAvailability();
    visual.addEventListener('pointermove', move, { passive: true });
    visual.addEventListener('pointerleave', reset);
    visual.addEventListener('focusin', reset);
    window.addEventListener('blur', reset);
    window.addEventListener('resize', reset);
    window.addEventListener('scroll', reset, { passive: true });
    document.addEventListener('visibilitychange', reset);
    finePointer.addEventListener('change', updateAvailability);
    return () => {
      reset(); delete visual.dataset.tiltReady;
      visual.style.removeProperty('--wa-tilt-x'); visual.style.removeProperty('--wa-tilt-y');
      visual.removeEventListener('pointermove', move);
      visual.removeEventListener('pointerleave', reset);
      visual.removeEventListener('focusin', reset);
      window.removeEventListener('blur', reset);
      window.removeEventListener('resize', reset);
      window.removeEventListener('scroll', reset);
      document.removeEventListener('visibilitychange', reset);
      finePointer.removeEventListener('change', updateAvailability);
    };
  }, [rootRef, paused]);
}

export default function LandingMotion({ rootRef, paused }) {
  const cursorRef = useRef(null);
  const dotRef = useRef(null);
  useLandingCursor(rootRef, cursorRef, dotRef, paused);
  useExampleTilt(rootRef, paused);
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
    <div ref={dotRef} className="wa-cursor-dot" aria-hidden="true" />
  </>;
}
