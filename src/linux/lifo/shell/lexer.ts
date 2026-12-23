/* 字句解析。Lifo の lexer.ts を作り直した。
   足したもの: ヒアドキュメント (<<EOF / <<'EOF' / <<-EOF)、ヒアストリング (<<<)、$'...'、(( ))、プロセス置換 <( )、
   [[ ]] の =~ の右辺、2>&1 以外の番号つきリダイレクト、行末の \ による継続、閉じていない引用符を「続きがある」と知らせること */
import { ShellSyntaxError, type HereDoc, type Token, type Word, type WordPart } from './types.js';

const META = ' \t\n|&;<>()';
const OPS = ['&>>', '&>', '&&', '&', '||', '|&', '|', ';;&', ';;', ';&', ';', '(', ')', '<<<', '<<-', '<<', '<&', '<>', '<', '>>', '>&', '>|', '>'];
const REDIRECTS = new Set(['<<<', '<<-', '<<', '<&', '<>', '<', '>>', '>&', '>|', '>', '&>', '&>>']);

const eof = (what: string) => new ShellSyntaxError(`unexpected EOF while looking for matching \`${what}'`, true);

/** firstLine: input の 1 行目の行番号 (スクリプトの 3 行目の $( ) の中なら 3) */
export function lex(input: string, firstLine = 1): Token[] {
  const tokens: Token[] = [];
  let pending: HereDoc[] = [];
  let inCond = false;
  let i = 0;
  let ln = firstLine;
  let lp = 0;
  const lineAt = (p: number) => {
    while (lp < p) if (input[lp++] === '\n') ln++;
    return ln;
  };
  const push = (t: Omit<Token, 'line'>) => tokens.push({ ...t, line: lineAt(t.pos) });

  while (i < input.length) {
    const c = input[i];
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '\\' && input[i + 1] === '\n') { i += 2; continue; }
    if (c === '\n') {
      push({ kind: 'newline', value: '\n', pos: i, end: i + 1 });
      i = readHeredocs(input, i + 1, pending);
      pending = [];
      continue;
    }
    if (c === '#') {
      while (i < input.length && input[i] !== '\n') i++;
      continue;
    }
    if (c === '(' && input[i + 1] === '(' && !inCond) {
      const end = arithEnd(input, i + 2);
      if (end > 0) {
        push({ kind: 'arith', value: input.slice(i + 2, end - 2), pos: i, end });
        i = end;
        continue;
      }
    }

    // 番号つきリダイレクト (2>、0<)
    let j = i;
    while (j < input.length && input[j] >= '0' && input[j] <= '9') j++;
    const fd = j > i && (input[j] === '<' || input[j] === '>') ? Number(input.slice(i, j)) : undefined;
    const at = fd === undefined ? i : j;
    const procSubst = (input[at] === '<' || input[at] === '>') && input[at + 1] === '(' && fd === undefined;
    const op = procSubst || (inCond && (input[at] === '<' || input[at] === '>') && fd === undefined) ? undefined : OPS.find((o) => input.startsWith(o, at));
    if (op && (fd === undefined || REDIRECTS.has(op))) {
      const tok: Omit<Token, 'line'> = { kind: 'op', value: op, pos: i, end: at + op.length, fd };
      i = at + op.length;
      if (op === '<<' || op === '<<-') {
        while (input[i] === ' ' || input[i] === '\t') i++;
        const w = i < input.length && !META.includes(input[i]) ? readWord(input, i) : null;
        if (!w) throw new ShellSyntaxError(i >= input.length ? 'syntax error: unexpected end of file' : `syntax error near unexpected token \`${input[i] === '\n' ? 'newline' : input[i]}'`, i >= input.length);
        const heredoc: HereDoc = { delim: w.parts.map((p) => p.text).join(''), strip: op === '<<-', quoted: w.parts.some((p) => p.quoted !== 'none'), body: '', done: false };
        tok.heredoc = heredoc;
        tok.end = w.end;
        pending.push(heredoc);
        i = w.end;
      }
      push(tok);
      continue;
    }
    if (inCond && (input[i] === '<' || input[i] === '>') && input[i + 1] !== '(') {
      push({ kind: 'op', value: input[i], pos: i, end: i + 1 });
      i++;
      continue;
    }

    const regex = inCond && tokens.at(-1)?.kind === 'word' && tokens.at(-1)!.value === '=~';
    const w = readWord(input, i, regex);
    const raw = input.slice(i, w.end);
    push({ kind: 'word', value: raw, pos: i, end: w.end, parts: w.parts });
    if (raw === '[[') inCond = true;
    else if (raw === ']]') inCond = false;
    i = w.end;
  }
  push({ kind: 'eof', value: '', pos: i, end: i });
  return tokens;
}

