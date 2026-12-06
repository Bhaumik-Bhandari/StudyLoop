import { ArrowDown, ArrowRight, CalendarCheck, ChartNoAxesColumn, Clock3, LockKeyhole, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

const books = [
  { title: "Focus", note: "one clear block", tone: "mint" },
  { title: "DBMS", note: "exam notes", tone: "cream" },
  { title: "Recall", note: "bring it back", tone: "persimmon" },
  { title: "Practice", note: "try a problem", tone: "ink" },
  { title: "Mathematics", note: "show your steps", tone: "yellow" },
  { title: "Pause", note: "stretch · water", tone: "mint" },
  { title: "Physics", note: "connect ideas", tone: "persimmon" },
  { title: "Review", note: "what worked?", tone: "cream" },
  { title: "Focus", note: "start again", tone: "ink" },
  { title: "Exam prep", note: "small steps", tone: "yellow" },
  { title: "Notes", note: "keep it simple", tone: "mint" },
  { title: "Learn", note: "one topic", tone: "cream" },
  { title: "Reflect", note: "rate your focus", tone: "persimmon" },
  { title: "Plan", note: "choose next", tone: "ink" },
  { title: "Progress", note: "earned over time", tone: "yellow" },
  { title: "Repeat", note: "your own rhythm", tone: "mint" },
];

const scrollBeats = [
  { label: "01 · SET YOUR DIRECTION", title: "Start with your subjects.", text: "Add the classes you care about and the exam dates you know. StudyLoop uses them to give your next study block a useful place to start." },
  { label: "02 · MAKE SPACE TO FOCUS", title: "Choose a block that fits.", text: "Pick a subject, screen or paper study, and a session length. The optional Chrome extension can block the sites you choose during either session type." },
  { label: "03 · NOTICE WHAT HELPS", title: "Keep the result in view.", text: "Rate your focus after a session and add marks after an exam. Your own study history and results shape the insights." },
  { label: "04 · TURN THE PAGE", title: "Plan the next small step.", text: "The regular 7 or 14 day plan uses transparent local rules. The optional coach can read a timetable and propose adjustments after you choose to share it." },
];

const workflow = [
  { number: "01", title: "Add your classes and subjects", text: "Set your weekly timetable, subjects, semester dates, and any quizzes or assignments you know about." },
  { number: "02", title: "Start a focus session", text: "Choose screen or paper study and a length. Optional site blocking works during either session type." },
  { number: "03", title: "Review what happened", text: "Mark each class present or missed, enter official portal totals if you have them, and keep the estimate private. No location is collected." },
  { number: "04", title: "Adjust your plan", text: "Use a local plan that leaves room for classes and deadlines, or ask the optional coach for a schedule-aware proposal." },
];

const features = [
  { Icon: Clock3, title: "Focus sessions", text: "A simple timer, gentle check-ins, and a short reflection when you finish." },
  { Icon: CalendarCheck, title: "Classes and attendance", text: "Review classes, add quizzes, and see a cautious attendance range based on your own records." },
  { Icon: ChartNoAxesColumn, title: "Study meets results", text: "Keep study time and exam marks together, then look for patterns in your own routine." },
  { Icon: Sparkles, title: "A personal next step", text: "A transparent local study plan uses your exam dates, study gaps, marks, and focus ratings. An optional AI coach can help fit it around classes." },
  { Icon: LockKeyhole, title: "Clear data choices", text: "Your work stays in this browser unless you choose to back up to the MongoDB configured for the local API." },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function SpiralLibrary() {
  const sectionRef = useRef(null);
  const booksRef = useRef([]);
  const progressRef = useRef(null);
  const [activeBeat, setActiveBeat] = useState(0);
  const initialPoseRef = useRef(null);
  if (!initialPoseRef.current) {
    initialPoseRef.current = {
      radius: typeof window === "undefined" ? 160 : clamp(window.innerWidth * 0.18, 100, 210),
      verticalGap: typeof window === "undefined" ? 34 : clamp((window.innerHeight - 160) / (books.length - 1), 25, 39),
    };
  }

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return undefined;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let frame = 0;
    const paint = () => {
      frame = 0;
      const rect = section.getBoundingClientRect();
      const sectionTop = rect.top + window.scrollY;
      const scrollRange = Math.max(1, rect.height - window.innerHeight);
      const progress = clamp((window.scrollY - sectionTop) / scrollRange, 0, 1);
      const step = Math.min(scrollBeats.length - 1, Math.floor(progress * scrollBeats.length));

      if (!reducedMotion.matches) {
        const radius = Math.min(210, Math.max(100, section.clientWidth * 0.18));
        const verticalGap = clamp((window.innerHeight - 160) / (books.length - 1), 25, 39);

        booksRef.current.forEach((book, index) => {
          if (!book) return;
          const angle = index * 54 + progress * 192 + Math.sin(progress * Math.PI * 2 + index * 0.7) * 9 * progress;
          const offset = index - (books.length - 1) / 2;
          const fall = progress * (74 + (index % 4) * 31);
          const tumble = progress * (9 + (index % 3) * 7);
          book.style.transform = `translate3d(-50%, -50%, 0) rotateY(${angle}deg) translateZ(${radius}px) translateY(${offset * verticalGap + fall}px) rotateZ(${tumble}deg)`;
        });

        if (progressRef.current) progressRef.current.style.transform = `scaleX(${Math.max(progress, 0.025)})`;
      }
      setActiveBeat((current) => current === step ? current : step);
    };
    const queuePaint = () => {
      if (!frame) frame = window.requestAnimationFrame(paint);
    };

    paint();
    window.addEventListener("scroll", queuePaint, { passive: true });
    window.addEventListener("resize", queuePaint, { passive: true });
    reducedMotion.addEventListener?.("change", queuePaint);

    return () => {
      window.removeEventListener("scroll", queuePaint);
      window.removeEventListener("resize", queuePaint);
      reducedMotion.removeEventListener?.("change", queuePaint);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const beat = scrollBeats[activeBeat];

  return (
    <section className="welcome-library-section" ref={sectionRef} aria-label="A scroll-through of the StudyLoop workflow">
      <div className="welcome-library-pin">
        <div className="welcome-hero-copy">
          <p className="eyebrow welcome-kicker">A STUDY COMPANION FOR THE LONG GAME</p>
          <h1>Make your next hour <em>count.</em></h1>
          <p className="welcome-lede">StudyLoop connects focused study sessions with exam results, so your next step can come from what actually works for you.</p>
          <div className="welcome-actions">
            <Link className="welcome-primary" to="/login" state={{ fromWelcome: true }}>Sign in or create an account <ArrowRight size={17} /></Link>
            <Link className="welcome-secondary" to="/onboarding">Explore the local demo</Link>
          </div>
          <p className="welcome-account-note">Accounts are for local development. You can explore with sample data without signing in.</p>
        </div>

        <div className="library-art" aria-hidden="true">
          <div className="library-halo library-halo-one" />
          <div className="library-halo library-halo-two" />
          <div className="library-spine-light" />
          <div className="library-books">
            {books.map((book, index) => {
              const verticalOffset = index - (books.length - 1) / 2;
              return (
                <div
                  className="library-book"
                  data-tone={book.tone}
                  key={`${book.title}-${index}`}
                  ref={(element) => { booksRef.current[index] = element; }}
                  style={{ transform: `translate3d(-50%, -50%, 0) rotateY(${index * 54}deg) translateZ(${initialPoseRef.current.radius}px) translateY(${verticalOffset * initialPoseRef.current.verticalGap}px)` }}
                >
                  <div className="book-back" />
                  <div className="book-spine"><span>{book.title}</span></div>
                  <div className="book-pages" />
                  <div className="book-cover">
                    <span className="book-imprint">STUDYLOOP · FIELD NOTES</span>
                    <strong>{book.title}</strong>
                    <span className="book-subtitle">{book.note}</span>
                    <i className="book-sun" />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="library-plinth"><span>FOCUS</span><i /><span>REFLECT</span><i /><span>REPEAT</span></div>
        </div>

        <div className="welcome-step-card" aria-live="off">
          <p className="eyebrow">{beat.label}</p>
          <h2>{beat.title}</h2>
          <p>{beat.text}</p>
          <div className="library-progress" aria-hidden="true"><span ref={progressRef} /></div>
        </div>

        <div className="welcome-scroll-cue"><span>Scroll to watch the books fall</span><ArrowDown size={15} /></div>
        <p className="library-caption" aria-hidden="true">A little progress, stacked one session at a time.</p>
      </div>
    </section>
  );
}

export default function WelcomePage() {
  return (
    <main className="welcome-page">
      <SpiralLibrary />

      <section className="welcome-how" id="how-it-works">
        <header className="welcome-section-heading">
          <p className="eyebrow">WHAT IT DOES · HOW IT WORKS</p>
          <h2>One loop. Four useful moves.</h2>
          <p>Start with a real subject, make time to focus, then use your own study and results to choose what comes next.</p>
        </header>
        <ol className="workflow-steps">
          {workflow.map((step) => (
            <li key={step.number}>
              <span className="workflow-number">{step.number}</span>
              <div><h3>{step.title}</h3><p>{step.text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="welcome-features" aria-labelledby="welcome-features-title">
        <header className="welcome-section-heading">
          <p className="eyebrow">BUILT AROUND YOUR ROUTINE</p>
          <h2 id="welcome-features-title">Small tools for steady progress.</h2>
        </header>
        <div className="welcome-feature-grid">
          {features.map(({ Icon, title, text }) => (
            <article className="welcome-feature" key={title}>
              <span><Icon size={18} strokeWidth={1.7} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="welcome-final-cta">
        <div><p className="eyebrow">READY WHEN YOU ARE</p><h2>Turn intention into one focused block.</h2><p>Begin with your subjects, choose one next step, and keep building your own study rhythm.</p></div>
        <div className="welcome-actions">
          <Link className="welcome-primary" to="/login" state={{ fromWelcome: true }}>Continue to StudyLoop <ArrowRight size={17} /></Link>
          <Link className="welcome-secondary" to="/onboarding">Use the local demo</Link>
        </div>
      </section>

      <footer className="welcome-footer"><span>StudyLoop</span><p>Your study data stays in this browser unless you choose a local server backup.</p><Link to="/login" state={{ fromWelcome: true }}>Sign in</Link></footer>
    </main>
  );
}
