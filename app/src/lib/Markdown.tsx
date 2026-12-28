import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import 'katex/dist/katex.min.css';
import { openInApp } from './open';

function onClick(e: MouseEvent) {
  const a = (e.target as HTMLElement).closest('a');
  if (!a) return;
  e.preventDefault();
  void openInApp(a.getAttribute('href') ?? '', a.textContent ?? '');
}

// marked and KaTeX are a separate chunk, fetched the first time something needs them.
type Renderer = typeof import('./markdown-render');
let renderer: Renderer | null = null;
let pending: Promise<Renderer> | null = null;
export const loadRenderer = () => (pending ??= import('./markdown-render').then((m) => (renderer = m)));

function useRenderer(needed: boolean): Renderer | null {
  const [, setLoaded] = useState(false);
  useEffect(() => {
    if (needed && !renderer) void loadRenderer().then(() => setLoaded(true));
  }, [needed]);
  return renderer;
}

export function Markdown({ text, inline }: { text: string; inline?: boolean }) {
  const r = useRenderer(true);
  const __html = useMemo(() => r?.renderMarkdown(text, inline), [r, text, inline]);
  const Tag = inline ? 'span' : 'div';
  const className = inline ? 'md md-inline' : 'md';
  return __html === undefined
    ? <Tag className={className}>{text}</Tag>
    : <Tag className={className} onClick={onClick} dangerouslySetInnerHTML={{ __html }} />;
}

export function MathText({ text }: { text: string }) {
  const maths = text.includes('$');
  const r = useRenderer(maths);
  const __html = useMemo(() => (maths ? r?.renderMathText(text) : undefined), [r, maths, text]);
  return __html === undefined
    ? <span className="md md-inline">{text}</span>
    : <span className="md md-inline" dangerouslySetInnerHTML={{ __html }} />;
}

export default Markdown;
