// Comment-preserving JSON5 edits, ported 1:1 from src/texgen/json5edit.py.
//
// The editor is stateless: every change is spliced into the manifest *text* in
// the browser, so comments, ordering and formatting survive and nothing is
// written to a server. Python and TypeScript must produce identical text;
// tools/validate_edits.mjs checks that against fixtures.

export class JSON5Error extends Error {}

type Path = (string | number)[];

export interface Parsed {
  value: any;
  spans: Map<string, [number, number]>;
  keySpans: Map<string, [number, number]>;
}

const WS = new Set([" ", "\t", "\r", "\n", "\f", "\v", "\u00a0", "\ufeff"]);

export function pathKey(path: Path): string {
  return JSON.stringify(path);
}

class Parser {
  text: string;
  i = 0;
  spans = new Map<string, [number, number]>();
  keySpans = new Map<string, [number, number]>();
  path: Path = [];

  constructor(text: string) {
    this.text = text;
  }

  error(message: string): never {
    const line = this.text.slice(0, this.i).split("\n").length;
    const column = this.i - this.text.lastIndexOf("\n", this.i - 1);
    throw new JSON5Error(`${message} at line ${line}, column ${column}`);
  }

  skip(): void {
    const text = this.text;
    while (this.i < text.length) {
      const char = text[this.i];
      if (WS.has(char)) { this.i++; continue; }
      if (char === "/" && this.i + 1 < text.length) {
        if (text[this.i + 1] === "/") {
          const end = text.indexOf("\n", this.i + 2);
          this.i = end < 0 ? text.length : end + 1;
          continue;
        }
        if (text[this.i + 1] === "*") {
          const end = text.indexOf("*/", this.i + 2);
          if (end < 0) this.error("unterminated block comment");
          this.i = end + 2;
          continue;
        }
      }
      break;
    }
  }

  peek(): string {
    this.skip();
    return this.i < this.text.length ? this.text[this.i] : "";
  }

  expect(char: string): void {
    if (this.peek() !== char) this.error(`expected ${JSON.stringify(char)}`);
    this.i++;
  }

  parseValue(): any {
    this.skip();
    const start = this.i;
    const char = this.text[this.i] ?? "";
    let value: any;
    if (char === "{") value = this.parseObject();
    else if (char === "[") value = this.parseArray();
    else if (char === '"' || char === "'") value = this.parseString();
    else value = this.parseScalar();
    this.spans.set(pathKey(this.path), [start, this.i]);
    return value;
  }

  parseObject(): Record<string, any> {
    this.expect("{");
    const result: Record<string, any> = {};
    for (;;) {
      this.skip();
      if (this.peek() === "}") { this.i++; return result; }
      const keyStart = this.i;
      let key: string;
      let keyEnd: number;
      if (this.peek() === '"' || this.peek() === "'") {
        key = this.parseString();
        keyEnd = this.i;
      } else {
        const start = this.i;
        const text = this.text;
        let end = start;
        const first = text[end] ?? "";
        if (!/[A-Za-z_$]/.test(first)) this.error("expected a key");
        while (end < text.length && /[A-Za-z0-9_$]/.test(text[end])) end++;
        key = text.slice(start, end);
        this.i = end;
        keyEnd = end;
      }
      this.expect(":");
      this.keySpans.set(pathKey([...this.path, key]), [keyStart, keyEnd]);
      this.path.push(key);
      result[key] = this.parseValue();
      this.path.pop();
      this.skip();
      const char = this.peek();
      if (char === ",") this.i++;
      else if (char === "}") { this.i++; return result; }
      else this.error("expected ',' or '}'");
    }
  }

  parseArray(): any[] {
    this.expect("[");
    const result: any[] = [];
    for (;;) {
      this.skip();
      if (this.peek() === "]") { this.i++; return result; }
      this.path.push(result.length);
      result.push(this.parseValue());
      this.path.pop();
      this.skip();
      const char = this.peek();
      if (char === ",") this.i++;
      else if (char === "]") { this.i++; return result; }
      else this.error("expected ',' or ']'");
    }
  }

  parseString(): string {
    const quote = this.text[this.i++];
    let out = "";
    while (this.i < this.text.length) {
      const char = this.text[this.i];
      if (char === quote) { this.i++; return out; }
      if (char === "\\") {
        this.i++;
        const escape = this.text[this.i];
        const mapping: Record<string, string> = {
          n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "0": "\0",
        };
        out += mapping[escape] ?? escape;
        this.i++;
        continue;
      }
      out += char;
      this.i++;
    }
    this.error("unterminated string");
  }

