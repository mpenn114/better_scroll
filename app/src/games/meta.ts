import type { GameId } from '../lib/types';

export const GAMES: { id: GameId; name: string; rule: string; help: string[] }[] = [
  { id: 'challenge', name: 'Challenge', rule: 'Three maths problems, each harder than the last.', help: [
    'Three problems in the style of a school maths challenge. No calculator needed.',
    'Choose an answer, or type a whole number, then check it. You get two tries at each.',
    'Right first time is worth 10 marks, right second time 5. A hint costs 2 marks. The most is 30.'] },
  { id: 'code', name: 'Code', rule: 'Two short Python puzzles.', help: [
    'Two rounds: say what the code prints, find the wrong line, fill the blank or judge the running time.',
    'For a bug, tap the line you think is wrong, then submit.',
    'One attempt per round. The explanation follows your answer.'] },
  { id: 'target', name: 'Target', rule: 'Combine six numbers to hit the target.', help: [
    'Tap a number, an operation, then a second number. The result becomes a new number.',
    'Each of the six may be used once, and you need not use them all. Every step must give a positive whole number.',
    'The target can always be made exactly. If you are stuck, settle for your closest and see a solution; that does not count towards your streak.'] },
  { id: 'lineup', name: 'Team Sheet', rule: 'Name one side from a big match: starters and substitutes.', help: [
    'Type any player from the named side. A surname is usually enough and small typos are forgiven.',
    'Tap a shirt for hints, in order: nationality, career, initials, then the name.',
    'Each player is worth 10, or 7, 5 and 2 after one, two and three hints; 0 if revealed. Your score is the percentage of the maximum.',
    'Wrong guesses cost nothing. Giving up reveals everyone and does not count towards your streak.'] },
  { id: 'chess', name: 'Chess tactic', rule: 'Find the best line. Your side moves first.', help: [
    'You play the side at the bottom of the board. Find the best move; the reply is played for you.',
    'Tap a piece then its destination, or drag it. A wrong move can be retried.',
    'Any move that gives mate on the final turn counts.'] },
  { id: 'posterior', name: 'Posterior', rule: 'Judge the Bayesian update by eye, then see the exact answer.', help: [
    'Three rounds. Read the model and the data, then give a central 80% credible interval or a probability.',
    'Intervals are scored by the expected interval score under the exact posterior: 100 for the exact interval, 0 at twice the best possible loss.',
    'Probabilities are scored quadratically: 100 × (1 − 4 × error²), floored at 0.'] },
];

export const gamesFor = (day: object) => GAMES.filter((g) => g.id in day); // older files may lack a game
