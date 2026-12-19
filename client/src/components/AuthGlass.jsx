import { useEffect, useRef } from 'react';
import { createSkyLight, moodNow } from './daylightEngine.js';
import './AuthGlass.css';

const LENS_ID = 'wa-auth-lens';
const BEZEL = 30;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value)); // px of curved glass along the card's edge

// Displacement map for a rounded-rect lens: flat in the middle, and along the bezel each pixel
// samples the backdrop further inward, so whatever sits behind the edge bends like thick glass.
// Red/green hold the x/y offset around a neutral 128.
function lensMap(width, height, cornerRadius) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  const data = image.data;
  const halfW = width / 2, halfH = height / 2;
  const radius = Math.min(cornerRadius, halfW, halfH);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const px = x + 0.5 - halfW, py = y + 0.5 - halfH;
      const qx = Math.abs(px) - (halfW - radius), qy = Math.abs(py) - (halfH - radius);
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      const outer = Math.hypot(ox, oy);
      const inside = radius - outer - Math.min(Math.max(qx, qy), 0); // distance in from the edge
      let nx = 0, ny = 0;
      if (qx > 0 && qy > 0) { nx = (ox / outer) * Math.sign(px); ny = (oy / outer) * Math.sign(py); }
      else if (qx > qy) nx = Math.sign(px);
      else ny = Math.sign(py);
      const t = inside >= BEZEL || inside < 0 ? 0 : 1 - inside / BEZEL;
      const strength = t * t * (3 - 2 * t) * t; // eases in, steepest at the very edge
      const i = (y * width + x) * 4;
      data[i] = 128 - nx * strength * 127;
      data[i + 1] = 128 - ny * strength * 127;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

// The landing's daylight behind the auth card (sun through louvered windows on both walls), plus
// the lens filter. Refraction through backdrop-filter: url() only renders in Chromium; other
// browsers keep the frosted glass without the bend. Without WebGL, soft colour orbs stand in.
export default function AuthGlass() {
  const rootRef = useRef(null);
  const imageRef = useRef(null);
  const skyRef = useRef(null);

  useEffect(() => {
    const canvas = skyRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return undefined;
    // A tall window high on the left wall and a lower, dimmer one on the right, in page px.
    // Beams fade with distance, so on wide screens they are stronger to still light the card.
    const layout = () => {
      const height = window.innerHeight;
      const reach = clamp(window.innerWidth / 760, 1, 2);
      return { heroBottom: -1, end: document.documentElement.scrollHeight, windows: [[-1, height * 0.02, height * 0.6, reach], [1, height * 0.42, height * 0.9, 0.6 * reach]] };
    };
    let engine = null;
    try {
      engine = createSkyLight({ canvas, layout, watch: [root.closest('.auth-wrap')], reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches, mood: moodNow(), open: 0.8, fps: 30 });
    } catch (error) { console.warn('[auth light]', error); }
    root.dataset.sky = engine ? 'on' : 'off';
    return () => engine?.destroy();
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.page = 'auth'; // always-dark room; also hides the app-wide aurora, which would make the lens re-render every frame
    const wrap = rootRef.current?.closest('.auth-wrap');
    const chromium = navigator.userAgentData?.brands?.some((brand) => /Chromium/.test(brand.brand));
    const plain = window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
    const leave = () => { if (html.dataset.page === 'auth') delete html.dataset.page; };
    if (!wrap || !chromium || plain) return leave;

    let card = null;
    let size = '';
    let frame = 0;
    const resize = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); });
    function paint() {
      if (!card) return;
      const width = Math.round(card.offsetWidth), height = Math.round(card.offsetHeight);
      if (!width || !height || `${width}x${height}` === size) return;
      size = `${width}x${height}`;
      const image = imageRef.current;
      image.setAttribute('width', width);
      image.setAttribute('height', height);
      image.setAttribute('href', lensMap(width, height, parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0));
      wrap.dataset.refract = 'on';
    }
    // Register and password reset swap forms between steps, so follow whichever card is current.
    function track() {
      const next = wrap.querySelector('.auth-card > .card');
      if (next === card) return;
      if (card) resize.unobserve(card);
      card = next;
      size = '';
      if (card) resize.observe(card);
    }
    const mutations = new MutationObserver(track);
    mutations.observe(wrap, { childList: true, subtree: true });
    track();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      delete wrap.dataset.refract;
      leave();
    };
  }, []);

  return <div ref={rootRef} className="auth-glass" aria-hidden="true">
    <canvas ref={skyRef} className="auth-glass__sky" />
    <span className="auth-glass__orb auth-glass__orb--a" />
    <span className="auth-glass__orb auth-glass__orb--b" />
    <span className="auth-glass__orb auth-glass__orb--c" />
    <svg width="0" height="0" focusable="false">
      <filter id={LENS_ID} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage ref={imageRef} x="0" y="0" preserveAspectRatio="none" result="lens" />
        <feDisplacementMap in="SourceGraphic" in2="lens" scale="68" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  </div>;
}
