import ChristmasTree from '../../components/ChristmasTree.jsx';
import { useFestiveActive } from '../../festive.js';

// Оюутны нүүрний толгой хэсэг. Баярын горимд гацуур мод нэмэгдэнэ.
export default function HomeHero() {
  const festive = useFestiveActive();
  return (
    <div className={`hero${festive ? ' hero--festive' : ''}`}>
      {/* DOM-д эхэнд: mobile дээр float болж гарчиг түүнийг тойрно; desktop дээр grid баруун багана */}
      {festive && <div className="hero-tree"><ChristmasTree /></div>}
      <div className="hero-kicker-row">
        <div className="kicker mono">Улирлын · Явцын шалгалт</div>
      </div>
      <h1 className="hero-title">
        Монгол Улсын Их Сургуулийн шалгалтад&nbsp;бэлтгэж буй <em>оюутнуудад зориулав</em>
      </h1>
      <p className="hero-sub muted">
        Бодит шалгалтын асуултууд, иж бүрэн шийдэл, дасгал тест — нэг дор.
      </p>
    </div>
  );
}
