/* 構文解析。Lifo の parser.ts を作り直した。
   足したもの: サブシェル ( )、[[ ]]、(( ))、for (( ; ; ))、function name、time、配列の代入 a=(x y) / a[i]=v / a+=(z)、
   declare / local の a=(x y)、case の ;& と ;;&、エイリアスの展開、終わっていない入力 (if / for / | / && の後ろ) の検出 */
import { lex, openHeredoc, readWord } from './lexer.js';
import {
  ShellSyntaxError,
  type AndOr,
  type Assign,
  type Case,
  type Command,
  type CondExpr,
  type Pipeline,
  type Redirect,
  type Script,
  type SimpleCommand,
  type Token,
  type Word,
} from './types.js';

const RESERVED = new Set(['if', 'then', 'elif', 'else', 'fi', 'for', 'do', 'done', 'while', 'until', 'case', 'esac', '{', '}', '[[', ']]', 'function', 'in', '!']);
const DECLARE = new Set(['declare', 'typeset', 'local', 'export', 'readonly']);
const REDIRECT_OPS = new Set(['<', '>', '>>', '>|', '<>', '<&', '>&', '&>', '&>>', '<<', '<<-', '<<<']);
const UNARY = new Set(['-a', '-b', '-c', '-d', '-e', '-f', '-g', '-h', '-k', '-p', '-r', '-s', '-t', '-u', '-w', '-x', '-G', '-L', '-N', '-O', '-S', '-z', '-n', '-v', '-o']);
const BINARY = new Set(['=', '==', '!=', '=~', '<', '>', '-eq', '-ne', '-lt', '-le', '-gt', '-ge', '-nt', '-ot', '-ef']);
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ASSIGN = /^([A-Za-z_][A-Za-z0-9_]*)(?:\[([^\]]*)\])?(\+?)=/;

export function parse(input: string, aliases?: Map<string, string>, firstLine = 1): Script {
  return new Parser(input, lex(input, firstLine), aliases).parseScript();
}

/** 入力がまだ終わっていない (閉じていない引用符・ヒアドキュメント・if、行末の \ や | や &&)。端末はこのとき > を出して続きを読む */
export function isIncomplete(input: string): boolean {
  try {
    const toks = lex(input);
    if (openHeredoc(toks)) return true;
    new Parser(input, toks).parseScript();
    return false;
  } catch (e) {
    return e instanceof ShellSyntaxError && e.incomplete;
  }
}

/** 複数行で打ったコマンドを、履歴に入れる 1 行にする (bash の cmdhist と同じく ; か空白でつなぐ)。
    1 行にできないもの (ヒアドキュメント、コメント、引用符の中の改行) は改行のまま */
export function historyLine(src: string): string {
  let toks: Token[];
  try {
    toks = lex(src);
  } catch {
    return src;
  }
  if (toks.some((t) => t.heredoc)) return src;
  const words = toks.filter((t) => t.kind === 'word');
  const inWord = (i: number) => words.some((t) => i >= t.pos && i < t.end);
  for (let i = src.indexOf('#'); i >= 0; i = src.indexOf('#', i + 1)) if (!inWord(i)) return src;
  let text = src;
  const parses = (t: string) => {
    try {
      parse(t);
      return true;
    } catch {
      return false;
    }
  };
  // 後ろから置き換えると、前の位置がずれない
  const breaks = [...toks.filter((t) => t.kind === 'newline').map((t) => ({ pos: t.pos, cont: false }))];
  for (let i = src.indexOf('\\\n'); i >= 0; i = src.indexOf('\\\n', i + 1)) if (!inWord(i)) breaks.push({ pos: i, cont: true });
  breaks.sort((a, b) => b.pos - a.pos);
  for (const b of breaks) {
    let from = b.pos;
    let to = b.pos + (b.cont ? 2 : 1);
    while (from > 0 && (text[from - 1] === ' ' || text[from - 1] === '\t')) from--;
    while (to < text.length && (text[to] === ' ' || text[to] === '\t')) to++;
    const head = text.slice(0, from);
    const tail = text.slice(to);
    if (b.cont) text = head + (from < b.pos ? ' ' : '') + tail;
    else if (!head.trim() || !tail.trim()) text = head + tail;
    else if (parses(head + '; ' + tail)) text = head + '; ' + tail;
    else if (parses(head + ' ' + tail)) text = head + ' ' + tail;
  }
  return text;
}

