// Lays out a session: ranked items with a course teaser or game invitation every few cards.
import { INTERLEAVE_EVERY } from '../config';
import type { Levels } from '../lib/recommender';
import type { Courses, FeedItem, GameId, Topic } from '../lib/types';

export interface Teaser { key: string; courseId: string; courseTitle: string; lessonId: string; lessonTitle: string; title: string; body: string }
export interface GameStatus { id: GameId; name: string; done: boolean }
export type Entry =
  | { kind: 'item'; item: FeedItem }
  | { kind: 'course'; teaser: Teaser }
  | { kind: 'game'; game: GameStatus }
  | { kind: 'review'; due: number }; // Spanish words waiting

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

/**
 * What may be ranked: never a downvoted id (which also covers repeats of it), nothing whose second
 * interest is switched off (Spanish football when football is 'none'), then the topic filter.
 */
export function eligible(items: FeedItem[], hidden: Set<string>, levels: Levels, topic: Topic | null): FeedItem[] {
  return items.filter((i) => !hidden.has(i.id) && !(i.about && levels[i.about] === 'none')
    && (topic ? i.topic === topic : levels[i.topic] !== 'none'));
}

/** At most `limit` cards in total, interstitials included. */
export function compose(items: FeedItem[], cards: Teaser[], games: GameStatus[], limit: number, due = 0): Entry[] {
  const extras: Entry[] = [];
  const open = games.filter((g) => !g.done);
  for (let i = 0; i < cards.length || i < open.length; i++) {
    if (cards[i]) extras.push({ kind: 'course', teaser: cards[i] });
    if (open[i]) extras.push({ kind: 'game', game: open[i] });
  }
  if (due) extras.unshift({ kind: 'review', due });
  const out: Entry[] = [];
  let i = 0;
  while (out.length < limit && i < items.length) {
    if ((out.length + 1) % INTERLEAVE_EVERY === 0 && extras.length) out.push(extras.shift()!);
    else out.push({ kind: 'item', item: items[i++] });
  }
  return out;
}
