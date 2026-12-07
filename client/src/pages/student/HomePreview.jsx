import ThemeToggle from '../../components/ThemeToggle.jsx';
import FestiveToggle from '../../components/FestiveToggle.jsx';
import HomeHero from './HomeHero.jsx';
import './Home.css';

// DEV-only: оюутны нүүрийг нэвтрэлт, API-гүйгээр жишээ өгөгдлөөр харах.
const SAMPLE_COURSES = [
  { code: 'MATH101', name: 'Математик 1Б', university: 'МУИС', exams: 6 },
  { code: 'PHYS102', name: 'Физик 1', university: 'МУИС', exams: 4 },
  { code: 'CHEM110', name: 'Ерөнхий хими', university: 'МУИС', exams: 3 },
  { code: 'ECON201', name: 'Микро эдийн засаг', university: 'МУИС', exams: 5 },
];

export default function HomePreview() {
  return (
    <div className="app-shell">
      <div className="main-col">
        <main className="content">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end', marginBottom: 6 }}>
            <span className="small faint mono" style={{ marginRight: 'auto' }}>LOCAL PREVIEW · жишээ өгөгдөл</span>
            <FestiveToggle compact />
            <ThemeToggle compact />
          </div>
          <HomeHero />
          <div className="page-title-row home-courses-heading"><h2>Хичээлүүд</h2></div>
          {SAMPLE_COURSES.map((course) => (
            <div className="card clickable" key={course.code}>
              <div className="course-row">
                <span className="course-code mono">{course.code}</span>
                <span style={{ minWidth: 0 }}>
                  <h3 className="course-name" style={{ marginBottom: 4 }}>{course.name}</h3>
                  <span className="small muted mono">{course.university} · {course.exams} шалгалт</span>
                </span>
              </div>
            </div>
          ))}
        </main>
      </div>
    </div>
  );
}