/** 引用符を含まない、書いたとおりの単語 (予約語の判定に使う) */
function literal(t: Token): string | null {
  return t.kind === 'word' && t.parts!.every((p) => p.quoted === 'none') ? t.value : null;
}

class Parser {
  private pos = 0;
  private fromAlias = new Map<Token, string[]>();

  constructor(private input: string, private toks: Token[], private aliases?: Map<string, string>) {}

  private peek(o = 0): Token {
    return this.toks[Math.min(this.pos + o, this.toks.length - 1)];
  }

  private next(): Token {
    const t = this.peek();
    if (t.kind !== 'eof') this.pos++;
    return t;
  }

  private isOp(v: string, o = 0): boolean {
    const t = this.peek(o);
    return t.kind === 'op' && t.value === v;
  }

  private isWord(v: string): boolean {
    return literal(this.peek()) === v;
  }

  private fail(t = this.peek()): never {
    if (t.kind === 'eof') throw new ShellSyntaxError('syntax error: unexpected end of file', true, t.line);
    throw new ShellSyntaxError(`syntax error near unexpected token \`${t.kind === 'newline' ? 'newline' : t.kind === 'arith' ? `((${t.value}))` : t.value}'`, false, t.line);
  }

  private expectWord(v: string): void {
    if (!this.isWord(v)) this.fail();
    this.next();
  }

  private skipNewlines(): void {
    while (this.peek().kind === 'newline') this.next();
  }

  parseScript(): Script {
    const body = this.parseList([]);
    if (this.peek().kind !== 'eof') this.fail();
    return { type: 'script', body };
  }

  private parseList(terminators: string[]): AndOr[] {
    const out: AndOr[] = [];
    for (;;) {
      this.skipNewlines();
      const t = this.peek();
      if (t.kind === 'eof' || (t.kind === 'op' && [')', ';;', ';&', ';;&'].includes(t.value))) break;
      const w = literal(t);
      if (w && terminators.includes(w)) break;
      const ao = this.parseAndOr();
      out.push(ao);
      if (this.isOp(';')) this.next();
      else if (this.isOp('&')) {
        const end = this.next();
        ao.background = true;
        ao.backgroundText = this.input.slice(t.pos, this.fromAlias.has(end) ? end.end : end.pos).trimEnd();
      } else if (this.peek().kind === 'newline') this.next();
    }
    return out;
  }

  private parseAndOr(): AndOr {
    const first = this.parsePipeline();
    const rest: AndOr['rest'] = [];
    while (this.isOp('&&') || this.isOp('||')) {
      const op = this.next().value as '&&' | '||';
      this.skipNewlines();
      rest.push({ op, pipeline: this.parsePipeline() });
    }
    return { type: 'andor', first, rest, background: false };
  }

  private parsePipeline(): Pipeline {
    let time: Pipeline['time'] = false;
    let negated = false;
    if (this.isWord('time')) {
      this.next();
      time = 'bash';
      if (this.isWord('-p')) {
        this.next();
        time = 'posix';
      }
    }
    while (this.isWord('!')) {
      this.next();
      negated = !negated;
    }
    const p: Pipeline = { type: 'pipeline', commands: [], stderrToo: [], negated, time };
    const t = this.peek();
    if (time && (t.kind === 'newline' || t.kind === 'eof' || (t.kind === 'op' && [';', '&', ')'].includes(t.value)))) return p;
    p.commands.push(this.parseCommand());
    while (this.isOp('|') || this.isOp('|&')) {
      p.stderrToo.push(this.next().value === '|&');
      this.skipNewlines();
      p.commands.push(this.parseCommand());
    }
    return p;
  }

