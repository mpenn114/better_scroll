import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

/** One or two handles on a track. Values stay ordered. */
export function Slider({ min, max, step, values, labels, format, onChange }: {
  min: number; max: number; step: number; values: number[]; labels: string[];
  format: (v: number) => string; onChange: (v: number[]) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const active = useRef<number | null>(null);
  const pct = (v: number) => ((v - min) / (max - min)) * 100;
  const snap = (v: number) => Number(Math.min(max, Math.max(min, min + Math.round((v - min) / step) * step)).toFixed(8));
  function set(i: number, v: number) {
    const next = [...values];
    next[i] = snap(v);
    if (next.length === 2) next[i] = i === 0 ? Math.min(next[0], next[1]) : Math.max(next[0], next[1]);
    onChange(next);
  }
  const value = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    return min + ((e.clientX - r.left) / r.width) * (max - min);
  };
  function down(e: PointerEvent) {
    const v = value(e);
    let i = 0;
    if (values.length === 2 && (Math.abs(v - values[1]) < Math.abs(v - values[0]) || (values[0] === values[1] && v > values[0]))) i = 1;
    active.current = i;
    e.currentTarget.setPointerCapture(e.pointerId);
    set(i, v);
  }
  function key(e: KeyboardEvent, i: number) {
    const d = ({ ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step, PageDown: -10 * step, PageUp: 10 * step, Home: min - max, End: max - min } as Record<string, number>)[e.key];
    if (d === undefined) return;
    e.preventDefault();
    set(i, values[i] + d);
  }
  return (
    <div className="g-slider" onPointerDown={down} onPointerMove={(e) => { if (active.current !== null) set(active.current, value(e)); }}
      onPointerUp={() => (active.current = null)} onPointerCancel={() => (active.current = null)}>
      <div className="g-track" ref={track}>
        <div className="g-range" style={values.length === 2 ? { left: `${pct(values[0])}%`, width: `${pct(values[1]) - pct(values[0])}%` } : { left: 0, width: `${pct(values[0])}%` }} />
        {values.map((v, i) => (
          <div key={i} className="g-handle" role="slider" tabIndex={0} aria-label={labels[i]} aria-valuemin={min} aria-valuemax={max}
            aria-valuenow={v} aria-valuetext={format(v)} style={{ left: `${pct(v)}%` }} onKeyDown={(e) => key(e, i)} />
        ))}
      </div>
      <div className="g-scale"><span>{format(min)}</span><span>{format(max)}</span></div>
    </div>
  );
}