  parseScalar(): any {
    const text = this.text;
    for (const [literal, value] of [["true", true], ["false", false], ["null", null]] as const) {
      if (text.startsWith(literal, this.i)) {
        this.i += literal.length;
        return value;
      }
    }
    const start = this.i;
    let i = start;
    if (text[i] === "+" || text[i] === "-") i++;
    if (text[i] === "0" && (text[i + 1] === "x" || text[i + 1] === "X")) {
      i += 2;
      const digits = i;
      while (i < text.length && /[0-9a-fA-F]/.test(text[i])) i++;
      if (i === digits) this.error("bad hex number");
      const token = text.slice(start, i);
      this.i = i;
      return parseInt(token, 16);
    }
    let digits = false;
    while (i < text.length && /[0-9]/.test(text[i])) { i++; digits = true; }
    if (text[i] === ".") {
      i++;
      while (i < text.length && /[0-9]/.test(text[i])) { i++; digits = true; }
    }
    if (!digits) this.error("expected a value");
    let isFloat = false;
    if (text[i] === "e" || text[i] === "E") {
      let j = i + 1;
      if (text[j] === "+" || text[j] === "-") j++;
      if (/[0-9]/.test(text[j] ?? "")) {
        isFloat = true;
        i = j;
        while (i < text.length && /[0-9]/.test(text[i])) i++;
      }
    }
    if (text.slice(start, i).includes(".")) isFloat = true;
    const token = text.slice(start, i);
    this.i = i;
    return isFloat ? parseFloat(token) : parseInt(token, 10);
  }
}

export function parse(source: string): Parsed {
  const parser = new Parser(source);
  const value = parser.parseValue();
  parser.skip();
  if (parser.i !== source.length) parser.error("trailing content");
  return { value, spans: parser.spans, keySpans: parser.keySpans };
}

// ------------------------------------------------------------------ writing

function indentOf(source: string, position: number): string {
  const start = source.lastIndexOf("\n", position - 1) + 1;
  const match = /^[ \t]*/.exec(source.slice(start, position));
  return match ? match[0] : "";
}

/** JSON in Python's json.dumps style: ", " and ": " separators. */
function pyJson(value: any): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "null";
    return Object.is(value, -0) ? "0" : String(value);
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(pyJson).join(", ") + "]";
  const keys = Object.keys(value);
  return "{" + keys.map(k => JSON.stringify(k) + ": " + pyJson(value[k])).join(", ") + "}";
}

/** JSON in Python's json.dumps(indent=2) style. */
function pyJsonPretty(value: any, level = 0): string {
  if (value === null || typeof value !== "object") return pyJson(value);
  const pad = "  ".repeat(level + 1);
  const close = "  ".repeat(level);
  if (Array.isArray(value)) {
    if (!value.length) return "[]";
    return "[\n" + value.map(v => pad + pyJsonPretty(v, level + 1)).join(",\n")
      + "\n" + close + "]";
  }
  const keys = Object.keys(value);
  if (!keys.length) return "{}";
  return "{\n" + keys.map(k => pad + JSON.stringify(k) + ": "
    + pyJsonPretty(value[k], level + 1)).join(",\n") + "\n" + close + "}";
}

function formatValue(value: any, indent: string): string {
  const text = pyJson(value);
  if (indent.length + text.length <= 76) return text;
  return pyJsonPretty(value).replace(/\n/g, "\n" + indent);
}

export function setValue(source: string, path: Path, value: any): string {
  const parsed = parse(source);
  const span = parsed.spans.get(pathKey(path));
  if (!span) throw new JSON5Error(`no value at ${JSON.stringify(path)}`);
  const [start, end] = span;
  return source.slice(0, start) + formatValue(value, indentOf(source, start))
    + source.slice(end);
}

export function setValues(source: string, updates: [Path, any][]): string {
  const parsed = parse(source);
  const splices: [number, number, string][] = [];
  for (const [path, value] of updates) {
    const span = parsed.spans.get(pathKey(path));
    if (!span) throw new JSON5Error(`no value at ${JSON.stringify(path)}`);
    splices.push([span[0], span[1], formatValue(value, indentOf(source, span[0]))]);
  }
  splices.sort((a, b) => b[0] - a[0]);
  for (const [start, end, text] of splices) {
    source = source.slice(0, start) + text + source.slice(end);
  }
  return source;
}

export function deleteKey(source: string, path: Path): string {
  const parsed = parse(source);
  const keySpan = parsed.keySpans.get(pathKey(path));
  const valueSpan = parsed.spans.get(pathKey(path));
  if (!keySpan || !valueSpan) throw new JSON5Error(`no key at ${JSON.stringify(path)}`);
  const start = keySpan[0];
  const valueEnd = valueSpan[1];
  const tail = source.slice(valueEnd);
  const comma = tail.match(/^\s*,/);
  if (comma) return source.slice(0, start) + source.slice(valueEnd + comma[0].length);
  const head = source.slice(0, start);
  const previous = head.match(/,\s*$/);
  if (previous) return source.slice(0, previous.index) + source.slice(valueEnd);
  return source.slice(0, start) + source.slice(valueEnd);
}

export function renameKey(source: string, path: Path, newKey: string): string {
  const parsed = parse(source);
  const span = parsed.keySpans.get(pathKey(path));
  if (!span) throw new JSON5Error(`no key at ${JSON.stringify(path)}`);
  const [start, end] = span;
  return source.slice(0, start) + JSON.stringify(newKey) + source.slice(end);
}