  private parseCommand(): Command {
    const t = this.peek();
    if (t.kind === 'arith') {
      this.next();
      return { type: 'arith', expr: t.value, redirects: this.parseRedirects(), line: t.line };
    }
    if (t.kind === 'op' && t.value === '(') {
      this.next();
      const body = this.parseList([]);
      if (!this.isOp(')') || !body.length) this.fail();
      this.next();
      return { type: 'subshell', body, redirects: this.parseRedirects(), line: t.line };
    }
    if (t.kind === 'word') {
      const w = literal(t);
      if (w && this.expandAlias(t, w)) return this.parseCommand();
      switch (w) {
        case 'if': return this.parseIf();
        case 'for': return this.parseFor();
        case 'while':
        case 'until': return this.parseWhile(w);
        case 'case': return this.parseCase();
        case '{': {
          this.next();
          const body = this.parseList(['}']);
          if (!body.length) this.fail();
          this.expectWord('}');
          return { type: 'group', body, redirects: this.parseRedirects(), line: t.line };
        }
        case '[[': return this.parseCond();
        case 'function': {
          this.next();
          const name = this.next();
          if (name.kind !== 'word') this.fail(name);
          if (this.isOp('(')) {
            this.next();
            if (!this.isOp(')')) this.fail();
            this.next();
          }
          return this.parseFunctionBody(name.value, t.line);
        }
      }
      if (w && RESERVED.has(w) && w !== '!' && w !== 'in') this.fail(t);
      if (this.isOp('(', 1) && this.isOp(')', 2) && !ASSIGN.test(t.value)) {
        this.next();
        this.next();
        this.next();
        return this.parseFunctionBody(t.value, t.line);
      }
      return this.parseSimple();
    }
    if (t.kind === 'op' && REDIRECT_OPS.has(t.value)) return this.parseSimple();
    this.fail(t);
  }

  /** エイリアスを字句に戻して差し込む (bash と同じく、解析するときに置き換える) */
  private expandAlias(t: Token, w: string): boolean {
    const value = this.aliases?.get(w);
    const chain = this.fromAlias.get(t) ?? [];
    if (value === undefined || chain.includes(w)) return false;
    let toks: Token[];
    try {
      toks = lex(value).filter((x) => x.kind !== 'eof').map((x) => ({ ...x, line: t.line, pos: t.pos, end: t.end }));
    } catch {
      return false;
    }
    for (const x of toks) this.fromAlias.set(x, [...chain, w]);
    this.toks.splice(this.pos, 1, ...toks);
    return true;
  }

  private parseFunctionBody(name: string, line: number): Command {
    if (!NAME.test(name) && !/^[\w.:-]+$/.test(name)) throw new ShellSyntaxError(`\`${name}': not a valid identifier`, false, line);
    this.skipNewlines();
    const body = this.parseCommand();
    if (body.type === 'simple') this.fail();
    return { type: 'function', name, body, redirects: [], line };
  }

  private parseIf(): Command {
    const line = this.next().line;
    const clauses: Array<{ cond: AndOr[]; body: AndOr[] }> = [];
    let elseBody: AndOr[] | null = null;
    do {
      const cond = this.parseList(['then']);
      if (!cond.length) this.fail();
      this.expectWord('then');
      const body = this.parseList(['elif', 'else', 'fi']);
      if (!body.length) this.fail();
      clauses.push({ cond, body });
    } while (this.isWord('elif') && this.next());
    if (this.isWord('else')) {
      this.next();
      elseBody = this.parseList(['fi']);
      if (!elseBody.length) this.fail();
    }
    this.expectWord('fi');
    return { type: 'if', clauses, elseBody, redirects: this.parseRedirects(), line };
  }

  private parseFor(): Command {
    const line = this.next().line;
    if (this.peek().kind === 'arith') {
      const parts = splitTop(this.next().value);
      if (parts.length !== 3) throw new ShellSyntaxError('syntax error: arithmetic expression required', false, line);
      if (this.isOp(';')) this.next();
      this.skipNewlines();
      const body = this.parseLoopBody();
      return { type: 'arith_for', init: parts[0], cond: parts[1], step: parts[2], body, redirects: this.parseRedirects(), line };
    }
    const name = this.next();
    if (name.kind !== 'word') this.fail(name);
    if (!NAME.test(name.value)) throw new ShellSyntaxError(`\`${name.value}': not a valid identifier`, false, line);
    this.skipNewlines();
    let words: Word[] | null = null;
    if (this.isWord('in')) {
      this.next();
      words = [];
      while (this.peek().kind === 'word') words.push(this.next().parts!);
      if (this.isOp(';') || this.peek().kind === 'newline') this.next();
      else this.fail();
    } else if (this.isOp(';')) this.next();
    this.skipNewlines();
    const body = this.parseLoopBody();
    return { type: 'for', variable: name.value, words, body, redirects: this.parseRedirects(), line };
  }

