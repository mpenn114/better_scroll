import { describe, expect, it } from 'vitest';
import { renderMarkdown, renderMathText } from './markdown-render';

describe('markdown', () => {
  it('renders maths with underscores and backslashes intact', () => {
    const out = renderMarkdown('Let $x_i \\sim \\mathcal{N}(0, \\sigma_i)$ and\n\n$$\n\\sum_i x_i\n$$');
    expect(out).toContain('katex');
    expect(out).toContain('math-display');
    expect(out).not.toContain('<em>');
  });
  it('leaves prices alone', () => {
    expect(renderMathText('Fees of $5m and $10m agreed')).toBe('Fees of $5m and $10m agreed');
  });
  it('escapes raw HTML and unsafe links', () => {
    const out = renderMarkdown('<img src=x onerror=alert(1)> [a](javascript:alert(1)) <script>x</script>');
    expect(out).not.toMatch(/<img|<script|javascript:/);
    expect(renderMathText('<b>$x$</b>')).toContain('&lt;b&gt;');
  });
});
