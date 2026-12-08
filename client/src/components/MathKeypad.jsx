import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './MathKeypad.css';

// Photomath маягийн томьёоны гар — MathLive <math-field>-д команд илгээдэг цэвэр
// React бүрэлдэхүүн. MathLive-ийн өөрийн virtual keyboard-ийг (Shadow DOM)
// ашиглахгүй тул дизайныг бүрэн удирдана.
//
// Бүтэц: 1) үйлдлийн мөр  abc · ⟲ · ← · → · ↵ · ⌫
//        2) 4 ангиллын pill tab
//        3) 6 баганат тор: зүүн 2 = ангиллын товч, дунд 3 = цифр, баруун 1 = үйлдэл
// Улаан цэгтэй товчийг удаан дарж (эсвэл баруун товшиж) нэмэлт хувилбар сонгоно.

const Box = ({ small }) => <span className={'mk-box' + (small ? ' mk-box--sm' : '')} aria-hidden="true" />;
const Frac = () => <span className="mk-frac" aria-hidden="true"><Box small /><i /><Box small /></span>;
const Pow = ({ exp = '2' }) => <span className="mk-pow" aria-hidden="true"><Box /><sup>{exp === 'box' ? <Box small /> : exp}</sup></span>;
const Sqrt = ({ n }) => <span className="mk-sqrt" aria-hidden="true">{n && <sup>n</sup>}<span className="mk-rad">√</span><span className="mk-rad-body"><Box small /></span></span>;
const Paren = ({ open = '(', close = ')' }) => <span className="mk-paren" aria-hidden="true">{open}<Box small />{close}</span>;
const Sub = ({ base }) => <span className="mk-pow" aria-hidden="true">{base}<sub><Box small /></sub></span>;

// k(latex, label, aria, variants)
const k = (latex, label, aria, variants) => ({ latex, label: label ?? latex, aria: aria ?? (typeof label === 'string' ? label : latex), variants });
const v = (latex, label, aria) => ({ latex, label: label ?? latex, aria: aria ?? (typeof label === 'string' ? label : latex) });

const TABS = [
  { id: 'basic', label: ['+ −', '× ÷'], aria: 'Үндсэн үйлдэл' },
  { id: 'func', label: ['f(x)  e', 'log  ln'], aria: 'Функц, логарифм' },
  { id: 'trig', label: ['sin cos', 'tan cot'], aria: 'Тригонометр' },
  { id: 'calc', label: ['lim  dx', '∫ Σ ∞'], aria: 'Хязгаар, интеграл' },
];