  private parseLoopBody(): AndOr[] {
    if (this.isWord('{')) {
      this.next();
      const body = this.parseList(['}']);
      this.expectWord('}');
      return body;
    }
    this.expectWord('do');
    const body = this.parseList(['done']);
    if (!body.length) this.fail();
    this.expectWord('done');
    return body;
  }

  private parseWhile(kind: 'while' | 'until'): Command {
    const line = this.next().line;
    const cond = this.parseList(['do']);
    if (!cond.length) this.fail();
    const body = this.parseLoopBody();
    return { type: kind, cond, body, redirects: this.parseRedirects(), line };
  }

  private parseCase(): Command {
    const line = this.next().line;
    const w = this.next();
    if (w.kind !== 'word') this.fail(w);
    this.skipNewlines();
    this.expectWord('in');
    const items: Case['items'] = [];
    for (;;) {
      this.skipNewlines();
      if (this.isWord('esac')) break;
      if (this.isOp('(')) this.next();
      const patterns: Word[] = [];
      for (;;) {
        const p = this.next();
        if (p.kind !== 'word') this.fail(p);
        patterns.push(p.parts!);
        if (!this.isOp('|')) break;
        this.next();
      }
      if (!this.isOp(')')) this.fail();
      this.next();
      const body = this.parseList(['esac']);
      let fallthrough: Case['items'][number]['fallthrough'] = ';;';
      const t = this.peek();
      if (t.kind === 'op' && (t.value === ';;' || t.value === ';&' || t.value === ';;&')) {
        fallthrough = this.next().value as typeof fallthrough;
      } else if (!this.isWord('esac')) this.fail();
      items.push({ patterns, body, fallthrough });
    }
    this.expectWord('esac');
    return { type: 'case', word: w.parts!, items, redirects: this.parseRedirects(), line };
  }

  private parseCond(): Command {
    const line = this.next().line;
    const items: Array<{ op?: string; word?: Word; raw?: string }> = [];
    for (;;) {
      const t = this.next();
      if (t.kind === 'eof') this.fail(t);
      if (t.kind === 'newline') continue;
      if (t.kind === 'word') {
        if (literal(t) === ']]') break;
        items.push({ word: t.parts, raw: literal(t) ?? undefined });
      } else if (t.kind === 'op' && ['&&', '||', '(', ')', '<', '>'].includes(t.value)) items.push({ op: t.value });
      else this.fail(t);
    }
    let i = 0;
    const bad: () => never = () => {
      throw new ShellSyntaxError('syntax error in conditional expression', false, line);
    };
    const isBin = (k: number) => {
      const x = items[k];
      return !!x && (x.op === '<' || x.op === '>' || (!!x.raw && BINARY.has(x.raw)));
    };
    const or = (): CondExpr => {
      let left = and();
      while (items[i]?.op === '||') {
        i++;
        left = { kind: 'or', left, right: and() };
      }
      return left;
    };
    const and = (): CondExpr => {
      let left = not();
      while (items[i]?.op === '&&') {
        i++;
        left = { kind: 'and', left, right: not() };
      }
      return left;
    };
    const not = (): CondExpr => {
      if (items[i]?.raw === '!' && items[i + 1]) {
        i++;
        return { kind: 'not', expr: not() };
      }
      return primary();
    };
    const primary = (): CondExpr => {
      const x = items[i];
      if (!x) bad();
      if (x.op === '(') {
        i++;
        const e = or();
        if (items[i]?.op !== ')') bad();
        i++;
        return e;
      }
      if (!x.word) bad();
      if (x.raw && UNARY.has(x.raw) && items[i + 1]?.word && !isBin(i + 1)) {
        i += 2;
        return { kind: 'unary', op: x.raw, arg: items[i - 1].word! };
      }
      if (isBin(i + 1)) {
        const op = items[i + 1].op ?? items[i + 1].raw!;
        const right = items[i + 2]?.word;
        if (!right) bad();
        i += 3;
        return { kind: 'binary', op, left: x.word, right };
      }
      i++;
      return { kind: 'word', word: x.word };
    };
    if (!items.length) bad();
    const expr = or();
    if (i !== items.length) bad();
    return { type: 'cond', expr, redirects: this.parseRedirects(), line };
  }