/** ヒアドキュメントがすべて閉じたか (端末が続きの行を読むかどうかに使う) */
export function openHeredoc(tokens: Token[]): HereDoc | undefined {
  return tokens.find((t) => t.heredoc && !t.heredoc.done)?.heredoc;
}

function readHeredocs(input: string, i: number, pending: HereDoc[]): number {
  for (const h of pending) {
    while (i < input.length) {
      const nl = input.indexOf('\n', i);
      const end = nl < 0 ? input.length : nl;
      let text = input.slice(i, end);
      if (h.strip) text = text.replace(/^\t+/, '');
      i = nl < 0 ? input.length : nl + 1;
      if (text === h.delim) {
        h.done = true;
        break;
      }
      h.body += text + '\n';
    }
  }
  return i;
}

/** (( の後ろから、対応する )) の直後の位置。(( が算術でない (サブシェルの入れ子) なら -1 */
function arithEnd(input: string, i: number): number {
  let depth = 0;
  for (; i < input.length; i++) {
    const c = input[i];
    if (c === '(') depth++;
    else if (c === ')') {
      if (depth > 0) depth--;
      else return input[i + 1] === ')' ? i + 2 : -1;
    }
  }
  throw eof('))');
}

/** 引用符と入れ子を飛ばして、open に対応する close の直後の位置 (i は open の位置) */
export function scanBalanced(input: string, i: number, open: string, close: string, inDouble = false): number {
  let depth = 0;
  for (; i < input.length; i++) {
    const c = input[i];
    if (c === '\\') { i++; continue; }
    if (c === "'" && !inDouble) {
      const e = input.indexOf("'", i + 1);
      if (e < 0) throw eof("'");
      i = e;
      continue;
    }
    if (c === '"') {
      let e = i + 1;
      while (e < input.length && input[e] !== '"') {
        if (input[e] === '\\') e++;
        else if (input[e] === '$' && input[e + 1] === '(') { e = scanBalanced(input, e + 1, '(', ')') - 1; }
        e++;
      }
      if (e >= input.length) throw eof('"');
      i = e;
      continue;
    }
    if (c === '`') { i = backtickEnd(input, i) - 1; continue; }
    if (c === open) depth++;
    else if (c === close && --depth === 0) return i + 1;
  }
  throw eof(close);
}

function backtickEnd(input: string, i: number): number {
  let j = i + 1;
  while (j < input.length && input[j] !== '`') j += input[j] === '\\' ? 2 : 1;
  if (j >= input.length) throw eof('`');
  return j + 1;
}

/** $(...) / $((...)) / ${...} の直後の位置 (i は $ の位置) */
function dollarEnd(input: string, i: number, inDouble: boolean): number {
  return input[i + 1] === '{' ? scanBalanced(input, i + 1, '{', '}', inDouble) : scanBalanced(input, i + 1, '(', ')');
}

const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };

