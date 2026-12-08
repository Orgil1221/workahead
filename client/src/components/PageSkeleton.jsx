// Контентын хэлбэрийг дуурайсан ачааллын дэлгэц (CSS: styles/theme.css → .sk*)
export default function PageSkeleton({ cards = 4, label = 'Ачаалж байна…' }) {
  return <div className="sk-page" role="status" aria-live="polite" aria-busy="true">
    <span className="sr-only">{label}</span>
    <div className="sk sk-eyebrow" />
    <div className="sk sk-title" />
    <div className="sk sk-line" style={{ width: 'min(560px, 92%)' }} />
    <div className="sk sk-line" style={{ width: 'min(380px, 64%)' }} />
    <div className="sk-grid">
      {Array.from({ length: cards }, (_, i) => <div className="sk-card" key={i}>
        <div className="sk sk-chip" />
        <div className="sk sk-line" style={{ width: '70%', height: 16 }} />
        <div className="sk sk-line" style={{ width: '45%' }} />
      </div>)}
    </div>
  </div>;
}
