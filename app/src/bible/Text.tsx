// Typesetting of one chapter.
import { Fragment, memo, type ReactNode } from 'react';
import { HEADINGS, type Chapter } from './model';
import { Icon } from './icons';

/** The divine name is set in small capitals, as printed Bibles do. */
function divine(text: string): ReactNode {
  const parts = text.split(/\b(LORD|GOD)\b/);
  return parts.length === 1 ? text : parts.map((p, i) => (i % 2 ? <span key={i} className="bb-lord">{p[0] + p.slice(1).toLowerCase()}</span> : p));
}

export interface TextProps {
  chapter: Chapter;
  number: number;
  numbers: boolean;
  selected: number[];
  highlighted: Set<number>;
  marked: Set<number>;
  ribbon: number | null;
  flash: number | null;
  onVerse: (v: number) => void;
}

export const Text = memo(function Text(p: TextProps) {
  let verse = 0;
  const started = new Set<number>();
  const firstText = p.chapter.findIndex(([t]) => !HEADINGS.has(t) && t !== 'b');
  const drop = ['p', 'm'].includes(p.chapter[firstText]?.[0] ?? '');
  const numeral = <span className={drop ? 'bb-num bb-num-drop' : 'bb-num'} aria-hidden="true">{p.number}</span>;

  return (
    <div className="bb-text">
      {/* A standalone numeral opens the chapter, above any headings or psalm title. */}
      {!drop && numeral}
      {p.chapter.map(([type, ...segs], i) => {
        if (type === 'b') return <div key={i} className="bb-b" />;
        if (HEADINGS.has(type)) {
          const Tag = type === 's' || type === 'ms' ? 'h2' : 'h3';
          return <Tag key={i} className={`bb-h-${type}`}>{divine(segs.join(' '))}</Tag>;
        }
        return (
          <p key={i} className={`bb-${type}`}>
              {drop && i === firstText && numeral}
              {segs.map((s, j) => {
                const start = typeof s !== 'string';
                if (start) verse = s[0];
                const v = verse;
                const text = start ? s[1] : s;
                const first = start && !started.has(v);
                if (first) started.add(v);
                if (!v) return <Fragment key={j}>{divine(text)} </Fragment>;
                const cls = ['bb-v', p.selected.includes(v) && 'bb-sel', p.highlighted.has(v) && 'bb-hl', p.flash === v && 'bb-flash']
                  .filter(Boolean).join(' ');
                return (
                  <Fragment key={j}>
                    <span
                      className={cls}
                      data-v={v}
                      data-start={first || undefined}
                      onClick={() => p.onVerse(v)}
                      {...(first && { role: 'button', tabIndex: 0, 'aria-pressed': p.selected.includes(v), onKeyDown: (e) => {
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onVerse(v); }
                      } })}
                    >
                      {first && p.ribbon === v && <span className="bb-mark" role="img" aria-label="Your ribbon"><Icon name="ribbon" filled /></span>}
                      {first && p.marked.has(v) && p.ribbon !== v && <span className="bb-mark" role="img" aria-label="Bookmarked"><Icon name="ribbon" /></span>}
                      {first && (p.numbers && !(v === 1 && i === firstText)
                        ? <sup className="bb-vn">{v}</sup>
                        : <span className="bb-sr">{v} </span>)}
                      {divine(text)}
                    </span>{' '}
                  </Fragment>
                );
              })}
          </p>
        );
      })}
    </div>
  );
});
