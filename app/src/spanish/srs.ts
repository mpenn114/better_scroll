/**
 * Spaced repetition: FSRS-4.5 (Ye et al.; the free-spaced-repetition-scheduler project) with its
 * published default weights. A card has a stability S (days until recall falls to 90%) and a
 * difficulty D in [1, 10]. Recall after t days is R = (1 + 19/81 t/S)^-0.5, so for a target of 90%
 * the next interval is S days. A success multiplies S by more the harder the recall was (low R);
 * a lapse replaces it with a much smaller one. "Again" also brings the card back in ten minutes.
 */
export interface Card { s: number; d: number; last: number; due: number; reps: number; lapses: number }
export type Grade = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy

const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const DAY = 86_400_000;
export const AGAIN_MS = 10 * 60_000;
export const MAX_INTERVAL_DAYS = 365;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const retrievability = (days: number, s: number) => (1 + ((19 / 81) * days) / s) ** -0.5;
const firstDifficulty = (g: Grade) => W[4] - (g - 3) * W[5];

export function review(card: Card | undefined, grade: Grade, now: number): Card {
  let s: number;
  let d: number;
  if (!card) {
    s = W[grade - 1];
    d = clamp(firstDifficulty(grade), 1, 10);
  } else {
    const r = retrievability(Math.max(0, now - card.last) / DAY, card.s);
    d = clamp(W[7] * firstDifficulty(3) + (1 - W[7]) * (card.d - W[6] * (grade - 3)), 1, 10);
    s = grade === 1
      ? Math.min(card.s, W[11] * card.d ** -W[12] * ((card.s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r)))
      : card.s * (1 + Math.exp(W[8]) * (11 - card.d) * card.s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1) * (grade === 2 ? W[15] : grade === 4 ? W[16] : 1));
    s = Math.max(0.1, s);
  }
  const due = grade === 1 ? now + AGAIN_MS : now + clamp(Math.round(s), 1, MAX_INTERVAL_DAYS) * DAY;
  return { s, d, last: now, due, reps: (card?.reps ?? 0) + 1, lapses: (card?.lapses ?? 0) + (grade === 1 && card ? 1 : 0) };
}