export function insertKey(source: string, path: Path, key: string, value: any): string {
  const parsed = parse(source);
  const span = parsed.spans.get(pathKey(path));
  if (!span) throw new JSON5Error(`no object at ${JSON.stringify(path)}`);
  const depth = path.length;
  const children: { offset: number; end: number }[] = [];
  for (const [raw, child] of parsed.spans) {
    const candidate: Path = JSON.parse(raw);
    if (candidate.length !== depth + 1) continue;
    let match = true;
    for (let i = 0; i < depth; i++) if (candidate[i] !== path[i]) { match = false; break; }
    if (!match || typeof candidate[depth] !== "string") continue;
    children.push({ offset: child[0], end: child[1] });
  }
  children.sort((a, b) => a.offset - b.offset);
  const indent = indentOf(source, span[0]) + "  ";
  const text = `${JSON.stringify(key)}: ${formatValue(value, indent)}`;
  if (!children.length) {
    return source.slice(0, span[0] + 1) + `\n${indent}${text}\n`
      + indentOf(source, span[0]) + source.slice(span[1] - 1);
  }
  const last = children[children.length - 1].end;
  return source.slice(0, last) + `,\n${indent}${text}` + source.slice(last);
}

function arraySpan(parsed: Parsed, path: Path): [number, number] {
  const span = parsed.spans.get(pathKey(path));
  if (!span) throw new JSON5Error(`no array at ${JSON.stringify(path)}`);
  return span;
}

function children(parsed: Parsed, path: Path): [number, number][] {
  const depth = path.length;
  const prefix = path;
  const items: { index: number; span: [number, number] }[] = [];
  for (const [key, span] of parsed.spans) {
    const candidate: Path = JSON.parse(key);
    if (candidate.length !== depth + 1) continue;
    let match = true;
    for (let i = 0; i < depth; i++) if (candidate[i] !== prefix[i]) { match = false; break; }
    if (!match) continue;
    const index = candidate[depth];
    if (typeof index !== "number") continue;
    items.push({ index, span });
  }
  items.sort((a, b) => a.index - b.index);
  return items.map(i => i.span);
}

function insertSnippet(source: string, path: Path, index: number, snippet: string): string {
  const parsed = parse(source);
  const [start, end] = arraySpan(parsed, path);
  const items = children(parsed, path);
  const indent = indentOf(source, start) + "  ";
  if (!items.length) {
    return source.slice(0, start + 1) + `\n${indent}${snippet},\n`
      + indentOf(source, start) + source.slice(end - 1);
  }
  if (index >= items.length) {
    const at = items[items.length - 1][1];
    return source.slice(0, at) + `,\n${indent}${snippet}` + source.slice(at);
  }
  const at = items[Math.max(0, index)][0];
  return source.slice(0, at) + `${snippet},\n${indent}` + source.slice(at);
}

export function insertValue(source: string, path: Path, index: number, value: any): string {
  const parsed = parse(source);
  const target = lookup(parsed.value, path);
  if (!Array.isArray(target)) throw new JSON5Error(`${JSON.stringify(path)} is not an array`);
  const [start] = arraySpan(parsed, path);
  const indent = indentOf(source, start) + "  ";
  return insertSnippet(source, path, index, formatValue(value, indent));
}

export function deleteValue(source: string, path: Path, index: number): string {
  const parsed = parse(source);
  const items = children(parsed, path);
  if (!Array.isArray(lookup(parsed.value, path)) || index >= items.length) {
    throw new JSON5Error(`no item ${index} at ${JSON.stringify(path)}`);
  }
  const [start, end] = items[index];
  const tail = source.slice(end);
  const comma = /^\s*,/.exec(tail);
  if (comma) return source.slice(0, start) + source.slice(end + comma[0].length);
  const head = source.slice(0, start);
  const previous = /,\s*$/.exec(head);
  if (previous) {
    return source.slice(0, previous.index) + source.slice(end);
  }
  return source.slice(0, start) + source.slice(end);
}

export function moveValue(source: string, path: Path, from: number, to: number): string {
  if (from === to) return source;
  const parsed = parse(source);
  const items = children(parsed, path);
  if (from < 0 || from >= items.length) {
    throw new JSON5Error(`no item ${from} at ${JSON.stringify(path)}`);
  }
  const [start, end] = items[from];
  const snippet = source.slice(start, end);
  const tail = source.slice(end);
  const comma = /^\s*,/.exec(tail);
  let trimmed: string;
  if (comma) {
    trimmed = source.slice(0, start) + source.slice(end + comma[0].length);
  } else {
    const head = source.slice(0, start);
    const previous = /,\s*$/.exec(head);
    trimmed = previous
      ? source.slice(0, previous.index) + source.slice(end)
      : source.slice(0, start) + source.slice(end);
  }
  return insertSnippet(trimmed, path, to, snippet);
}

function lookup(value: any, path: Path): any {
  for (const key of path) value = value[key];
  return value;
}