const CONTEXT = {
  basic: [
    [k('\\left(#?\\right)', <Paren />, 'Хаалт', [v('\\left[#?\\right]', <Paren open="[" close="]" />, 'Дөрвөлжин хаалт'), v('\\left\\lbrace#?\\right\\rbrace', <Paren open="{" close="}" />, 'Гоё хаалт'), v('\\left|#?\\right|', <Paren open="|" close="|" />, 'Модуль')]),
      k('>', '>', 'Их', [v('<', '<', 'Бага'), v('\\geq', '≥', 'Их буюу тэнцүү'), v('\\leq', '≤', 'Бага буюу тэнцүү'), v('\\neq', '≠', 'Тэнцүү биш'), v('\\approx', '≈', 'Ойролцоо')])],
    [k('\\frac{#@}{#?}', <Frac />, 'Бутархай', [v('#?\\frac{#?}{#?}', <span className="mk-inline"><Box /><Frac /></span>, 'Холимог бутархай')]),
      k('\\sqrt{#@}', <Sqrt />, 'Квадрат язгуур', [v('\\sqrt[#?]{#@}', <Sqrt n />, 'n зэргийн язгуур'), v('\\sqrt[3]{#@}', '∛', 'Куб язгуур')])],
    [k('#@^{2}', <Pow />, 'Квадрат', [v('#@^{#?}', <Pow exp="box" />, 'Зэрэг'), v('#@^{3}', <Pow exp="3" />, 'Куб'), v('#@^{-1}', <Pow exp="−1" />, 'Урвуу'), v('#@_{#?}', <Sub base={<Box />} />, 'Доод индекс')]),
      k('x', <em className="mk-var">x</em>, 'x', [v('y', <em className="mk-var">y</em>), v('z', <em className="mk-var">z</em>), v('a', <em className="mk-var">a</em>), v('b', <em className="mk-var">b</em>), v('n', <em className="mk-var">n</em>), v('t', <em className="mk-var">t</em>)])],
    [k('\\pi', 'π', 'Пи', [v('e', <em className="mk-var">e</em>, 'e тоо'), v('\\infty', '∞', 'Хязгааргүй'), v('\\theta', 'θ', 'Тета'), v('\\alpha', 'α'), v('\\beta', 'β')]),
      k('\\%', '%', 'Хувь', [v('^{\\circ}', '°', 'Градус'), v('!', '!', 'Факториал'), v('\\pm', '±', 'Нэмэх хасах')])],
  ],
  func: [
    [k('f\\left(#?\\right)', <span className="mk-fn"><em>f</em>(<Box small />)</span>, 'f(x) функц', [v('g\\left(#?\\right)', <span className="mk-fn"><em>g</em>(<Box small />)</span>, 'g(x) функц'), v("f'\\left(#?\\right)", <span className="mk-fn"><em>f</em>′(<Box small />)</span>, 'Уламжлал')]),
      k('e', <em className="mk-var">e</em>, 'e тоо', [v('e^{#?}', <span className="mk-pow"><em>e</em><sup><Box small /></sup></span>, 'e-ийн зэрэг')])],
    [k('\\log_{#?}\\left(#@\\right)', <Sub base="log" />, 'Логарифм', [v('\\lg', 'lg', 'Аравтын логарифм'), v('\\log', 'log', 'log')]),
      k('\\ln\\left(#?\\right)', 'ln', 'Натурал логарифм')],
    [k('#@^{#?}', <Pow exp="box" />, 'Зэрэг', [v('#@_{#?}', <Sub base={<Box />} />, 'Доод индекс')]),
      k('\\sqrt[#?]{#@}', <Sqrt n />, 'n зэргийн язгуур')],
    [k('\\left|#?\\right|', <Paren open="|" close="|" />, 'Модуль'),
      k('!', 'n!', 'Факториал', [v('\\binom{#?}{#?}', <span className="mk-paren">(<span className="mk-frac mk-frac--bare"><Box small /><Box small /></span>)</span>, 'Хослол')])],
  ],
  trig: [
    [k('\\sin\\left(#?\\right)', 'sin', 'Синус', [v('\\arcsin\\left(#?\\right)', 'arcsin')]),
      k('\\cos\\left(#?\\right)', 'cos', 'Косинус', [v('\\arccos\\left(#?\\right)', 'arccos')])],
    [k('\\tan\\left(#?\\right)', 'tan', 'Тангенс', [v('\\arctan\\left(#?\\right)', 'arctan')]),
      k('\\cot\\left(#?\\right)', 'cot', 'Котангенс', [v('\\operatorname{arccot}\\left(#?\\right)', 'arccot')])],
    [k('^{\\circ}', '°', 'Градус'),
      k('\\theta', 'θ', 'Тета', [v('\\alpha', 'α'), v('\\beta', 'β'), v('\\varphi', 'φ'), v('\\gamma', 'γ')])],
    [k('\\pi', 'π', 'Пи'),
      k('\\frac{\\pi}{#?}', <span className="mk-frac"><span>π</span><i /><Box small /></span>, 'Пи бутархай')],
  ],
  calc: [
    [k('\\lim_{#?\\to#?}', 'lim', 'Хязгаар', [v('\\lim_{x\\to\\infty}', <span className="mk-lim">lim<small>x→∞</small></span>, 'x хязгааргүйд тэмүүлэх'), v('\\lim_{x\\to0}', <span className="mk-lim">lim<small>x→0</small></span>, 'x тэг рүү тэмүүлэх')]),
      k('\\mathrm{d}x', <span><em>dx</em></span>, 'dx', [v('\\mathrm{d}y', 'dy'), v('\\mathrm{d}t', 'dt')])],
    [k('\\int', '∫', 'Интеграл', [v('\\int_{#?}^{#?}', <span className="mk-int">∫<sup><Box small /></sup><sub><Box small /></sub></span>, 'Тодорхой интеграл')]),
      k('\\sum_{#?}^{#?}', 'Σ', 'Нийлбэр', [v('\\prod_{#?}^{#?}', 'Π', 'Үржвэр')])],
    [k('\\infty', '∞', 'Хязгааргүй'),
      k('\\frac{\\mathrm{d}}{\\mathrm{d}x}', <span className="mk-frac"><em>d</em><i /><em>dx</em></span>, 'Уламжлал', [v("#@'", <span><Box />′</span>, 'Штрих')])],
    [k('\\to', '→', 'Тэмүүлэх'),
      k("'", '′', 'Штрих')],
  ],
};