/** $'...' の中身 (i は開きの ' の次) */
function readAnsiC(input: string, i: number): { text: string; end: number } {
  let text = '';
  while (i < input.length && input[i] !== "'") {
    if (input[i] !== '\\') { text += input[i++]; continue; }
    const n = input[i + 1];
    let m: RegExpExecArray | null;
    if (n in ESC) { text += ESC[n]; i += 2; }
    else if ((m = /^[0-7]{1,3}/.exec(input.slice(i + 1, i + 4)))) { text += String.fromCharCode(parseInt(m[0], 8)); i += 1 + m[0].length; }
    else if (n === 'x' && (m = /^[0-9a-fA-F]{1,2}/.exec(input.slice(i + 2, i + 4)))) { text += String.fromCharCode(parseInt(m[0], 16)); i += 2 + m[0].length; }
    else if ((n === 'u' || n === 'U') && (m = new RegExp(`^[0-9a-fA-F]{1,${n === 'u' ? 4 : 8}}`).exec(input.slice(i + 2, i + 10)))) { text += String.fromCodePoint(parseInt(m[0], 16)); i += 2 + m[0].length; }
    else if (n === 'c' && i + 2 < input.length) { text += String.fromCharCode(input.charCodeAt(i + 2) & 31); i += 3; }
    else { text += '\\'; i++; }
  }
  if (i >= input.length) throw eof("'");
  return { text, end: i + 1 };
}

/** 1 つの単語を読む。regex は [[ ]] の =~ の右辺 (括弧や | も単語の一部)、all は最後まで (空白も単語の一部。${v:-a b} の a b) */
export function readWord(input: string, start: number, mode: boolean | 'all' = false): { parts: Word; end: number } {
  const regex = mode === true;
  const parts: WordPart[] = [];
  let cur = '';
  let i = start;
  const flush = () => {
    if (cur) parts.push({ text: cur, quoted: 'none' });
    cur = '';
  };
  while (i < input.length) {
    const c = input[i];
    const n = input[i + 1];
    if (c === '\\') {
      if (n === '\n') { i += 2; continue; }
      if (n === undefined) throw new ShellSyntaxError('syntax error: unexpected end of file', true);
      flush();
      parts.push({ text: n, quoted: 'single' });
      i += 2;
      continue;
    }
    if (c === "'") {
      const e = input.indexOf("'", i + 1);
      if (e < 0) throw eof("'");
      flush();
      parts.push({ text: input.slice(i + 1, e), quoted: 'single' });
      i = e + 1;
      continue;
    }
    if (c === '$' && n === "'") {
      const r = readAnsiC(input, i + 2);
      flush();
      parts.push({ text: r.text, quoted: 'single' });
      i = r.end;
      continue;
    }
    if (c === '$' && n === '"') { i++; continue; }
    if (c === '"') {
      flush();
      i = readDouble(input, i + 1, parts);
      continue;
    }
    if (c === '$' && (n === '(' || n === '{')) {
      const e = dollarEnd(input, i, false);
      cur += input.slice(i, e);
      i = e;
      continue;
    }
    if (c === '`') {
      const e = backtickEnd(input, i);
      cur += input.slice(i, e);
      i = e;
      continue;
    }
    if ((c === '<' || c === '>') && n === '(' && i === start) {
      const e = scanBalanced(input, i + 1, '(', ')');
      cur += input.slice(i, e);
      i = e;
      continue;
    }
    if (mode === 'all' ? false : regex ? c === ' ' || c === '\t' || c === '\n' : META.includes(c)) break;
    cur += c;
    i++;
  }
  flush();
  return { parts, end: i };
}

/** "..." の中 (i は開きの " の次)。\$ \` \" \\ は展開しない文字にする */
function readDouble(input: string, i: number, parts: WordPart[]): number {
  let seg = '';
  while (i < input.length && input[i] !== '"') {
    const c = input[i];
    if (c === '\\') {
      const n = input[i + 1];
      if (n === '\n') { i += 2; continue; }
      if (n === '$' || n === '`' || n === '"' || n === '\\') {
        if (seg) parts.push({ text: seg, quoted: 'double' });
        seg = '';
        parts.push({ text: n, quoted: 'single' });
        i += 2;
        continue;
      }
      seg += c;
      i++;
      continue;
    }
    if (c === '$' && (input[i + 1] === '(' || input[i + 1] === '{')) {
      const e = dollarEnd(input, i, true);
      seg += input.slice(i, e);
      i = e;
      continue;
    }
    if (c === '`') {
      const e = backtickEnd(input, i);
      seg += input.slice(i, e);
      i = e;
      continue;
    }
    seg += c;
    i++;
  }
  if (i >= input.length) throw eof('"');
  parts.push({ text: seg, quoted: 'double' });
  return i + 1;
}
