import { useEffect, useId, useMemo, useState } from 'react';
import './ChristmasTree.css';

// Оюутны нүүрний баярын гацуур мод. Дарахад гэрлийн горим солигдож, одноос оч цацарна.
const CX = 100;
const TIERS = [
  { top: 24, bottom: 70, hw: 34, bumps: 3 },
  { top: 46, bottom: 108, hw: 52, bumps: 4 },
  { top: 80, bottom: 150, hw: 70, bumps: 5 },
  { top: 116, bottom: 192, hw: 88, bumps: 6 },
];
const MODES = ['color', 'warm', 'off'];
const MODE_LABEL = { color: 'өнгөлөг', warm: 'дулаан', off: 'унтраасан' };
const BAUBLE_COLORS = ['red', 'gold', 'silver', 'wine'];
const SPARKLES = [
  { x: 20, y: 34, s: 0.9, d: 0 }, { x: 182, y: 58, s: 1.15, d: -1.2 }, { x: 10, y: 122, s: 0.7, d: -2.3 },
  { x: 192, y: 140, s: 0.85, d: -0.6 }, { x: 28, y: 186, s: 1, d: -1.8 }, { x: 166, y: 4, s: 0.75, d: -2.8 },
];

const quad = ({ p0, c, p2 }, t) => ({
  x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * c.x + t ** 2 * p2.x,
  y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * c.y + t ** 2 * p2.y,
});

function scallops(left, width, y, bumps, depth) {
  const step = width / bumps;
  let d = '';
  for (let i = 0; i < bumps; i++) d += `Q${(left + step * (i + 0.5)).toFixed(1)} ${(y + depth).toFixed(1)} ${(left + step * (i + 1)).toFixed(1)} ${y.toFixed(1)}`;
  return d;
}

function buildGeometry() {
  return TIERS.map((tier, index) => {
    const { top, bottom, hw, bumps } = tier;
    const h = bottom - top;
    const left = CX - hw;
    const body = `M${CX} ${top}C${CX - hw * 0.22} ${top + h * 0.38} ${left + hw * 0.08} ${bottom - h * 0.22} ${left} ${bottom}`
      + scallops(left, hw * 2, bottom, bumps, 8)
      + `C${CX + hw * 0.92} ${bottom - h * 0.22} ${CX + hw * 0.22} ${top + h * 0.38} ${CX} ${top}Z`;
    const snow = `M${left + 2} ${bottom - 1.5}` + scallops(left + 2, hw * 2 - 4, bottom - 1.5, bumps, 6);
    // Мөчрийн давхрагын мэдрэмж өгөх дотоод нарийн шугам
    const innerY = top + h * 0.62;
    const innerHw = hw * 0.58;
    const texture = `M${CX - innerHw} ${innerY}` + scallops(CX - innerHw, innerHw * 2, innerY, Math.max(2, bumps - 1), 5);

    // Алтан сувдан гирлянд — давхарга бүрт эсрэг чиглэлд унжина
    const flip = index % 2 ? -1 : 1;
    const y1 = top + h * 0.5;
    const y2 = top + h * 0.8;
    const garland = {
      p0: { x: CX - flip * hw * 0.45, y: y1 },
      c: { x: CX - flip * hw * 0.05, y: (y1 + y2) / 2 + h * 0.16 },
      p2: { x: CX + flip * hw * 0.72, y: y2 },
    };
    const lightSteps = index === 0 ? [0.22, 0.52, 0.82] : [0.12, 0.33, 0.54, 0.75, 0.94];
    const lights = lightSteps.map((t, i) => ({ ...quad(garland, t), key: `${index}-${i}` }));

    // Мөчрийн үзүүрээс унжсан бөмбөлгүүд
    const step = (hw * 2) / bumps;
    const hanging = index === 0 ? [] : Array.from({ length: bumps }, (_, i) => i).filter((i) => i % 2 === (index % 2)).map((i) => ({
      x: left + step * (i + 0.5),
      y: bottom + 4,
      r: index === 3 ? 6 : 5.2,
    }));
    return { body, snow, texture, garland, lights, hanging, index };
  });
}

