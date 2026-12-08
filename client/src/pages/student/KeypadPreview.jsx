import { useRef } from 'react';
import 'mathlive';
import MathKeypad from '../../components/MathKeypad.jsx';
import './Study.css';

// DEV-only: томьёоны гарыг шууд харах
export default function KeypadPreview() {
  const ref = useRef(null);
  const floating = new URLSearchParams(location.search).has('floating');
  return <div className="sl-page" style={{ maxWidth: 520, margin: '24px auto', padding: '0 12px' }}>
    <div className="sl-answer-head"><label className="sl-answer-label">Таны бодолт / хариулт</label>
      <div className="sl-mode-switch"><button className="is-active"><span>∑</span>Томьёо</button><button><span>Aa</span>Текст</button></div></div>
    <math-field ref={ref} math-virtual-keyboard-policy="manual" />
    <MathKeypad fieldRef={ref} floating={floating} onAbc={() => {}} onClose={() => {}} />
  </div>;
}
