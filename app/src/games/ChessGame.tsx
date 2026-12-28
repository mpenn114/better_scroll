import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Square } from 'chess.js';
import type { ChessPuzzle } from '../lib/types';
import { Shell, type GameProps } from './Shell';
import { useGame } from './useGame';
import { judge, position, uci } from './logic/chess';
import { Piece, PIECE_NAMES } from './pieces';

interface State { ply: number; alt?: string }
const FILES = 'abcdefgh';

export default function ChessGame({ puzzle: p, date, storeKey, onBack }: GameProps<ChessPuzzle>) {
  const g = useGame<State>(storeKey, () => ({ ply: 0 }));
  const { ply, alt } = g.rec.data;
  const game = position(p, ply, alt);
  const me = position(p, 0).turn();
  const { done } = g.rec;
  const [sel, setSel] = useState<Square | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [hint, setHint] = useState<Square | null>(null);
  const [message, setMessage] = useState('');
  const [wrong, setWrong] = useState(false);
  const [revealing, setRevealing] = useState(g.rec.revealed);
  const board = useRef<HTMLDivElement>(null);
  const press = useRef<{ sq: Square; x: number; y: number; was: boolean } | null>(null);

  const myTurn = !done && !revealing && ply % 2 === 0;
  // opponent's reply, and the revealed line
  useEffect(() => {
    if (done || ply >= p.moves.length || (!revealing && ply % 2 === 0)) return;
    const t = setTimeout(() => g.commit({ data: { ply: ply + 1 }, ...(ply + 1 === p.moves.length ? { done: true } : {}) }), revealing ? 700 : 450);
    return () => clearTimeout(t);
  }, [ply, revealing, done]); // eslint-disable-line react-hooks/exhaustive-deps

  const squares: Square[] = Array.from({ length: 64 }, (_, i) => {
    const r = Math.floor(i / 8), c = i % 8;
    return (me === 'w' ? FILES[c] + (8 - r) : FILES[7 - c] + (r + 1)) as Square;
  });
  const targets = sel && myTurn ? game.moves({ square: sel, verbose: true }).map((m) => m.to) : [];
  const last = ply ? uci(alt && ply === p.moves.length ? alt : p.moves[ply - 1]) : p.lastMove ? uci(p.lastMove) : null;

  function play(from: Square, to: Square, promotion = '') {
    const move = from + to + promotion;
    const verdict = judge(p, ply, move);
    setSel(null);
    setHint(null);
    setWrong(verdict === 'wrong');
    if (verdict === 'wrong') { setMessage('Not the move. Try again.'); return; }
    const mated = verdict === 'mate';
    const next = ply + 1;
    setMessage(mated ? 'Checkmate.' : next === p.moves.length ? 'Correct.' : 'Correct. Keep going.');
    g.commit({ data: { ply: next, alt: move !== p.moves[ply] ? move : undefined }, done: mated || next === p.moves.length });
  }
  function attempt(from: Square, to: Square): boolean {
    const legal = game.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return false;
    if (legal[0].promotion) { setPromo({ from, to }); setSel(null); }
    else play(from, to);
    return true;
  }
  const own = (sq: Square) => game.get(sq)?.color === me;
  function tap(sq: Square) {
    if (!myTurn) return;
    if (sel && attempt(sel, sq)) return;
    setSel(own(sq) && sel !== sq ? sq : null);
  }
  const at = (e: PointerEvent) => {
    const r = board.current!.getBoundingClientRect();
    const c = Math.floor(((e.clientX - r.left) / r.width) * 8), row = Math.floor(((e.clientY - r.top) / r.height) * 8);
    return c >= 0 && c < 8 && row >= 0 && row < 8 ? squares[row * 8 + c] : null;
  };
  function down(e: PointerEvent) {
    const sq = at(e);
    if (!sq || !myTurn || !e.isPrimary || e.button !== 0) return;
    if (own(sq)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      press.current = { sq, x: e.clientX, y: e.clientY, was: sel === sq };
      setSel(sq);
      setMessage('');
      setWrong(false);
    } else tap(sq);
  }
  function move(e: PointerEvent) {
    const s = press.current;
    if (s && (drag || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8)) setDrag({ x: e.clientX, y: e.clientY });
  }
  function up(e: PointerEvent) {
    const s = press.current;
    press.current = null;
    setDrag(null);
    if (!s) return;
    const sq = at(e);
    if (sq && sq !== s.sq) attempt(s.sq, sq);
    else if (s.was && !drag) setSel(null);
  }

  const dragged = drag && sel ? game.get(sel) : null;
  const side = me === 'w' ? 'White' : 'Black';
  return (
    <Shell id="chess" date={date} rec={g.rec} time={g.time} onBack={onBack}>
      <p className={`g-status ${wrong ? 'wrong' : ''}`} aria-live="polite">
        <span className="g-side"><Piece type="k" color={me} /></span>
        <strong>{side} to play.</strong> {done ? (g.rec.revealed ? 'This was the line.' : 'Puzzle solved.') : message || 'Find the best move.'}
      </p>
      <div className="g-board g-chessboard" ref={board} role="group" aria-label="Chess board"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; setDrag(null); }}>
        {squares.map((sq, i) => {
          const piece = game.get(sq);
          const dark = (Math.floor(i / 8) + (i % 8)) % 2 === 1;
          const cls = [dark ? 'dk' : 'lt', last && (last.from === sq || last.to === sq) ? 'last' : '', sel === sq ? 'sel' : '', hint === sq ? 'hinted' : '',
            game.inCheck() && piece?.type === 'k' && piece.color === game.turn() ? 'check' : ''].join(' ');
          return (
            <button key={sq} type="button" data-sq={sq} className={`g-cell ${cls}`} onClick={(e) => { if (e.detail === 0) tap(sq); }}
              aria-label={`${sq}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[piece.type]}` : ''}${targets.includes(sq) ? ', legal destination' : ''}`}>
              {piece && !(drag && sel === sq) && <span key={`${piece.color}${piece.type}`} className={`g-man ${last?.to === sq ? 'pop' : ''}`}><Piece type={piece.type} color={piece.color} /></span>}
              {targets.includes(sq) && <span className={piece ? 'g-ring' : 'g-dot'} />}
              {i % 8 === 0 && <span className="g-rank">{sq[1]}</span>}
              {i >= 56 && <span className="g-file">{sq[0]}</span>}
            </button>
          );
        })}
      </div>
      {dragged && <div className="g-ghost" style={{ left: drag!.x, top: drag!.y }}><Piece type={dragged.type} color={dragged.color} /></div>}
      {promo && (
        <div className="g-actions" role="dialog" aria-label="Choose promotion piece">
          {['q', 'r', 'b', 'n'].map((t) => (
            <button key={t} className="g-btn g-promo" aria-label={`Promote to ${PIECE_NAMES[t]}`} onClick={() => { play(promo.from, promo.to, t); setPromo(null); }}>
              <Piece type={t} color={me} />
            </button>
          ))}
          <button className="g-btn g-cancel" onClick={() => setPromo(null)}>Cancel</button>
        </div>
      )}
      {!done && (
        <div className="g-actions">
          <button className="g-btn" disabled={revealing || ply === 0} onClick={() => { setMessage(''); setWrong(false); setSel(null); g.commit({ data: { ply: 0 } }); }}>Reset</button>
          <button className="g-btn" disabled={!myTurn} onClick={() => { setHint(uci(p.moves[ply]).from); setWrong(false); setMessage('Move the outlined piece.'); if (hint === null) g.commit({ hints: g.rec.hints + 1 }); }}>Hint</button>
          <button className="g-btn" disabled={revealing} onClick={() => { setRevealing(true); setSel(null); setHint(null); setWrong(false); setMessage('Showing the solution.'); g.commit({ revealed: true }); }}>Reveal</button>
        </div>
      )}
      <p className="g-credit">Rated {p.rating} · from the lichess open puzzle database</p>
    </Shell>
  );
}