const DIGITS = [
  [k('7', '7'), k('8', '8'), k('9', '9'), k('\\div', '÷', 'Хуваах')],
  [k('4', '4'), k('5', '5'), k('6', '6'), k('\\times', '×', 'Үржих', [v('\\cdot', '·', 'Цэг үржвэр')])],
  [k('1', '1'), k('2', '2'), k('3', '3'), k('-', '−', 'Хасах')],
  [k('0', '0'), k('{,}', ',', 'Таслал', [v('.', '.', 'Цэг')]), k('=', '=', 'Тэнцүү'), k('+', '+', 'Нэмэх')],
];

const LONG_PRESS_MS = 380;

function KeyButton({ def, className, onInsert, popover, setPopover }) {
  const timer = useRef(null);
  const longPressed = useRef(false);
  const ref = useRef(null);
  const hasVariants = !!def.variants?.length;
  const open = popover?.def === def;

  const openVariants = () => { longPressed.current = true; setPopover({ def, rect: ref.current.getBoundingClientRect() }); };
  const clear = () => { clearTimeout(timer.current); timer.current = null; };

  return <button
    ref={ref}
    type="button"
    className={'mk-key ' + (className || '') + (hasVariants ? ' has-variants' : '') + (open ? ' is-open' : '')}
    aria-label={def.aria}
    aria-haspopup={hasVariants ? 'true' : undefined}
    onPointerDown={(event) => {
      event.preventDefault(); // math-field-ийн фокусыг хадгална
      longPressed.current = false;
      if (hasVariants) timer.current = setTimeout(openVariants, LONG_PRESS_MS);
    }}
    onPointerUp={clear}
    onPointerLeave={clear}
    onPointerCancel={clear}
    onContextMenu={(event) => { event.preventDefault(); if (hasVariants) openVariants(); }}
    onClick={() => {
      if (longPressed.current) { longPressed.current = false; return; }
      onInsert(def.latex);
    }}
  >{def.label}</button>;
}

function ActionIcon({ name }) {
  const p = {
    undo: <><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4v4.5h4.5" /><path d="M12 8v4.2l2.8 1.8" /></>,
    left: <path d="M19 12H5m6-6-6 6 6 6" />,
    right: <path d="M5 12h14m-6-6 6 6-6 6" />,
    enter: <><path d="M19 5v7a3 3 0 0 1-3 3H6" /><path d="m10 11-4 4 4 4" /></>,
    back: <><path d="M9 5h11v14H9l-6-7 6-7Z" /><path d="m12.5 9.5 5 5m0-5-5 5" /></>,
  }[name];
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p}</svg>;
}