const INNER_BAUBLES = [
  { tier: 1, x: 82, y: 92, r: 4.6 }, { tier: 2, x: 126, y: 128, r: 5.2 },
  { tier: 3, x: 60, y: 170, r: 5.8 }, { tier: 3, x: 132, y: 176, r: 5.4 },
];
const CANDY_CANES = [{ tier: 2, x: 66, y: 126 }, { tier: 3, x: 150, y: 168 }];

function starPath(cx, cy, outer, inner) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? inner : outer;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    d += `${i ? 'L' : 'M'}${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`;
  }
  return d + 'Z';
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event) => setReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function Bauble({ id, x, y, r, color, hang = 0, swing, delay }) {
  const capTop = -r - 2;
  return (
    <g transform={`translate(${x.toFixed(1)} ${(y + hang + r + 2).toFixed(1)})`}>
      <g>
        {swing && <animateTransform attributeName="transform" type="rotate" values={`-5 0 ${capTop - hang};5 0 ${capTop - hang};-5 0 ${capTop - hang}`} dur={`${3.6 + (delay % 1.4)}s`} begin={`${-delay}s`} repeatCount="indefinite" />}
        {hang > 0 && <path d={`M0 ${capTop - hang}V${capTop}`} stroke="#c9a86a" strokeWidth=".7" />}
        <rect x="-1.7" y={capTop} width="3.4" height="2.3" rx=".7" fill="#cdb071" />
        <circle r={r} fill={`url(#${id}-b-${color})`} />
        <ellipse cx={-r * 0.36} cy={-r * 0.38} rx={r * 0.34} ry={r * 0.22} fill="#fff" opacity=".72" transform={`rotate(-28 ${-r * 0.36} ${-r * 0.38})`} />
      </g>
    </g>
  );
}

function CandyCane({ x, y }) {
  const d = `M${x} ${y + 11}V${y + 3}a3.2 3.2 0 0 1 6.4 0v1.2`;
  return (
    <g strokeLinecap="round" fill="none">
      <path d={d} stroke="#fdf8f0" strokeWidth="2.6" />
      <path d={d} stroke="#d42a35" strokeWidth="2.6" strokeDasharray="1.8 1.9" />
    </g>
  );
}

function Gift({ x, y, w, h, box, lid, ribbon }) {
  const mid = x + w / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="1.6" fill={box} />
      <rect x={x + w * 0.7} y={y} width={w * 0.3} height={h} fill="#000" opacity=".1" />
      <rect x={mid - 2} y={y} width="4" height={h} fill={ribbon} />
      <rect x={x - 1.5} y={y - 4.5} width={w + 3} height="5.5" rx="1.3" fill={lid} />
      <rect x={mid - 2} y={y - 4.5} width="4" height="5.5" fill={ribbon} />
      <path d={`M${mid} ${y - 4.5}c-3.5-6.5-11-6-7.5-.6c1.6 2.2 5 1.2 7.5.6zM${mid} ${y - 4.5}c3.5-6.5 11-6 7.5-.6c-1.6 2.2-5 1.2-7.5.6z`} fill={ribbon} />
      <circle cx={mid} cy={y - 4.6} r="1.8" fill={ribbon} />
      <path d={`M${x - 1} ${y - 4}q${(w + 2) / 4} -2.4 ${(w + 2) / 2} 0t${(w + 2) / 2} 0`} stroke="#fff" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity=".9" />
    </g>
  );
}

