import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

/** Square board with tap, drag (interpolated between pointer events) and keyboard support. */
export function Grid({ n, label, cellLabel, cellClass, renderCell, under, over, onDown, onEnter, onUp, onKeyCell }: {
  n: number; label: string;
  cellLabel: (i: number) => string;
  cellClass?: (i: number) => string;
  renderCell: (i: number) => ReactNode;
  under?: ReactNode; over?: ReactNode;
  onDown: (i: number) => void;
  onEnter?: (i: number) => void;
  onUp?: () => void;
  onKeyCell?: (i: number, key: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cell: number } | null>(null);

  function cellAt(x: number, y: number, margin: number): number | null {
    const el = box.current!;
    const r = el.getBoundingClientRect();
    const fx = ((x - r.left - el.clientLeft) / el.clientWidth) * n, fy = ((y - r.top - el.clientTop) / el.clientHeight) * n;
    if (fx < 0 || fy < 0 || fx >= n || fy >= n) return null;
    // ignore cell edges while dragging, so corners are not clipped
    if (Math.abs((fx % 1) - 0.5) > 0.5 - margin || Math.abs((fy % 1) - 0.5) > 0.5 - margin) return null;
    return Math.floor(fy) * n + Math.floor(fx);
  }
  function down(e: PointerEvent) {
    const cell = cellAt(e.clientX, e.clientY, 0);
    if (cell === null || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, cell };
    onDown(cell);
  }
  function move(e: PointerEvent) {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    const size = box.current!.clientWidth / n;
    const steps = Math.max(1, Math.ceil(Math.hypot(e.clientX - d.x, e.clientY - d.y) / (size / 5)));
    for (let s = 1; s <= steps; s++) {
      const cell = cellAt(d.x + ((e.clientX - d.x) * s) / steps, d.y + ((e.clientY - d.y) * s) / steps, 0.12);
      if (cell !== null && cell !== d.cell) { d.cell = cell; onEnter?.(cell); }
    }
    d.x = e.clientX;
    d.y = e.clientY;
  }
  function up() {
    if (!drag.current) return;
    drag.current = null;
    onUp?.();
  }
  function key(e: KeyboardEvent, i: number) {
    const delta = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n } as Record<string, number>)[e.key];
    if (delta !== undefined) {
      e.preventDefault();
      box.current!.querySelectorAll('button')[i + delta]?.focus();
    } else onKeyCell?.(i, e.key);
  }
  return (
    <div className="g-board" ref={box} role="group" aria-label={label} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${n}, minmax(0, 1fr))` }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {under}
      {Array.from({ length: n * n }, (_, i) => (
        <button key={i} type="button" className={`g-cell ${cellClass?.(i) ?? ''}`} aria-label={cellLabel(i)}
          style={{ gridColumn: (i % n) + 1, gridRow: Math.floor(i / n) + 1 }}
          onKeyDown={(e) => key(e, i)}
          onClick={(e) => { if (e.detail === 0) { onDown(i); onUp?.(); } }}>
          {renderCell(i)}
        </button>
      ))}
      {over}
    </div>
  );
}
export const where = (i: number, n: number) => `row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`;
