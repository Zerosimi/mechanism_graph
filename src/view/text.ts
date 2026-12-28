// Small helpers for the text of the panel and the hover boxes, shared by main.ts and the view modules.

/** An element with a class and text. Text is set as textContent, never parsed as HTML. */
export function html<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** "3 steps", "1 route". */
export const counted = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

/** "C5H8" → "C₅H₈". */
export function subscriptDigits(formula: string): string {
  return formula.replace(/[0-9]/g, (digit) => String.fromCharCode(0x2080 + Number(digit)));
}
