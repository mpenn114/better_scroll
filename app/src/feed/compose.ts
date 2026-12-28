// Lays out a session: ranked items with a course teaser or game invitation every few cards.
import { INTERLEAVE_EVERY } from '../config';
import type { Courses, FeedItem, GameId } from '../lib/types';

export interface Teaser { key: string; courseId: string; courseTitle: string; lessonId: string; lessonTitle: string; title: string; body: string }
export interface GameStatus { id: GameId; name: string; done: boolean }
export type Entry =
  | { kind: 'item'; item: FeedItem }
  | { kind: 'course'; teaser: Teaser }
  | { kind: 'game'; game: GameStatus };

/** Cards from the next unread lesson of each course, one course after another. */
export function teasers(courses: Courses | null, done: (key: string) => boolean): Teaser[] {
  const perCourse = [...(courses?.courses ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((c) => {
      const lesson = c.lessons.find((l) => !done(`${c.id}/${l.id}`) && l.cards.length);
      return lesson
        ? lesson.cards.map((card, i) => ({
            key: `${c.id}/${lesson.id}/${i}`, courseId: c.id, courseTitle: c.title, lessonId: lesson.id, lessonTitle: lesson.title, ...card,
          }))
        : [];
    });
  const out: Teaser[] = [];
  for (let i = 0; perCourse.some((p) => p[i]); i++) for (const p of perCourse) if (p[i]) out.push(p[i]);
  return out;
}

/** At most `limit` cards in total, interstitials included. */
export function compose(items: FeedItem[], cards: Teaser[], games: GameStatus[], limit: number): Entry[] {
  const extras: Entry[] = [];
  const open = games.filter((g) => !g.done);
  for (let i = 0; i < cards.length || i < open.length; i++) {
    if (cards[i]) extras.push({ kind: 'course', teaser: cards[i] });
    if (open[i]) extras.push({ kind: 'game', game: open[i] });
  }
  const out: Entry[] = [];
  let i = 0;
  while (out.length < limit && i < items.length) {
    if ((out.length + 1) % INTERLEAVE_EVERY === 0 && extras.length) out.push(extras.shift()!);
    else out.push({ kind: 'item', item: items[i++] });
  }
  return out;
}
