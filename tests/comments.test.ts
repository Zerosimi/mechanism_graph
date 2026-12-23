import { describe, expect, it } from 'vitest';
import { stripComments } from '../src/core/comments';

/** Strip comments, check that the length is kept, and collapse runs of spaces for comparison. */
function strip(text: string): string {
  const stripped = stripComments(text);
  expect(stripped).toHaveLength(text.length);
  return stripped.replace(/ +/g, ' ');
}

describe('stripComments', () => {
  it('removes brace comments inside a line', () => {
    expect(strip('A = B {+O2} : k;')).toBe('A = B : k;');
  });

  it('keeps the newlines of a brace comment that spans lines', () => {
    expect(strip('a {one\ntwo} b\nc')).toBe('a \n b\nc');
  });

  it('removes a // comment up to the end of the line', () => {
    expect(strip('A = B : k; //changed\nC')).toBe('A = B : k; \nC');
  });

  it('lets whichever comment starts first win', () => {
    expect(strip('{see //x} A')).toBe(' A');
    expect(strip('// a { b\nC')).toBe(' \nC');
  });

  it('throws on an unclosed brace and names its line', () => {
    expect(() => stripComments('A\nB {oops\nC')).toThrow(/line 2: '\{' comment is never closed/);
  });
});
