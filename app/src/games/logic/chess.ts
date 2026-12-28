import { Chess, type Square } from 'chess.js';
import type { ChessPuzzle } from '../../lib/types';

export const uci = (u: string) => ({ from: u.slice(0, 2) as Square, to: u.slice(2, 4) as Square, promotion: u[4] });

/** Position after the puzzle line's first `ply` moves, with any accepted alternative final mate. */
export function position(p: ChessPuzzle, ply: number, alt?: string): Chess {
  const game = new Chess(p.fen);
  for (let i = 0; i < ply; i++) game.move(uci(alt && i === ply - 1 ? alt : p.moves[i]));
  return game;
}
export type Verdict = 'wrong' | 'right' | 'mate';
/** Judge the solver's move at index `ply`. Any immediate checkmate solves the puzzle. */
export function judge(p: ChessPuzzle, ply: number, move: string): Verdict {
  const game = position(p, ply);
  try { game.move(uci(move)); } catch { return 'wrong'; }
  if (game.isCheckmate()) return 'mate';
  return move === p.moves[ply] ? 'right' : 'wrong';
}
