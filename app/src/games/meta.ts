import type { GameId } from '../lib/types';

export const GAMES: { id: GameId; name: string; rule: string; help: string[] }[] = [
  { id: 'crowns', name: 'Crowns', rule: 'One crown in every row, column and region, none touching.', help: [
    'Place one crown in every row, every column and every outlined region.',
    'Crowns may not touch, not even diagonally.',
    'Tap a square to cycle: empty, cross, crown. Drag to cross out several squares; drag from a cross to clear them.',
    'Auto-cross shows the squares ruled out by your crowns.'] },
  { id: 'duo', name: 'Duo', rule: 'Circles and triangles, three of each in every line.', help: [
    'Every row and column holds three circles and three triangles.',
    'No three of the same shape may sit in a row, across or down.',
    'Squares joined by = match; squares joined by × differ.',
    'Tap to cycle: empty, circle, triangle. Printed shapes are fixed.'] },
  { id: 'trail', name: 'Trail', rule: 'One path through every square, taking the numbers in order.', help: [
    'Draw a single path from 1 to the highest number, visiting every square once.',
    'Pass the numbers in order. The path cannot cross a thick wall.',
    'Drag from 1; drag back to undo. Tap a neighbouring square to extend, or a square on the path to cut back to it.'] },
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
