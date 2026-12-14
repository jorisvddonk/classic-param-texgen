// Minimal JSON5 syntax highlighting for the editor and static code blocks.

function escapeHtml(text: string): string {
  return text.replace(/[&<>]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" } as any)[ch]);
}

const TOKEN = new RegExp(
  "(//[^\\n]*|/\\*[\\s\\S]*?\\*/)" +          // comments
  "|(\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*')" + // strings
  "|\\b(true|false|null)\\b" +                     // literals
  "|(-?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)" + // numbers
  "|([A-Za-z_$][\\w$]*)(?=\\s*:)" +                // bare keys
  "|([{}\\[\\],:])",                               // punctuation
  "g",
);

/** Minimal JSON5 highlighter shared by the editor and static code blocks. */
export function highlightJson(text: string): string {
  let out = "";
  let last = 0;
  type Frame = { parent: string | null; key: string | null };
  const stack: Frame[] = [{ parent: null, key: null }];
  const top = () => stack[stack.length - 1];
  const unquote = (token: string) =>
    token.length >= 2 && (token[0] === '"' || token[0] === "'")
      ? token.slice(1, -1) : token;

  for (const match of text.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    out += escapeHtml(text.slice(last, index));
    const whole = match[0];
    const rest = text.slice(index + whole.length);
    const isKey = !!(match[2] || match[5]) && /^\s*:/.test(rest);
    let cls = "punc";
    let extra = "";

    if (match[1]) {
      cls = "com";
    } else if (match[2]) {
      cls = "str";
      if (isKey) {
        top().key = unquote(whole);
      } else {
        const frame = top();
        if (frame.key === "kind") {
          extra += " tg-tok-kind";
          if (frame.parent === "shape" || frame.parent === "clip") {
            extra += " tg-tok-shape-kind";
          }
        } else if (frame.key === "as" || frame.key === "mask") {
          extra += " tg-tok-mask";
        }
        frame.key = null;
      }
    } else if (match[3]) {
      cls = "lit";
      top().key = null;
    } else if (match[4]) {
      cls = "num";
      top().key = null;
    } else if (match[5]) {
      cls = "key";
      if (isKey) top().key = whole;
      else top().key = null;
    } else if (whole === "{" || whole === "[") {
      const parent = top().key;
      top().key = null;
      stack.push({ parent, key: null });
    } else if (whole === "}" || whole === "]") {
      if (stack.length > 1) stack.pop();
    } else if (whole === ",") {
      top().key = null;
    }
    out += `<span class="tg-tok-${cls}${extra}">${escapeHtml(whole)}</span>`;
    last = index + whole.length;
  }
  out += escapeHtml(text.slice(last));
  return out;
}

export function highlightCodeBlocks() {
  const selector = "pre > code.language-json, pre > code.language-json5, " +
                   "pre > code.language-jsonc";
  for (const code of document.querySelectorAll<HTMLElement>(selector)) {
    if (code.dataset.tgHighlighted) continue;
    code.dataset.tgHighlighted = "1";
    code.innerHTML = highlightJson(code.textContent ?? "");
  }
}
