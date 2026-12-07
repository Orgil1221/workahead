import { useEffect, useRef } from 'react';

// Апп-д зориулсан зөөлөн цас: дэлгэцийн давтамжаар (60/120Hz) хөдөлж, хурд нь цаг хугацаанд суурилна.
// Ширхэг бүрийг урьдчилан зурсан зөөлөн ирмэгтэй sprite-аар зурдаг тул хөнгөн.
const LAYERS = [
  { share: 0.45, radius: [1, 1.8], speed: [16, 28], sway: [6, 12], alpha: [0.55, 0.75] },    // хол
  { share: 0.38, radius: [1.8, 2.7], speed: [28, 44], sway: [10, 18], alpha: [0.75, 0.92] }, // дунд
  { share: 0.17, radius: [2.7, 3.8], speed: [44, 64], sway: [14, 24], alpha: [0.9, 1] },     // ойр
];
const BOKEH_COUNT = 5; // камерт ойрхон, бүдэг том ширхэгүүд (гүний мэдрэмж)
const SPRITE_SIZE = 64;

const rand = (min, max) => min + Math.random() * (max - min);

function makeSprite(dark, soft) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE_SIZE;
  const context = canvas.getContext('2d');
  const half = SPRITE_SIZE / 2;
  const gradient = context.createRadialGradient(half, half, 0, half, half, half);
  // Цайвар цаасан дэвсгэр дээр цагаан уусдаг тул цэнхэрдүү саарал; харанхуйд цагаан.
  const [r, g, b] = dark ? [244, 248, 255] : [138, 166, 205];
  gradient.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gradient.addColorStop(soft ? 0.25 : 0.5, `rgba(${r},${g},${b},${soft ? 0.55 : 0.85})`);
  gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  return canvas;
}

export default function FestiveSnow({ paused }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!context) return undefined;

    let width = 0;
    let height = 0;
    let flakes = [];
    let frame = 0;
    let last = 0;
    let time = 0;
    let fade = paused ? 1 : 0;
    let sprites = {};

    const buildSprites = () => {
      const dark = document.documentElement.dataset.theme === 'dark';
      sprites = { flake: makeSprite(dark, false), bokeh: makeSprite(dark, true) };
    };

    const makeFlake = (layer, anywhere) => {
      const radius = rand(...layer.radius);
      return {
        x: rand(0, width),
        y: anywhere ? rand(-height * 0.1, height) : rand(-40, -radius * 2),
        radius,
        speed: rand(...layer.speed),
        drift: rand(-6, 6),
        sway: rand(...layer.sway),
        phase: rand(0, Math.PI * 2),
        freq: rand(0.35, 0.9),
        alpha: rand(...layer.alpha),
        depth: layer.speed[1] / 64,
        bokeh: false,
      };
    };
    const makeBokeh = (anywhere) => ({
      ...makeFlake(LAYERS[2], anywhere), radius: rand(5, 8.5), speed: rand(70, 95), sway: rand(20, 34), alpha: rand(0.16, 0.26), depth: 1.4, bokeh: true,
    });

    const targetCount = () => Math.round(Math.min(width < 600 ? 70 : 170, Math.max(36, (width * height) / 8500)));

    // Хэмжээ өөрчлөгдөхөд (утасны хаягийн мөр гэх мэт) цасыг шинээр үүсгэхгүй — байрлалыг хадгалж, тоог л тааруулна.
    const resize = () => {
      const previousWidth = width;
      width = document.documentElement.clientWidth;
      height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (previousWidth) for (const flake of flakes) flake.x *= width / previousWidth;

      const wanted = targetCount();
      const regular = flakes.filter((flake) => !flake.bokeh);
      if (regular.length > wanted) regular.length = wanted;
      while (regular.length < wanted) {
        const pick = Math.random();
        const layer = pick < LAYERS[0].share ? LAYERS[0] : pick < LAYERS[0].share + LAYERS[1].share ? LAYERS[1] : LAYERS[2];
        regular.push(makeFlake(layer, true));
      }
      const bokeh = flakes.filter((flake) => flake.bokeh);
      const wantedBokeh = width < 600 ? 2 : BOKEH_COUNT;
      while (bokeh.length < wantedBokeh) bokeh.push(makeBokeh(true));
      bokeh.length = wantedBokeh;
      // Хол → ойр дарааллаар зурна
      flakes = [...regular, ...bokeh].sort((a, b) => a.depth - b.depth);
      draw(0);
    };

    const draw = (dt) => {
      time += dt;
      fade = Math.min(1, fade + dt / 1.4); // эхлэхдээ зөөлөн гарч ирнэ
      // Салхи: хэд хэдэн удаан синусын нийлбэр → огцом өөрчлөлтгүй
      const wind = Math.sin(time * 0.11) * 10 + Math.sin(time * 0.27 + 1.3) * 5 + Math.sin(time * 0.63) * 2;
      context.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        if (dt) {
          flake.y += flake.speed * dt;
          flake.x += (flake.drift + wind * flake.depth) * dt;
          flake.phase += flake.freq * dt;
          const margin = flake.radius * 3;
          if (flake.y > height + margin) {
            Object.assign(flake, flake.bokeh ? makeBokeh(false) : { ...makeFlake(LAYERS.find((l) => flake.radius <= l.radius[1]) || LAYERS[2], false) });
          }
          if (flake.x < -margin - 30) flake.x += width + margin * 2 + 60;
          else if (flake.x > width + margin + 30) flake.x -= width + margin * 2 + 60;
        }
        const size = flake.radius * (flake.bokeh ? 3.4 : 3.2);
        const x = flake.x + Math.sin(flake.phase) * flake.sway;
        context.globalAlpha = flake.alpha * fade;
        context.drawImage(flake.bokeh ? sprites.bokeh : sprites.flake, x - size / 2, flake.y - size / 2, size, size);
      }
      context.globalAlpha = 1;
    };

    const tick = (now) => {
      // Хүрээ алгасахгүй; таб буцаж ирэхэд үсрэхгүйн тулд dt-г хязгаарлана
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      draw(dt);
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
    };

    buildSprites();
    resize();
    sync();
    const themeObserver = new MutationObserver(() => { buildSprites(); if (paused) draw(0); });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancelAnimationFrame(frame);
      themeObserver.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [paused]);

  return <canvas ref={canvasRef} className="fs-canvas" aria-hidden="true" />;
}
