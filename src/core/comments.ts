/**
 * Remove KPP comments from a .spc or .eqn file.
 *
 * KPP has two comment forms: `{...}`, which may span lines, and `//` up to the
 * end of the line. Whichever starts first wins, so `{see //x}` is one brace
 * comment and `// a { b` is one line comment. Removed characters are replaced
 * by spaces and newlines are kept, so line numbers stay valid.
 */
export function stripComments(text: string): string {
  let result = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '{') {
      const close = text.indexOf('}', i);
      if (close === -1) {
        throw new Error(`line ${lineNumberAt(text, i)}: '{' comment is never closed`);
      }
      result += blankOut(text.slice(i, close + 1));
      i = close + 1;
    } else if (text.startsWith('//', i)) {
      const newline = text.indexOf('\n', i);
      const end = newline === -1 ? text.length : newline;
      result += blankOut(text.slice(i, end));
      i = end;
    } else {
      result += text[i];
      i += 1;
    }
  }
  return result;
}

/** Replace every character except newlines by a space. */
function blankOut(segment: string): string {
  return segment.replace(/[^\n]/g, ' ');
}

/** 1-based line number of the character at `index`. */
function lineNumberAt(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}