  private parseRedirects(): Redirect[] {
    const out: Redirect[] = [];
    while (this.peek().kind === 'op' && REDIRECT_OPS.has(this.peek().value)) out.push(this.parseRedirect());
    return out;
  }

  private parseRedirect(): Redirect {
    const t = this.next();
    const op = t.value as Redirect['op'];
    if (t.heredoc) return { fd: t.fd ?? null, op, target: [], heredoc: t.heredoc };
    const target = this.next();
    if (target.kind === 'eof') throw new ShellSyntaxError("syntax error near unexpected token `newline'", false, target.line);
    if (target.kind !== 'word') this.fail(target);
    return { fd: t.fd ?? null, op, target: target.parts! };
  }

  private parseSimple(): SimpleCommand {
    const cmd: SimpleCommand = { type: 'simple', assigns: [], words: [], redirects: [], line: this.peek().line };
    for (;;) {
      const t = this.peek();
      if (t.kind === 'op' && REDIRECT_OPS.has(t.value)) {
        cmd.redirects.push(this.parseRedirect());
        continue;
      }
      if (t.kind !== 'word') break;
      const first = cmd.words[0];
      const declaring = first?.length === 1 && first[0].quoted === 'none' && DECLARE.has(first[0].text);
      const m = !first || declaring ? ASSIGN.exec(t.value) : null;
      this.next();
      if (m && cmd.words.length === 0) {
        cmd.assigns.push(this.assignment(t, m));
        continue;
      }
      cmd.words.push(t.parts!);
      if (m && t.value.length === m[0].length && this.isOp('(') && this.peek().pos === t.end) {
        (cmd.arrays ??= new Map()).set(cmd.words.length - 1, this.arrayLiteral());
      }
    }
    if (!cmd.words.length && !cmd.assigns.length && !cmd.redirects.length) this.fail();
    // 語のあとの ( は、そこで構文エラー (続きの入力は待たない。curl …?q=<script>alert(1)</script>)。
    // 語が 1 つだけなら関数の定義の始まりとして読むので、( の次で止まる (f(x) は x)
    // (f( で行が終われば newline: 続きは待たない)
    if (this.isOp('(')) {
      const at = cmd.words.length === 1 && !cmd.assigns.length && !cmd.redirects.length ? this.peek(1) : this.peek();
      if (at.kind === 'eof') throw new ShellSyntaxError("syntax error near unexpected token `newline'", false, at.line);
      this.fail(at);
    }
    return cmd;
  }

  private assignment(t: Token, m: RegExpExecArray): Assign {
    const a: Assign = { name: m[1], append: m[3] === '+', value: readWord(t.value, m[0].length, 'all').parts };
    if (m[2] !== undefined) a.index = readWord(m[2], 0, 'all').parts;
    if (t.value.length === m[0].length && this.isOp('(') && this.peek().pos === t.end && m[2] === undefined) a.array = this.arrayLiteral();
    return a;
  }

  private arrayLiteral(): Word[] {
    this.next();
    const elems: Word[] = [];
    for (;;) {
      this.skipNewlines();
      const t = this.next();
      if (t.kind === 'op' && t.value === ')') return elems;
      if (t.kind !== 'word') this.fail(t);
      elems.push(t.parts!);
    }
  }
}

/** for (( a; b; c )) の 3 つに分ける (括弧の中の ; は分けない) */
function splitTop(s: string): string[] {
  const out = [''];
  let depth = 0;
  for (const c of s) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ';' && depth === 0) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim());
}
