// Markdown + KaTeX to HTML. All input is treated as untrusted: raw HTML is escaped, only safe
// link protocols survive, and KaTeX runs with trust: false. Maths is lifted out *before*
// Markdown parsing so that underscores and backslashes survive.
import katex from 'katex';
import { Marked } from 'marked';
import { safeUrl } from './open';

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Alternation order matters: code and escaped dollars are matched first and left alone.
// Inline maths follows pandoc: no space just inside the dollars, and the closing dollar is not
// followed by a digit, so "$5m and $10m" stays as prose.
const TOKEN =
  /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\\\$)|\$\$([\s\S]+?)\$\$|\$(?![\s$])((?:\\[\s\S]|[^$\\])+?)(?<![\s\\])\$(?!\d)/g;

interface Maths { tex: string; display: boolean }

function lift(text: string): { src: string; maths: Maths[] } {
  const maths: Maths[] = [];
  const src = text.replace(/[\uE000\uE001]/g, '').replace(TOKEN, (all, skip, display, inline) => {
    if (skip !== undefined) return all;
    maths.push({ tex: display ?? inline, display: display !== undefined });
    return `\uE000${maths.length - 1}\uE001`;
  });
  return { src, maths };
}

function lower(html: string, maths: Maths[]): string {
  return html.replace(/\uE000(\d+)\uE001/g, (_, i) => {
    const m = maths[Number(i)];
    if (!m) return '';
    const out = katex.renderToString(m.tex, {
      displayMode: m.display, throwOnError: false, trust: false, strict: 'ignore', maxSize: 20, maxExpand: 500,
    });
    return m.display ? `<span class="math-display">${out}</span>` : out;
  });
}

const marked = new Marked({
  gfm: true,
  renderer: {
    html({ text }) {
      return escapeHtml(text);
    },
    link({ href, tokens }) {
      const inner = this.parser.parseInline(tokens);
      const url = safeUrl(href);
      return url ? `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${inner}</a>` : inner;
    },
    image({ href, text }) {
      const url = safeUrl(href);
      return url && /^https:/i.test(url)
        ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(text)}" loading="lazy" referrerpolicy="no-referrer">`
        : escapeHtml(text);
    },
  },
});

export function renderMarkdown(text: string, inline = false): string {
  const { src, maths } = lift(text);
  const html = (inline ? marked.parseInline(src) : marked.parse(src)) as string;
  return lower(html, maths);
}

/** Maths only, no Markdown: for paper titles and abstracts from the feed. */
export function renderMathText(text: string): string {
  const { src, maths } = lift(text);
  return lower(escapeHtml(src.replace(/\\\$/g, '$')), maths);
}
