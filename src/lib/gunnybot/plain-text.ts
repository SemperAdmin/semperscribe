/**
 * Model output arrives with Markdown symbols (**bold**, ### headings, ---
 * rules, backticks). GunnyBot shows and inserts plain text into correspondence,
 * where those symbols would print literally. This strips them and keeps the
 * words. Bullets become hyphens. Links keep their address in parentheses.
 * Bracketed citations such as [1] are left alone.
 *
 * Safe on a partial stream: call it on the accumulated text at render time.
 */
export function toPlainText(text: string): string {
  let s = String(text ?? '').replace(/\r\n/g, '\n');
  s = s.replace(/^[ \t]*```[^\n]*$/gm, '');
  s = s.replace(/^[ \t]{0,3}([-*_])([ \t]*\1){2,}[ \t]*$/gm, '');
  s = s.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '');
  s = s.replace(/^[ \t]{0,3}>[ \t]?/gm, '');
  s = s.replace(/^([ \t]*)[*+][ \t]+/gm, '$1- ');
  s = s.replace(/\*\*\*(\S(?:[\s\S]*?\S)?)\*\*\*/g, '$1');
  s = s.replace(/\*\*(\S(?:[\s\S]*?\S)?)\*\*/g, '$1');
  s = s.replace(/__(\S(?:[\s\S]*?\S)?)__/g, '$1');
  s = s.replace(/(^|[^\w*])\*(\S(?:[^*\n]*?\S)?)\*(?![\w*])/gm, '$1$2');
  s = s.replace(/`([^`\n]+)`/g, '$1');
  s = s.replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)');
  s = s.replace(/[ \t]+$/gm, '');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.trim();
}