export default function MathKeypad({ fieldRef, onAbc, onClose, floating }) {
  const [tab, setTab] = useState('basic');
  const [popover, setPopover] = useState(null);
  const repeat = useRef(null);
  const rootRef = useRef(null);

  const field = () => fieldRef.current;
  const run = (command) => {
    const mf = field();
    if (!mf) return;
    if (!mf.hasFocus?.()) mf.focus();
    mf.executeCommand(command);
  };
  const insert = (latex) => {
    setPopover(null);
    run(['insert', latex, { focus: true, scrollIntoView: true, selectionMode: latex.includes('#?') ? 'placeholder' : 'after' }]);
  };

  // ⌫ удаан дарахад давтан устгана
  const startRepeat = () => {
    run('deleteBackward');
    clearTimeout(repeat.current);
    repeat.current = setTimeout(function tick() { run('deleteBackward'); repeat.current = setTimeout(tick, 70); }, 420);
  };
  const stopRepeat = () => { clearTimeout(repeat.current); repeat.current = null; };
  useEffect(() => stopRepeat, []);

  // Popover-ийн гадна дарахад хаах
  useEffect(() => {
    if (!popover) return undefined;
    const close = (event) => { if (!event.target.closest?.('.mk-popover')) setPopover(null); };
    const esc = (event) => { if (event.key === 'Escape') setPopover(null); };
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close, true); document.removeEventListener('keydown', esc); };
  }, [popover]);

  const keep = (event) => event.preventDefault();
  const action = (label, icon, onClick, extra = {}) => <button type="button" className="mk-act" aria-label={label} title={label} onPointerDown={keep} onClick={onClick} {...extra}>{icon}</button>;

  const rows = CONTEXT[tab];
  const rootRect = popover && rootRef.current?.getBoundingClientRect();

  const keypad = <div ref={rootRef} className={'mk' + (floating ? ' mk--floating' : '')} role="group" aria-label="Томьёоны гар">
    <div className="mk-actions">
      <button type="button" className="mk-act mk-act--abc" aria-label="Энгийн гар руу шилжих" title="Энгийн гар (abc)" onPointerDown={keep} onClick={onAbc}>abc</button>
      {action('Буцаах', <ActionIcon name="undo" />, () => run('undo'))}
      {action('Зүүн тийш', <ActionIcon name="left" />, () => run('moveToPreviousChar'))}
      {action('Баруун тийш', <ActionIcon name="right" />, () => run('moveToNextChar'))}
      {action('Гар хаах', <ActionIcon name="enter" />, onClose)}
      <button type="button" className="mk-act" aria-label="Устгах" title="Устгах"
        onPointerDown={(event) => { event.preventDefault(); startRepeat(); }}
        onPointerUp={stopRepeat} onPointerLeave={stopRepeat} onPointerCancel={stopRepeat}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); run('deleteBackward'); } }}
      ><ActionIcon name="back" /></button>
    </div>

    <div className="mk-tabs" role="tablist" aria-label="Тэмдэгтийн ангилал">
      {TABS.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} aria-label={item.aria}
        className={'mk-tab' + (tab === item.id ? ' is-active' : '')} onPointerDown={keep} onClick={() => { setTab(item.id); setPopover(null); }}>
        <span>{item.label[0]}</span><span>{item.label[1]}</span>
      </button>)}
    </div>

    <div className="mk-grid" role="tabpanel">
      {rows.map((row, r) => <div className="mk-row" key={tab + r}>
        {row.map((def, c) => <KeyButton key={c} def={def} className="mk-key--ctx" onInsert={insert} popover={popover} setPopover={setPopover} />)}
        {DIGITS[r].map((def, c) => <KeyButton key={'d' + c} def={def} className={c < 3 ? 'mk-key--digit' : 'mk-key--op'} onInsert={insert} popover={popover} setPopover={setPopover} />)}
      </div>)}
    </div>

    {popover && rootRect && <div className="mk-popover" role="menu" aria-label="Нэмэлт хувилбар"
      style={{
        left: Math.max(6, Math.min(popover.rect.left - rootRect.left, rootRect.width - Math.min(rootRect.width - 12, (popover.def.variants.length + 1) * 52) - 6)),
        top: popover.rect.top - rootRect.top - 58,
      }}>
      {[{ latex: popover.def.latex, label: popover.def.label, aria: popover.def.aria }, ...popover.def.variants].map((item, i) =>
        <button key={i} type="button" role="menuitem" className="mk-pop-key" aria-label={item.aria} onPointerDown={keep} onClick={() => insert(item.latex)}>{item.label}</button>)}
    </div>}
  </div>;
  // Утсан дээр: transform-той эцэг элемент fixed байрлалыг эвдэхгүйн тулд body руу гаргана
  return floating ? createPortal(keypad, document.body) : keypad;
}