export default function ChristmasTree() {
  const id = useId().replace(/:/g, '');
  const reduced = useReducedMotion();
  const geometry = useMemo(buildGeometry, []);
  const [burst, setBurst] = useState(0);
  const [mode, setMode] = useState(() => {
    try { const saved = localStorage.getItem('wa_tree_lights'); return MODES.includes(saved) ? saved : 'color'; } catch { return 'color'; }
  });

  function cycleLights() {
    const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    setMode(next);
    try { localStorage.setItem('wa_tree_lights', next); } catch {}
    if (!reduced && next !== 'off') setBurst((value) => value + 1);
  }

  let lightIndex = 0;
  return (
    <button
      type="button"
      className="ct"
      data-lights={mode}
      onClick={cycleLights}
      aria-label={`Баярын гацуур мод. Гэрэл: ${MODE_LABEL[mode]}. Дарж солих`}
      title="Дарж гэрлийн өнгийг солих"
    >
      <svg className="ct-svg" viewBox="0 -14 200 250" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`${id}-leaf`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3f9b64" /><stop offset=".55" stopColor="#246a40" /><stop offset="1" stopColor="#164629" />
          </linearGradient>
          <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".24" />
          </linearGradient>
          <linearGradient id={`${id}-trunk`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#7a5232" /><stop offset=".5" stopColor="#5b3a22" /><stop offset="1" stopColor="#3f2716" />
          </linearGradient>
          <linearGradient id={`${id}-snow`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#d8e4ef" />
          </linearGradient>
          <radialGradient id={`${id}-star`} cx=".38" cy=".3" r=".8">
            <stop offset="0" stopColor="#fffbe0" /><stop offset=".4" stopColor="#ffd75e" /><stop offset="1" stopColor="#d18f12" />
          </radialGradient>
          <radialGradient id={`${id}-halo`}>
            <stop offset="0" stopColor="#fff3b8" stopOpacity=".95" /><stop offset=".45" stopColor="#ffd56a" stopOpacity=".35" /><stop offset="1" stopColor="#ffd56a" stopOpacity="0" />
          </radialGradient>
          {[
            ['red', '#ff8f86', '#c62a32', '#6e1018'],
            ['gold', '#fff1b5', '#d9a93d', '#7c5714'],
            ['silver', '#ffffff', '#c3ccd8', '#6c7787'],
            ['wine', '#e98aa6', '#93204a', '#4a0d23'],
          ].map(([name, light, mid, dark]) => (
            <radialGradient key={name} id={`${id}-b-${name}`} cx=".34" cy=".3" r=".85">
              <stop offset="0" stopColor={light} /><stop offset=".45" stopColor={mid} /><stop offset="1" stopColor={dark} />
            </radialGradient>
          ))}
          <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="1.6" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* Агаарт гялалзах очнууд */}
        {SPARKLES.map((s, i) => (
          <path key={i} className="ct-sparkle" style={{ '--d': `${s.d}s` }}
            transform={`translate(${s.x} ${s.y}) scale(${s.s})`}
            d="M0 -6L1.3 -1.3L6 0L1.3 1.3L0 6L-1.3 1.3L-6 0L-1.3 -1.3Z" />
        ))}

        {/* Цасан овоо ба сүүдэр */}
        <ellipse cx="100" cy="222" rx="95" ry="11" fill={`url(#${id}-snow)`} />
        <ellipse cx="100" cy="218.5" rx="66" ry="4.5" fill="#1f3a52" opacity=".13" />
        {[[24, 224], [58, 228], [146, 227], [178, 223], [112, 230]].map(([x, y]) => <circle key={x} cx={x} cy={y} r=".9" fill="#a9c3dc" />)}

        {/* Их бие */}
        <rect x="92" y="184" width="16" height="34" rx="2" fill={`url(#${id}-trunk)`} />

        {/* Давхаргууд: доороос дээш зурж, дээд давхарга нь доод гирляндыг халхална */}
        {[...geometry].reverse().map((tier) => (
          <g key={tier.index}>
            <path d={tier.body} fill={`url(#${id}-leaf)`} />
            <path d={tier.body} fill={`url(#${id}-shade)`} />
            <path d={tier.texture} fill="none" stroke="#0e3520" strokeWidth="1" opacity=".3" />
            <path d={tier.snow} fill="none" stroke="#fdfdfb" strokeWidth="3.4" strokeLinecap="round" opacity=".92" />

            <path d={`M${tier.garland.p0.x} ${tier.garland.p0.y}Q${tier.garland.c.x} ${tier.garland.c.y} ${tier.garland.p2.x} ${tier.garland.p2.y}`}
              fill="none" stroke="#b88a2c" strokeWidth=".8" opacity=".6" />
            <path className="ct-garland" d={`M${tier.garland.p0.x} ${tier.garland.p0.y}Q${tier.garland.c.x} ${tier.garland.c.y} ${tier.garland.p2.x} ${tier.garland.p2.y}`}
              fill="none" stroke="#f0cd6a" strokeWidth="2.5" strokeLinecap="round" strokeDasharray=".1 5" />

            {INNER_BAUBLES.filter((b) => b.tier === tier.index).map((b, i) => (
              <Bauble key={`in-${i}`} id={id} x={b.x} y={b.y - b.r - 2} r={b.r} color={BAUBLE_COLORS[(tier.index + i) % 4]} delay={i} />
            ))}
            {CANDY_CANES.filter((c) => c.tier === tier.index).map((c) => <CandyCane key={c.x} x={c.x} y={c.y} />)}

            {tier.lights.map((light) => {
              const n = lightIndex++;
              return (
                <g key={light.key} className={`ct-light ct-c${n % 4}`} style={{ '--d': `${-((n * 0.61) % 2.4).toFixed(2)}s`, '--t': `${(1.8 + (n % 4) * 0.4).toFixed(1)}s` }}>
                  <circle className="ct-halo" cx={light.x} cy={light.y} r="5.6" />
                  <circle className="ct-bulb" cx={light.x} cy={light.y} r="2.5" />
                  <circle cx={light.x - 0.7} cy={light.y - 0.8} r=".8" fill="#fff" opacity=".85" />
                </g>
              );
            })}

            {tier.hanging.map((b, i) => (
              <Bauble key={`h-${i}`} id={id} x={b.x} y={b.y} r={b.r} hang={4} swing={!reduced}
                color={BAUBLE_COLORS[(tier.index * 2 + i) % 4]} delay={tier.index + i * 0.7} />
            ))}
          </g>
        ))}

        {/* Бэлгүүд */}
        <Gift x={48} y={198} w={32} h={21} box="#c2302a" lid="#a3241f" ribbon="#f2c95c" />
        <Gift x={119} y={202} w={34} h={17} box="#2b7a4b" lid="#22663e" ribbon="#e0353f" />
        <Gift x={87} y={207} w={24} h={12} box="#e2b54f" lid="#c99c36" ribbon="#b81f2e" />

        {/* Одон оройн чимэглэл */}
        <g className="ct-topper">
          <circle className="ct-glow" cx="100" cy="14" r="22" fill={`url(#${id}-halo)`} />
          <g className="ct-rays" stroke="#ffe39a" strokeLinecap="round" opacity=".75">
            {!reduced && <animateTransform attributeName="transform" type="rotate" from="0 100 14" to="360 100 14" dur="26s" repeatCount="indefinite" />}
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i * Math.PI) / 4;
              const r1 = 17;
              const r2 = i % 2 ? 22 : 27;
              return <path key={i} d={`M${100 + r1 * Math.cos(a)} ${14 + r1 * Math.sin(a)}L${100 + r2 * Math.cos(a)} ${14 + r2 * Math.sin(a)}`} strokeWidth={i % 2 ? 1 : 1.4} />;
            })}
          </g>
          <path className="ct-star" d={starPath(100, 14, 13, 5.6)} fill={`url(#${id}-star)`} stroke="#b9800f" strokeWidth=".7" strokeLinejoin="round" filter={`url(#${id}-glow)`} />
          <path d={starPath(100, 14, 6, 2.6)} fill="#fffbe6" opacity=".55" />
        </g>

        {burst > 0 && (
          <g key={burst} className="ct-burst">
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i * Math.PI) / 5 - Math.PI / 2;
              const dist = i % 2 ? 22 : 30;
              return <circle key={i} cx="100" cy="14" r={i % 2 ? 1.4 : 2} fill={i % 3 ? '#ffe28a' : '#ff6b6b'}
                style={{ '--dx': `${(Math.cos(a) * dist).toFixed(1)}px`, '--dy': `${(Math.sin(a) * dist).toFixed(1)}px` }} />;
            })}
          </g>
        )}
      </svg>
    </button>
  );
}
