/** A small tokenizer for colouring short Python 3 snippets. Not a parser. */
export type Kind = 'kw' | 'fn' | 'str' | 'num' | 'com' | 'blank' | '';
export interface Token { kind: Kind; text: string }

const KEYWORDS = new Set(('False None True and as assert async await break class continue def del elif else except finally for from ' +
  'global if import in is lambda nonlocal not or pass raise return try while with yield match case').split(' '));
const BUILTINS = new Set(('abs all any bin bool chr dict divmod enumerate filter float format frozenset int isinstance iter len list map max ' +
  'min next ord pow print range repr reversed round set sorted str sum super tuple type zip').split(' '));

const TOKEN = /(____)|(#[^\n]*)|((?:\b[rbfuRBFU]{1,2})?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'))|([A-Za-z_]\w*)|(\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?j?)/g;

/** Tokens line by line; joining a line's texts gives back the line. */
export function highlight(code: string): Token[][] {
  const lines: Token[][] = [[]];
  const push = (kind: Kind, text: string) => text.split('\n').forEach((part, i) => {
    if (i) lines.push([]);
    if (part) lines[lines.length - 1].push({ kind, text: part });
  });
  let last = 0;
  for (const m of code.matchAll(TOKEN)) {
    const [text, blank, comment, str, word, num] = m;
    push('', code.slice(last, m.index));
    last = m.index + text.length;
    const kind: Kind = blank ? 'blank' : comment ? 'com' : str ? 'str' : num ? 'num'
      : KEYWORDS.has(word) ? 'kw' : BUILTINS.has(word) || code[last] === '(' ? 'fn' : '';
    push(kind, text);
  }
  push('', code.slice(last));
  return lines;
}
