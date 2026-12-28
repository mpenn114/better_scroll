import { useMemo, type MouseEvent } from 'react';
import 'katex/dist/katex.min.css';
import { renderMarkdown, renderMathText } from './markdown-render';
import { openInApp } from './open';

function onClick(e: MouseEvent) {
  const a = (e.target as HTMLElement).closest('a');
  if (!a) return;
  e.preventDefault();
  void openInApp(a.getAttribute('href') ?? '', a.textContent ?? '');
}

export function Markdown({ text, inline }: { text: string; inline?: boolean }) {
  const __html = useMemo(() => renderMarkdown(text, inline), [text, inline]);
  const Tag = inline ? 'span' : 'div';
  return <Tag className={inline ? 'md md-inline' : 'md'} onClick={onClick} dangerouslySetInnerHTML={{ __html }} />;
}

export function MathText({ text }: { text: string }) {
  const __html = useMemo(() => renderMathText(text), [text]);
  return <span className="md md-inline" dangerouslySetInnerHTML={{ __html }} />;
}

export default Markdown;
