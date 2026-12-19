import { useEffect } from 'react';
import './LandingMotion.css';

// Landing motion is intentionally small: one-shot section reveals and a mobile
// CTA bar (and desktop top bar) that appear once the hero buttons scroll away. No pointer tracking,
// no per-frame JavaScript and no animated blur layers.
export default function LandingMotion({ rootRef, paused }) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || paused || !('IntersectionObserver' in window)) return;
    const elements = [...root.querySelectorAll('.wa-bank, .wa-section__heading, .wa-steps > li, .wa-example, .wa-feature, .wa-faq > div, .wa-start')];
    const reveal = (element) => { element.dataset.waReveal = 'visible'; observer.unobserve(element); };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) reveal(entry.target);
    }, { threshold: .08, rootMargin: '0px 0px -24px 0px' });
    elements.forEach((element, index) => {
      // Content is visible by default, including when scripting or motion is off.
      if (element.getBoundingClientRect().top < window.innerHeight - 24) return;
      element.dataset.waReveal = 'pending';
      element.style.setProperty('--wa-reveal-delay', `${index % 4 * 60}ms`);
      observer.observe(element);
    });
    const onFocus = (event) => {
      const element = event.target.closest('[data-wa-reveal]');
      if (element) reveal(element);
    };
    root.addEventListener('focusin', onFocus);
    return () => {
      observer.disconnect(); root.removeEventListener('focusin', onFocus);
      elements.forEach((element) => { delete element.dataset.waReveal; element.style.removeProperty('--wa-reveal-delay'); });
    };
  }, [rootRef, paused]);

  useEffect(() => {
    const root = rootRef.current;
    const actions = root?.querySelector('.dl-actions');
    if (!actions || !('IntersectionObserver' in window)) return;
    // The fixed mobile CTA bar would duplicate the hero buttons while they are on screen.
    const observer = new IntersectionObserver(([entry]) => {
      root.dataset.ctabar = entry.isIntersecting ? 'hidden' : 'visible';
    });
    observer.observe(actions);
    return () => { observer.disconnect(); delete root.dataset.ctabar; };
  }, [rootRef]);

  return null;
}
