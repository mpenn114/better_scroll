/** Scoring for Challenge and Code. */
export interface Attempt { tries: number[]; hint?: boolean }

export const RIGHT = 10, SECOND = 5, HINT_COST = 2, TRIES = 2;
export const solvedIt = (a: Attempt | undefined, answer: number) => !!a?.tries.includes(answer);
export const resolved = (a: Attempt | undefined, answer: number) => solvedIt(a, answer) || (a?.tries.length ?? 0) >= TRIES;
export function marks(a: Attempt | undefined, answer: number): number {
  if (!a || !solvedIt(a, answer)) return 0;
  return (a.tries.length === 1 ? RIGHT : SECOND) - (a.hint ? HINT_COST : 0);
}

export interface ChallengeState { at: number; q: (Attempt | undefined)[] }
export const challengeScore = (s: ChallengeState, answers: number[]) => answers.reduce((sum, ans, i) => sum + marks(s.q[i], ans), 0);

export interface CodeState { at: number; picks: (number | null)[] }
export const codeScore = (s: CodeState, answers: number[]) => answers.filter((ans, i) => s.picks[i] === ans).length;
