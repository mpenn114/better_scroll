import { useEffect, useLayoutEffect, useRef } from 'react';
import { CheckIcon, ChevronIcon } from '../components/icons';
import { Page } from '../components/ui';
import { useBack } from '../lib/back';
import { Markdown } from '../lib/Markdown';
import { openInApp } from '../lib/open';
import { get, set, setProgress, useStore } from '../lib/store';
import { countLesson } from '../lib/usage';
import { SpanishScreen } from '../spanish/SpanishScreen';
import { dueWords } from '../spanish/words';
import type { Course, Lesson, LessonBlock } from '../lib/types';

export interface LearnRoute { courseId?: string; lessonId?: string; spanish?: boolean }

export function LearnScreen({ active, route, onRoute }: { active: boolean; route: LearnRoute; onRoute: (r: LearnRoute) => void }) {
  const { courses, progress, lastLesson, spanish } = useStore();
  const list = [...(courses?.courses ?? [])].sort((a, b) => a.order - b.order);
  const course = list.find((c) => c.id === route.courseId);
  const lesson = course?.lessons.find((l) => l.id === route.lessonId);
  useBack(active && (!!course || !!route.spanish), () => onRoute(lesson ? { courseId: course!.id } : {}));
  const due = dueWords(spanish).length;

  const done = (c: Course) => c.lessons.filter((l) => progress[`${c.id}/${l.id}`]?.done).length;
  const [lastCourseId, lastLessonId] = lastLesson.split('/');
  const resume = list.find((c) => c.id === lastCourseId)?.lessons.find((l) => l.id === lastLessonId);

  return (
    <>
      <div className="screen-scroll book">
        <header className="masthead"><div><h1>Learn</h1><p>Short courses, theory first</p></div></header>
        <button className="resume" onClick={() => onRoute({ spanish: true })}>
          <span><span className="eyebrow">Keep it up</span><strong>Español</strong></span>
          <span className="note">{due ? `${due} word${due === 1 ? '' : 's'} due` : 'Articles and words'}</span>
          <ChevronIcon />
        </button>
        {resume && !progress[lastLesson]?.done && (
          <button className="resume" onClick={() => onRoute({ courseId: lastCourseId, lessonId: lastLessonId })}>
            <span><span className="eyebrow">Continue reading</span><strong>{resume.title}</strong></span>
            <ChevronIcon />
          </button>
        )}
        {!courses && <div className="skeleton" role="status" aria-label="Loading courses"><div><i /><i /><i /></div></div>}
        {courses && !list.length && <div className="empty"><h2>No courses yet</h2><p>They arrive with the next data update.</p></div>}
        <ol className="course-list">
          {list.map((c, i) => (
            <li key={c.id}>
              <button onClick={() => onRoute({ courseId: c.id })}>
                <span className="numeral">{i + 1}</span>
                <span className="course-text">
                  <strong>{c.title}</strong>
                  <em>{c.subtitle}</em>
                  {done(c) > 0 && <span className="meter" aria-hidden="true"><i style={{ width: `${(100 * done(c)) / Math.max(1, c.lessons.length)}%` }} /></span>}
                  <small>{done(c)} of {c.lessons.length} lessons</small>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      {route.spanish && <SpanishScreen active={active} onBack={() => onRoute({})} />}
      {course && (
        <Page label="Courses" onBack={() => onRoute({})}>
          <div className="book prose-page">
            <h1>{course.title}</h1>
            <p className="standfirst">{course.subtitle}</p>
            <p className="level">{course.level}</p>
            <Markdown text={course.description} />
            {course.prerequisites.length > 0 && (
              <>
                <h3 className="sect">Before you start</h3>
                <ul className="plain">{course.prerequisites.map((p) => <li key={p}><Markdown text={p} inline /></li>)}</ul>
              </>
            )}
            <h3 className="sect">Contents</h3>
            <ol className="toc">
              {course.lessons.map((l, i) => (
                <li key={l.id}>
                  <button onClick={() => onRoute({ courseId: course.id, lessonId: l.id })}>
                    <span className="numeral">{i + 1}</span>
                    <span><strong><Markdown text={l.title} inline /></strong><small><Markdown text={l.summary} inline /> {l.minutes} min.</small></span>
                    {progress[`${course.id}/${l.id}`]?.done ? <span className="tick" role="img" aria-label="Completed"><CheckIcon /></span> : null}
                  </button>
                </li>
              ))}
            </ol>
            {course.references.length > 0 && (
              <>
                <h3 className="sect">References</h3>
                <ul className="plain refs">
                  {course.references.map((r) => (
                    <li key={r.text}>
                      <Markdown text={r.text} inline />
                      {r.url && <> <button className="link-btn" onClick={() => void openInApp(r.url!, r.text)}>Link</button></>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </Page>
      )}
      {course && lesson && <Reader key={`${course.id}/${lesson.id}`} course={course} lesson={lesson} onRoute={onRoute} />}
    </>
  );
}

function Reader({ course, lesson, onRoute }: { course: Course; lesson: Lesson; onRoute: (r: LearnRoute) => void }) {
  const key = `${course.id}/${lesson.id}`;
  const state = useStore().progress[key];
  const scroller = useRef<HTMLDivElement>(null);
  const position = useRef(get().progress[key]?.scroll ?? 0);
  const save = useRef<ReturnType<typeof setTimeout>>(undefined);
  const index = course.lessons.indexOf(lesson);
  const next = course.lessons[index + 1];

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = position.current;
  }, []);
  useEffect(() => {
    set({ lastLesson: key });
    return () => {
      clearTimeout(save.current);
      setProgress(key, { scroll: position.current });
    };
  }, [key]);

  const complete = () => {
    setProgress(key, { done: true });
    countLesson(key);
  };
  const onScroll = () => {
    position.current = scroller.current!.scrollTop;
    clearTimeout(save.current);
    save.current = setTimeout(() => setProgress(key, { scroll: position.current }), 500);
  };

  let quizNo = 0;
  return (
    <Page label={course.title} onBack={() => onRoute({ courseId: course.id })} scrollRef={scroller} onScroll={onScroll}>
      <article className="book prose-page lesson">
        <p className="eyebrow">Lesson {index + 1} of {course.lessons.length} · {lesson.minutes} min</p>
        <h1><Markdown text={lesson.title} inline /></h1>
        <p className="standfirst"><Markdown text={lesson.summary} inline /></p>
        {lesson.blocks.map((b, i) => {
          if (b.type === 'md') return <Markdown key={i} text={b.text} />;
          if (b.type === 'derivation')
            return (
              <details key={i} className="derivation">
                <summary><span><span className="eyebrow">Derivation</span><Markdown text={b.title} inline /></span></summary>
                <Markdown text={b.text} />
              </details>
            );
          const n = quizNo++;
          return <Quiz key={i} quiz={b} chosen={state?.quiz?.[n]} onChoose={(c) => setProgress(key, { quiz: { ...state?.quiz, [n]: c } })} />;
        })}
        <footer className="lesson-end">
          {state?.done ? (
            <p className="done"><CheckIcon /> Completed</p>
          ) : (
            <button className="btn" onClick={complete}>Mark as complete</button>
          )}
          {next ? (
            <button className="next" onClick={() => { complete(); onRoute({ courseId: course.id, lessonId: next.id }); }}>
              <span><span className="eyebrow">Next lesson</span><strong>{next.title}</strong></span>
              <ChevronIcon />
            </button>
          ) : (
            <p className="standfirst">That is the last lesson in this course.</p>
          )}
        </footer>
      </article>
    </Page>
  );
}

function Quiz({ quiz, chosen, onChoose }: { quiz: Extract<LessonBlock, { type: 'quiz' }>; chosen?: number; onChoose: (i: number) => void }) {
  const answered = chosen !== undefined;
  return (
    <section className="quiz" aria-label="Quiz">
      <p className="eyebrow">Check your understanding</p>
      <Markdown text={quiz.question} />
      <ul>
        {quiz.options.map((o, i) => {
          const mark = !answered ? '' : i === quiz.answer ? 'right' : i === chosen ? 'wrong' : 'other';
          return (
            <li key={i}>
              <button className={mark} disabled={answered} onClick={() => onChoose(i)}>
                <span className="letter">{String.fromCharCode(65 + i)}</span>
                <Markdown text={o} inline />
              </button>
            </li>
          );
        })}
      </ul>
      {answered && (
        <div className="explain" role="status">
          <b className={chosen === quiz.answer ? 'good' : 'bad'}>{chosen === quiz.answer ? 'Correct' : 'Not quite'}</b>
          <Markdown text={quiz.explain} />
        </div>
      )}
    </section>
  );
}
