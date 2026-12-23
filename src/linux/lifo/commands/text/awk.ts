/* awk (POSIX awk。Ubuntu の既定の mawk と同じふるまいを目指す)。Lifo の awk.ts は print しか無かったので作り直した。
   パターンと範囲、BEGIN / END、変数の累積 ({s+=$1} END {print s})、配列と for (k in a)、if / while / for / do、
   printf、-F と FS / OFS / ORS / NR / NF / FNR / $NF、フィールドへの代入、組み込み関数 (length substr index split sub gsub match
   sprintf tolower toupper int sqrt exp log sin cos atan2 rand srand)、getline、"cmd" | getline、print > "file"、-v、-f */
import { resolve } from '../../utils/path.js';
import { CLASSES } from '../../utils/glob.js';
import { formatPrintf } from '../io/printf.js';
import type { Command, CommandContext } from '../types.js';

// ─── 字句 ───

type TokKind = 'num' | 'str' | 're' | 'name' | 'func' | 'builtin' | 'kw' | 'op' | 'nl' | 'eof';
interface Tok {
  k: TokKind;
  v: string;
  n?: number;
  line: number;
}

const KEYWORDS = new Set(['BEGIN', 'END', 'function', 'func', 'if', 'else', 'while', 'for', 'do', 'break', 'continue', 'next', 'nextfile', 'exit', 'return', 'delete', 'getline', 'print', 'printf', 'in']);
const BUILTINS = new Set(['length', 'substr', 'index', 'split', 'sub', 'gsub', 'match', 'sprintf', 'tolower', 'toupper', 'int', 'sqrt', 'exp', 'log', 'sin', 'cos', 'atan2', 'rand', 'srand', 'system', 'close', 'fflush']);
const OPS = ['**=', '+=', '-=', '*=', '/=', '%=', '^=', '==', '<=', '>=', '!=', '++', '--', '&&', '||', '!~', '**', '>>', '{', '}', '(', ')', '[', ']', ';', ',', '+', '-', '*', '/', '%', '^', '!', '>', '<', '|', '?', ':', '~', '$', '='];
const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', '/': '/', a: '\x07', b: '\b', f: '\f', v: '\v' };

class AwkError extends Error {}

function unescape(s: string): string {
  return s.replace(/\\([0-7]{1,3}|.)/g, (_, c: string) => (/^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : ESC[c] ?? '\\' + c));
}

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let line = 1;
  const operand = () => {
    const t = out.at(-1);
    return !!t && (t.k === 'num' || t.k === 'str' || t.k === 'name' || t.k === 're' || (t.k === 'builtin' && t.v === 'length') || (t.k === 'op' && [')', ']', '$', '++', '--'].includes(t.v)) || (t.k === 'kw' && t.v === 'getline'));
  };
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '\\' && src[i + 1] === '\n') { i += 2; line++; continue; }
    if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '\n') { out.push({ k: 'nl', v: '\n', line }); line++; i++; continue; }
    if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\\' && j + 1 < src.length) { s += src[j] + src[j + 1]; j += 2; continue; }
        if (src[j] === '\n') throw new AwkError(`line ${line}: runaway string constant "${s.slice(0, 10)} ...`);
        s += src[j++];
      }
      if (j >= src.length) throw new AwkError(`line ${line}: runaway string constant "${s.slice(0, 10)} ...`);
      out.push({ k: 'str', v: unescape(s), line });
      i = j + 1;
      continue;
    }
    if (c === '/' && !operand()) {
      let j = i + 1;
      let s = '';
      let inBracket = false;
      while (j < src.length && (src[j] !== '/' || inBracket)) {
        if (src[j] === '\n') throw new AwkError(`line ${line}: runaway regular expression /${s.slice(0, 10)} ...`);
        if (src[j] === '\\' && j + 1 < src.length) { s += src[j + 1] === '/' ? '/' : src[j] + src[j + 1]; j += 2; continue; }
        if (src[j] === '[') inBracket = true;
        else if (src[j] === ']') inBracket = false;
        s += src[j++];
      }
      if (j >= src.length) throw new AwkError(`line ${line}: runaway regular expression /${s.slice(0, 10)} ...`);
      out.push({ k: 're', v: s, line });
      i = j + 1;
      continue;
    }
    const num = /^(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/.exec(src.slice(i));
    if (num) {
      out.push({ k: 'num', v: num[0], n: Number(num[0]), line });
      i += num[0].length;
      continue;
    }
    const id = /^[A-Za-z_]\w*/.exec(src.slice(i));
    if (id) {
      const w = id[0];
      i += w.length;
      if (KEYWORDS.has(w)) out.push({ k: 'kw', v: w === 'func' ? 'function' : w, line });
      else if (BUILTINS.has(w)) out.push({ k: 'builtin', v: w, line });
      else out.push({ k: src[i] === '(' ? 'func' : 'name', v: w, line });
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new AwkError(`line ${line}: syntax error at or near ${c}`);
    out.push({ k: 'op', v: op, line });
    i += op.length;
  }
  out.push({ k: 'eof', v: 'end of file', line });
  return out;
}

// ─── 構文 ───

type Expr =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 're'; re: string }
  | { k: 'var'; name: string }
  | { k: 'field'; e: Expr }
  | { k: 'idx'; name: string; keys: Expr[] }
  | { k: 'assign'; op: string; target: Expr; e: Expr }
  | { k: 'cond'; c: Expr; a: Expr; b: Expr }
  | { k: 'and' | 'or'; a: Expr; b: Expr }
  | { k: 'in'; keys: Expr[]; name: string }
  | { k: 'match'; neg: boolean; a: Expr; b: Expr }
  | { k: 'bin'; op: string; a: Expr; b: Expr }
  | { k: 'cat'; a: Expr; b: Expr }
  | { k: 'un'; op: string; e: Expr }
  | { k: 'incdec'; op: string; prefix: boolean; target: Expr }
  | { k: 'call'; name: string; args: Expr[] }
  | { k: 'builtin'; name: string; args: Expr[] }
  | { k: 'getline'; target?: Expr; file?: Expr; cmd?: Expr }
  | { k: 'group'; list: Expr[] };

type Stmt =
  | { k: 'print' | 'printf'; args: Expr[]; redir?: { op: string; e: Expr } }
  | { k: 'expr'; e: Expr }
  | { k: 'if'; c: Expr; a: Stmt; b?: Stmt }
  | { k: 'while'; c: Expr; body: Stmt }
  | { k: 'do'; body: Stmt; c: Expr }
  | { k: 'for'; init?: Stmt; c?: Expr; step?: Stmt; body: Stmt }
  | { k: 'forin'; v: Expr; arr: string; body: Stmt }
  | { k: 'block'; body: Stmt[] }
  | { k: 'next' | 'nextfile' | 'break' | 'continue' }
  | { k: 'exit' | 'return'; e?: Expr }
  | { k: 'delete'; name: string; keys?: Expr[] };

interface Item {
  pattern?: Expr | 'BEGIN' | 'END';
  range?: [Expr, Expr];
  body?: Stmt[];
  inRange?: boolean;
}

interface Program {
  items: Item[];
  funcs: Map<string, { params: string[]; body: Stmt[] }>;
}

class Parser {
  private i = 0;
  constructor(private t: Tok[]) {}

  private peek(o = 0): Tok {
    return this.t[Math.min(this.i + o, this.t.length - 1)];
  }
  private is(v: string, k?: TokKind): boolean {
    const t = this.peek();
    return t.v === v && (k ? t.k === k : t.k === 'op' || t.k === 'kw');
  }
  private next(): Tok {
    return this.t[this.i++] ?? this.t[this.t.length - 1];
  }
  private fail(): never {
    const t = this.peek();
    throw new AwkError(`line ${t.line}: syntax error at or near ${t.k === 'nl' ? 'end of line' : t.v}`);
  }
  private expect(v: string): void {
    if (!this.is(v)) this.fail();
    this.next();
  }
  private nls(): void {
    while (this.peek().k === 'nl') this.next();
  }
  private terms(): void {
    while (this.peek().k === 'nl' || this.is(';')) this.next();
  }

  program(): Program {
    const items: Item[] = [];
    const funcs: Program['funcs'] = new Map();
    this.terms();
    while (this.peek().k !== 'eof') {
      if (this.is('function')) {
        this.next();
        const name = this.next();
        if (name.k !== 'name' && name.k !== 'func') this.fail();
        this.expect('(');
        const params: string[] = [];
        while (!this.is(')')) {
          const p = this.next();
          if (p.k !== 'name') this.fail();
          params.push(p.v);
          if (this.is(',')) {
            this.next();
            this.nls();
          }
        }
        this.next();
        this.nls();
        funcs.set(name.v, { params, body: this.block() });
      } else if (this.is('BEGIN') || this.is('END')) {
        const pattern = this.next().v as 'BEGIN' | 'END';
        this.nls();
        items.push({ pattern, body: this.block() });
      } else {
        const item: Item = {};
        if (!this.is('{')) {
          const a = this.expr();
          if (this.is(',')) {
            this.next();
            this.nls();
            item.range = [a, this.expr()];
          } else item.pattern = a;
        }
        if (this.is('{')) item.body = this.block();
        items.push(item);
      }
      this.terms();
    }
    return { items, funcs };
  }

  private block(): Stmt[] {
    this.expect('{');
    const body: Stmt[] = [];
    this.terms();
    while (!this.is('}')) {
      if (this.peek().k === 'eof') this.fail();
      body.push(this.stmt());
      this.terms();
    }
    this.next();
    return body;
  }

  private endSimple(): void {
    const t = this.peek();
    if (t.k === 'nl' || this.is(';')) this.next();
    else if (!this.is('}') && t.k !== 'eof') this.fail();
  }

  private stmt(): Stmt {
    const t = this.peek();
    if (this.is('{')) return { k: 'block', body: this.block() };
    if (t.k === 'kw') {
      switch (t.v) {
        case 'if': {
          this.next();
          this.expect('(');
          const c = this.expr();
          this.expect(')');
          this.nls();
          const a = this.stmt();
          const save = this.i;
          this.terms();
          if (this.is('else')) {
            this.next();
            this.nls();
            return { k: 'if', c, a, b: this.stmt() };
          }
          this.i = save;
          return { k: 'if', c, a };
        }
        case 'while': {
          this.next();
          this.expect('(');
          const c = this.expr();
          this.expect(')');
          if (this.is(';')) {
            this.next();
            return { k: 'while', c, body: { k: 'block', body: [] } };
          }
          this.nls();
          return { k: 'while', c, body: this.stmt() };
        }
        case 'do': {
          this.next();
          this.nls();
          const body = this.stmt();
          this.terms();
          if (!this.is('while')) this.fail();
          this.next();
          this.expect('(');
          const c = this.expr();
          this.expect(')');
          this.endSimple();
          return { k: 'do', body, c };
        }
        case 'for': {
          this.next();
          this.expect('(');
          if (this.peek().k === 'name' && this.peek(1).v === 'in' && this.peek(1).k === 'kw' && this.peek(2).k === 'name' && this.peek(3).v === ')') {
            const v = { k: 'var' as const, name: this.next().v };
            this.next();
            const arr = this.next().v;
            this.next();
            this.nls();
            return { k: 'forin', v, arr, body: this.stmt() };
          }
          const init = this.is(';') ? undefined : { k: 'expr' as const, e: this.expr() };
          this.expect(';');
          this.nls();
          const c = this.is(';') ? undefined : this.expr();
          this.expect(';');
          this.nls();
          const step = this.is(')') ? undefined : { k: 'expr' as const, e: this.expr() };
          this.expect(')');
          if (this.is(';')) {
            this.next();
            return { k: 'for', init, c, step, body: { k: 'block', body: [] } };
          }
          this.nls();
          return { k: 'for', init, c, step, body: this.stmt() };
        }
        case 'next':
        case 'nextfile':
        case 'break':
        case 'continue':
          this.next();
          this.endSimple();
          return { k: t.v };
        case 'exit':
        case 'return': {
          this.next();
          const e = this.peek().k === 'nl' || this.is(';') || this.is('}') ? undefined : this.expr();
          this.endSimple();
          return { k: t.v, e };
        }
        case 'delete': {
          this.next();
          const name = this.next();
          if (name.k !== 'name') this.fail();
          let keys: Expr[] | undefined;
          if (this.is('[')) {
            this.next();
            keys = this.exprList(']');
          }
          this.endSimple();
          return { k: 'delete', name: name.v, keys };
        }
        case 'print':
        case 'printf': {
          this.next();
          let args: Expr[] = [];
          if (!(this.peek().k === 'nl' || this.is(';') || this.is('}') || this.is('>') || this.is('>>') || this.is('|'))) {
            args = [this.expr(true)];
            while (this.is(',')) {
              this.next();
              this.nls();
              args.push(this.expr(true));
            }
          }
          if (args.length === 1 && args[0].k === 'group') args = args[0].list;
          let redir: { op: string; e: Expr } | undefined;
          if (this.is('>') || this.is('>>') || this.is('|')) redir = { op: this.next().v, e: this.concat() };
          this.endSimple();
          return { k: t.v, args, redir };
        }
      }
    }
    if (this.is(';')) {
      this.next();
      return { k: 'block', body: [] };
    }
    const e = this.expr();
    this.endSimple();
    return { k: 'expr', e };
  }

  private exprList(close: string): Expr[] {
    const list = [this.expr()];
    while (this.is(',')) {
      this.next();
      this.nls();
      list.push(this.expr());
    }
    this.expect(close);
    return list;
  }

  /** noGt: print の引数 (> はリダイレクト) */
  expr(noGt = false): Expr {
    return this.ternary(noGt);
  }

  private ternary(noGt: boolean): Expr {
    const c = this.or(noGt);
    if (this.is('?')) {
      this.next();
      this.nls();
      const a = this.ternary(noGt);
      this.nls();
      this.expect(':');
      this.nls();
      return { k: 'cond', c, a, b: this.ternary(noGt) };
    }
    if (this.peek().k === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '^=', '**='].includes(this.peek().v) && (c.k === 'var' || c.k === 'field' || c.k === 'idx')) {
      const op = this.next().v;
      this.nls();
      return { k: 'assign', op: op === '**=' ? '^=' : op, target: c, e: this.ternary(noGt) };
    }
    return c;
  }
  private or(noGt: boolean): Expr {
    let a = this.and(noGt);
    while (this.is('||')) {
      this.next();
      this.nls();
      a = { k: 'or', a, b: this.and(noGt) };
    }
    return a;
  }
  private and(noGt: boolean): Expr {
    let a = this.inExpr(noGt);
    while (this.is('&&')) {
      this.next();
      this.nls();
      a = { k: 'and', a, b: this.inExpr(noGt) };
    }
    return a;
  }
  private inExpr(noGt: boolean): Expr {
    let a = this.matchExpr(noGt);
    while (this.is('in') && this.peek().k === 'kw') {
      this.next();
      const name = this.next();
      if (name.k !== 'name') this.fail();
      a = { k: 'in', keys: a.k === 'group' ? a.list : [a], name: name.v };
    }
    return a;
  }
  private matchExpr(noGt: boolean): Expr {
    let a = this.compare(noGt);
    while (this.is('~') || this.is('!~')) {
      const neg = this.next().v === '!~';
      a = { k: 'match', neg, a, b: this.compare(noGt) };
    }
    return a;
  }
  private compare(noGt: boolean): Expr {
    const a = this.concat();
    const t = this.peek();
    if (t.k === 'op' && ['<', '<=', '!=', '==', '>=', '>'].includes(t.v) && !(noGt && t.v === '>')) {
      this.next();
      return { k: 'bin', op: t.v, a, b: this.concat() };
    }
    return a;
  }
  private concat(): Expr {
    let a = this.additive();
    for (;;) {
      if (this.is('|') && this.peek(1).v === 'getline') {
        this.next();
        this.next();
        const target = this.peek().k === 'name' || this.is('$') ? this.primaryLvalue() : undefined;
        a = { k: 'getline', cmd: a, target };
        continue;
      }
      const t = this.peek();
      const starts = t.k === 'num' || t.k === 'str' || t.k === 're' || t.k === 'name' || t.k === 'func' || t.k === 'builtin' || (t.k === 'op' && ['$', '(', '++', '--'].includes(t.v));
      if (!starts) break;
      a = { k: 'cat', a, b: this.additive() };
    }
    return a;
  }
  private additive(): Expr {
    let a = this.mul();
    while (this.is('+') || this.is('-')) {
      const op = this.next().v;
      a = { k: 'bin', op, a, b: this.mul() };
    }
    return a;
  }
  private mul(): Expr {
    let a = this.unary();
    while (this.is('*') || this.is('/') || this.is('%')) {
      const op = this.next().v;
      a = { k: 'bin', op, a, b: this.unary() };
    }
    return a;
  }
  private unary(): Expr {
    if (this.is('!') || this.is('-') || this.is('+')) {
      const op = this.next().v;
      return { k: 'un', op, e: this.unary() };
    }
    return this.power();
  }
  private power(): Expr {
    const a = this.postfix();
    if (this.is('^') || this.is('**')) {
      this.next();
      return { k: 'bin', op: '^', a, b: this.unaryPow() };
    }
    return a;
  }
  private unaryPow(): Expr {
    if (this.is('-') || this.is('+') || this.is('!')) {
      const op = this.next().v;
      return { k: 'un', op, e: this.unaryPow() };
    }
    return this.power();
  }
  private postfix(): Expr {
    if (this.is('++') || this.is('--')) {
      const op = this.next().v;
      return { k: 'incdec', op, prefix: true, target: this.primaryLvalue() };
    }
    const a = this.primary();
    if ((a.k === 'var' || a.k === 'field' || a.k === 'idx') && (this.is('++') || this.is('--'))) return { k: 'incdec', op: this.next().v, prefix: false, target: a };
    return a;
  }
  private primaryLvalue(): Expr {
    const a = this.primary();
    if (a.k !== 'var' && a.k !== 'field' && a.k !== 'idx') this.fail();
    return a;
  }
  private primary(): Expr {
    const t = this.next();
    switch (t.k) {
      case 'num': return { k: 'num', v: t.n! };
      case 'str': return { k: 'str', v: t.v };
      case 're': return { k: 're', re: t.v };
      case 'name':
        if (this.is('[')) {
          this.next();
          return { k: 'idx', name: t.v, keys: this.exprList(']') };
        }
        return { k: 'var', name: t.v };
      case 'func': {
        this.expect('(');
        const args = this.is(')') ? [] : this.exprList(')');
        if (args.length === 0) this.next();
        return { k: 'call', name: t.v, args };
      }
      case 'builtin': {
        if (!this.is('(')) {
          if (t.v === 'length') return { k: 'builtin', name: 'length', args: [] };
          this.fail();
        }
        this.next();
        if (this.is(')')) {
          this.next();
          return { k: 'builtin', name: t.v, args: [] };
        }
        return { k: 'builtin', name: t.v, args: this.exprList(')') };
      }
      case 'kw':
        if (t.v === 'getline') {
          const target = this.peek().k === 'name' || this.is('$') ? this.primaryLvalue() : undefined;
          if (this.is('<')) {
            this.next();
            return { k: 'getline', target, file: this.concatNoGetline() };
          }
          return { k: 'getline', target };
        }
        break;
      case 'op':
        if (t.v === '$') {
          if (this.is('++') || this.is('--')) return { k: 'field', e: this.postfix() };
          if (this.is('-')) {
            this.next();
            return { k: 'field', e: { k: 'un', op: '-', e: this.primary() } };
          }
          return { k: 'field', e: this.primary() };
        }
        if (t.v === '(') {
          const list = [this.expr()];
          while (this.is(',')) {
            this.next();
            this.nls();
            list.push(this.expr());
          }
          this.expect(')');
          return list.length > 1 || this.is('in') ? { k: 'group', list } : list[0];
        }
        if (t.v === '-' || t.v === '+' || t.v === '!') return { k: 'un', op: t.v, e: this.unary() };
    }
    this.i--;
    this.fail();
  }
  private concatNoGetline(): Expr {
    return this.primary();
  }
}

// ─── 値 ───

/** 入力から来た文字列 (数に見えれば数として比べる) */
class StrNum {
  constructor(readonly s: string) {}
}
type Val = string | number | StrNum;
const NUMERIC = /^\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?\s*$/;

function toNum(v: Val): number {
  const s = typeof v === 'number' ? null : typeof v === 'string' ? v : v.s;
  if (s === null) return v as number;
  const m = /^\s*[-+]?(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/.exec(s);
  if (!m) return 0;
  return /0[xX]/.test(m[0]) ? 0 : Number(m[0]);
}

function numStr(n: number, fmt: string): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e16) return String(n);
  if (Number.isNaN(n)) return 'nan';
  if (!Number.isFinite(n)) return n > 0 ? 'inf' : '-inf';
  return formatPrintf(fmt, [String(n)]).out;
}

class Exit {
  constructor(readonly code: number) {}
}
class Next {}
class NextFile {}
class Break {}
class Continue {}
class Return {
  constructor(readonly v: Val) {}
}

// ─── 実行 ───

class Runtime {
  vars = new Map<string, Val | Map<string, Val>>();
  fields: Val[] = [new StrNum('')];
  nf = 0;
  private frames: Array<Map<string, Val | Map<string, Val>>> = [];
  private outputs = new Map<string, string>();
  private readers = new Map<string, string[]>();
  private reCache = new Map<string, RegExp>();
  private seed = 0;
  private ticks = 0;
  private nextRecord: () => Promise<string | null> = async () => null;

  constructor(private p: Program, private ctx: CommandContext) {
    for (const [k, v] of Object.entries({ FS: ' ', OFS: ' ', ORS: '\n', RS: '\n', NR: 0, NF: 0, FNR: 0, SUBSEP: '\x1c', CONVFMT: '%.6g', OFMT: '%.6g', RSTART: 0, RLENGTH: -1, FILENAME: '' })) this.vars.set(k, v);
    this.vars.set('ENVIRON', new Map(Object.entries(ctx.env).map(([k, v]) => [k, new StrNum(v)])));
  }

  str(v: Val): string {
    if (typeof v === 'string') return v;
    if (v instanceof StrNum) return v.s;
    return numStr(v, this.sget('CONVFMT'));
  }
  private outStr(v: Val): string {
    return typeof v === 'number' ? numStr(v, this.sget('OFMT')) : this.str(v);
  }
  private sget(name: string): string {
    return this.str(this.getVar(name));
  }

  private regex(src: string): RegExp {
    let re = this.reCache.get(src);
    if (!re) {
      try {
        re = new RegExp(src.replace(/\[:([a-z]+):\]/g, (m, c: string) => CLASSES[c] ?? m));
      } catch {
        throw new AwkError(`regular expression compile failed (missing operand)\n${src}`);
      }
      this.reCache.set(src, re);
    }
    return re;
  }
  private async toRegex(e: Expr): Promise<RegExp> {
    return e.k === 're' ? this.regex(e.re) : this.regex(this.str(await this.eval(e)));
  }

  // ─── 変数 ───

  private scope(name: string): Map<string, Val | Map<string, Val>> {
    const f = this.frames.at(-1);
    return f && f.has(name) ? f : this.vars;
  }
  private getVar(name: string): Val {
    if (name === 'NF') return this.nf;
    const v = this.scope(name).get(name);
    if (v instanceof Map) throw new AwkError(`can't use array ${name} in scalar context`);
    return v ?? '';
  }
  setVar(name: string, v: Val): void {
    if (name === 'NF') {
      this.nf = Math.max(0, Math.trunc(toNum(v)));
      this.fields.length = this.nf + 1;
      for (let k = 1; k <= this.nf; k++) this.fields[k] ??= '';
      this.rebuild();
      return;
    }
    const s = this.scope(name);
    if (s.get(name) instanceof Map) throw new AwkError(`can't assign to ${name}; it's an array name.`);
    s.set(name, v);
  }
  private array(name: string): Map<string, Val> {
    const s = this.scope(name);
    let a = s.get(name);
    if (a === undefined || a === '') {
      a = new Map();
      s.set(name, a);
    }
    if (!(a instanceof Map)) throw new AwkError(`can't use scalar ${name} as array`);
    return a;
  }
  private async key(keys: Expr[]): Promise<string> {
    const parts: string[] = [];
    for (const k of keys) parts.push(this.str(await this.eval(k)));
    return parts.join(this.sget('SUBSEP'));
  }

  // ─── フィールド ───

  private setRecord(s: string): void {
    this.fields = [new StrNum(s)];
    const parts = this.split(s, this.getVar('FS'));
    parts.forEach((p, k) => (this.fields[k + 1] = new StrNum(p)));
    this.nf = parts.length;
  }
  private split(s: string, fsv: Val): string[] {
    const fs = this.str(fsv);
    if (fs === ' ') return s.trim() ? s.trim().split(/[ \t\n]+/) : [];
    if (s === '') return [];
    if (fs.length === 1 && fs !== '\\') return s.split(fs);
    return s.split(this.regex(fs));
  }
  private getField(i: number): Val {
    if (i < 0) throw new AwkError(`trying to access out of range field ${i}`);
    return this.fields[i] ?? '';
  }
  private setField(i: number, v: Val): void {
    if (i === 0) {
      this.setRecord(this.str(v));
      return;
    }
    for (let k = this.nf + 1; k < i; k++) this.fields[k] = '';
    this.fields[i] = v;
    if (i > this.nf) this.nf = i;
    this.rebuild();
  }
  private rebuild(): void {
    this.fields[0] = new StrNum(this.fields.slice(1, this.nf + 1).map((f) => this.outStr(f ?? '')).join(this.sget('OFS')));
  }

  private async assignTo(target: Expr, v: Val): Promise<Val> {
    if (target.k === 'var') this.setVar(target.name, v);
    else if (target.k === 'field') this.setField(Math.trunc(toNum(await this.eval(target.e))), v);
    else if (target.k === 'idx') this.array(target.name).set(await this.key(target.keys), v);
    return v;
  }

  // ─── 評価 ───

  private compare(a: Val, b: Val): number {
    const isNum = (v: Val) => typeof v === 'number' || (v instanceof StrNum && NUMERIC.test(v.s));
    if (isNum(a) && isNum(b)) {
      const x = toNum(a);
      const y = toNum(b);
      return x < y ? -1 : x > y ? 1 : 0;
    }
    const x = this.str(a);
    const y = this.str(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }

  private async eval(e: Expr): Promise<Val> {
    switch (e.k) {
      case 'num': return e.v;
      case 'str': return e.v;
      case 're': return this.regex(e.re).test(this.str(this.getField(0))) ? 1 : 0;
      case 'var': return this.getVar(e.name);
      case 'field': return this.getField(Math.trunc(toNum(await this.eval(e.e))));
      case 'idx': {
        const a = this.array(e.name);
        const k = await this.key(e.keys);
        if (!a.has(k)) a.set(k, '');
        return a.get(k)!;
      }
      case 'group': {
        let v: Val = '';
        for (const x of e.list) v = await this.eval(x);
        return v;
      }
      case 'assign': {
        const v = await this.eval(e.e);
        if (e.op === '=') return this.assignTo(e.target, v);
        return this.assignTo(e.target, this.arith(e.op.slice(0, -1), toNum(await this.eval(e.target)), toNum(v)));
      }
      case 'cond': return this.truthy(await this.eval(e.c)) ? this.eval(e.a) : this.eval(e.b);
      case 'and': return this.truthy(await this.eval(e.a)) && this.truthy(await this.eval(e.b)) ? 1 : 0;
      case 'or': return this.truthy(await this.eval(e.a)) || this.truthy(await this.eval(e.b)) ? 1 : 0;
      case 'in': return this.array(e.name).has(await this.key(e.keys)) ? 1 : 0;
      case 'match': {
        const s = this.str(await this.eval(e.a));
        return (await this.toRegex(e.b)).test(s) !== e.neg ? 1 : 0;
      }
      case 'bin': {
        const a = await this.eval(e.a);
        const b = await this.eval(e.b);
        if (['<', '<=', '!=', '==', '>=', '>'].includes(e.op)) {
          const c = this.compare(a, b);
          const r = e.op === '<' ? c < 0 : e.op === '<=' ? c <= 0 : e.op === '!=' ? c !== 0 : e.op === '==' ? c === 0 : e.op === '>=' ? c >= 0 : c > 0;
          return r ? 1 : 0;
        }
        return this.arith(e.op, toNum(a), toNum(b));
      }
      case 'cat': return this.str(await this.eval(e.a)) + this.str(await this.eval(e.b));
      case 'un': {
        const v = await this.eval(e.e);
        return e.op === '!' ? (this.truthy(v) ? 0 : 1) : e.op === '-' ? -toNum(v) : toNum(v);
      }
      case 'incdec': {
        const old = toNum(await this.eval(e.target));
        const v = e.op === '++' ? old + 1 : old - 1;
        await this.assignTo(e.target, v);
        return e.prefix ? v : old;
      }
      case 'call': return this.call(e.name, e.args);
      case 'builtin': return this.builtin(e.name, e.args);
      case 'getline': return this.getline(e);
    }
  }

  private truthy(v: Val): boolean {
    if (typeof v === 'number') return v !== 0;
    if (typeof v === 'string') return v !== '';
    return NUMERIC.test(v.s) ? toNum(v) !== 0 : v.s !== '';
  }

  private arith(op: string, a: number, b: number): number {
    switch (op) {
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      case '/':
        if (b === 0) throw new AwkError('division by zero');
        return a / b;
      case '%':
        if (b === 0) throw new AwkError('division by zero in %');
        return a % b;
      case '^': return a ** b;
    }
    throw new AwkError(`bad operator ${op}`);
  }

  private async call(name: string, args: Expr[]): Promise<Val> {
    const f = this.p.funcs.get(name);
    if (!f) throw new AwkError(`function ${name} never defined`);
    if (this.frames.length > 500) throw new AwkError('function call nesting too deep');
    const frame = new Map<string, Val | Map<string, Val>>();
    for (const [k, p] of f.params.entries()) {
      const a = args[k];
      if (!a) frame.set(p, '');
      else if (a.k === 'var' && this.scope(a.name).get(a.name) instanceof Map) frame.set(p, this.scope(a.name).get(a.name)!);
      else if (a.k === 'var' && !this.scope(a.name).has(a.name)) {
        // まだ使っていない名前は、関数の中で配列として使われるかもしれない (渡した側にも残す)
        const m = new Map<string, Val>();
        this.scope(a.name).set(a.name, m);
        frame.set(p, m);
      } else frame.set(p, await this.eval(a));
    }
    this.frames.push(frame);
    try {
      await this.block(f.body);
      return '';
    } catch (e) {
      if (e instanceof Return) return e.v;
      throw e;
    } finally {
      this.frames.pop();
    }
  }

  private async builtin(name: string, args: Expr[]): Promise<Val> {
    const s = async (k: number) => this.str(await this.eval(args[k]));
    const n = async (k: number) => toNum(await this.eval(args[k]));
    switch (name) {
      case 'length': {
        if (!args.length) return [...this.str(this.getField(0))].length;
        const a = args[0];
        if (a.k === 'var' && this.scope(a.name).get(a.name) instanceof Map) return (this.scope(a.name).get(a.name) as Map<string, Val>).size;
        return [...(await s(0))].length;
      }
      case 'substr': {
        const str = [...(await s(0))];
        const m = Math.round(await n(1));
        const len = args.length > 2 ? Math.round(await n(2)) : Infinity;
        const from = Math.max(1, m);
        const to = len === Infinity ? str.length + 1 : Math.min(str.length + 1, m + len);
        return to <= from ? '' : str.slice(from - 1, to - 1).join('');
      }
      case 'index': return (await s(0)).indexOf(await s(1)) + 1;
      case 'split': {
        const a = args[1];
        if (a?.k !== 'var') throw new AwkError('split: second argument must be an array');
        const text = await s(0);
        const arr = this.array(a.name);
        arr.clear();
        const parts = args.length > 2 && args[2].k === 're' ? (text === '' ? [] : text.split(this.regex(args[2].re))) : this.split(text, args.length > 2 ? await s(2) : this.getVar('FS'));
        parts.forEach((p, k) => arr.set(String(k + 1), new StrNum(p)));
        return parts.length;
      }
      case 'sub':
      case 'gsub': {
        const re = await this.toRegex(args[0]);
        const repl = await s(1);
        const target: Expr = args[2] ?? { k: 'field', e: { k: 'num', v: 0 } };
        const src = this.str(await this.eval(target));
        let count = 0;
        const result = src.replace(new RegExp(re.source, name === 'gsub' ? 'g' : ''), (m) => {
          count++;
          return repl.replace(/\\\\|\\&|&/g, (x) => (x === '&' ? m : x === '\\&' ? '&' : '\\'));
        });
        if (count) await this.assignTo(target, result);
        return count;
      }
      case 'match': {
        const str = await s(0);
        const m = (await this.toRegex(args[1])).exec(str);
        this.setVar('RSTART', m ? m.index + 1 : 0);
        this.setVar('RLENGTH', m ? m[0].length : -1);
        return m ? m.index + 1 : 0;
      }
      case 'sprintf': {
        const vals: Val[] = [];
        for (const a of args) vals.push(await this.eval(a));
        return this.sprintf(vals);
      }
      case 'tolower': return (await s(0)).toLowerCase();
      case 'toupper': return (await s(0)).toUpperCase();
      case 'int': return Math.trunc(await n(0));
      case 'sqrt': return Math.sqrt(await n(0));
      case 'exp': return Math.exp(await n(0));
      case 'log': return Math.log(await n(0));
      case 'sin': return Math.sin(await n(0));
      case 'cos': return Math.cos(await n(0));
      case 'atan2': return Math.atan2(await n(0), await n(1));
      case 'rand':
        this.seed = (this.seed * 1103515245 + 12345) % 2147483648;
        return this.seed / 2147483648;
      case 'srand': {
        const old = this.seed;
        this.seed = args.length ? Math.trunc(await n(0)) : Math.floor(Date.now() / 1000);
        return old;
      }
      case 'close':
      case 'fflush': return 0;
      case 'system': {
        if (!this.ctx.exec) return -1;
        return this.ctx.exec(['sh', '-c', await s(0)]);
      }
    }
    throw new AwkError(`unknown function ${name}`);
  }

  private sprintf(vals: Val[]): string {
    if (!vals.length) return '';
    const fmt = this.str(vals[0]);
    let out = '';
    let ai = 1;
    const re = /%([-+ #0]*)(\*|\d+)?(?:\.(\*|\d*))?([diouxXfFeEgGcs%])|%/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(fmt))) {
      out += fmt.slice(last, m.index);
      last = re.lastIndex;
      if (!m[4] || m[4] === '%') {
        out += '%';
        continue;
      }
      let width = m[2];
      let prec = m[3];
      if (width === '*') width = String(Math.trunc(toNum(vals[ai++] ?? 0)));
      if (prec === '*') prec = String(Math.trunc(toNum(vals[ai++] ?? 0)));
      const v = vals[ai++] ?? '';
      const spec = `%${m[1]}${width ?? ''}${prec !== undefined ? '.' + prec : ''}${m[4] === 'c' ? 's' : m[4]}`;
      let arg: string;
      if (m[4] === 'c') arg = typeof v === 'number' ? String.fromCharCode(v) : this.str(v).slice(0, 1);
      else if (m[4] === 's') arg = this.outStr(v);
      else if ('dioxXu'.includes(m[4])) arg = String(Math.trunc(toNum(v)));
      else arg = String(toNum(v));
      out += formatPrintf(spec, [arg]).out;
    }
    return out + fmt.slice(last);
  }

  // ─── 文 ───

  private writeOut(text: string, redir: { op: string; target: string } | undefined): void {
    if (!redir) return this.ctx.stdout.write(text);
    const t = redir.target;
    if (redir.op === '|') {
      this.outputs.set('|' + t, (this.outputs.get('|' + t) ?? '') + text);
      return;
    }
    if (t === '/dev/stdout' || t === '-') return this.ctx.stdout.write(text);
    if (t === '/dev/stderr') return this.ctx.stderr.write(text);
    const path = resolve(this.ctx.cwd, t);
    if (!this.outputs.has(path)) {
      this.outputs.set(path, '');
      if (redir.op === '>') this.ctx.vfs.writeFile(path, '');
    }
    this.ctx.vfs.appendFile(path, text);
  }

  /** パイプへの出力 (print | "sort") を最後にまとめて流す */
  private async flushPipes(): Promise<void> {
    for (const [k, text] of this.outputs) if (k.startsWith('|') && this.ctx.exec) await this.ctx.exec(['sh', '-c', k.slice(1)], { stdin: text });
  }

  private async block(body: Stmt[]): Promise<void> {
    for (const s of body) await this.exec(s);
  }

  private async exec(s: Stmt): Promise<void> {
    switch (s.k) {
      case 'print':
      case 'printf': {
        const vals: Val[] = [];
        for (const a of s.args) vals.push(await this.eval(a));
        let text: string;
        if (s.k === 'printf') {
          if (!vals.length) throw new AwkError('printf: no format');
          text = this.sprintf(vals);
        } else text = (vals.length ? vals.map((v) => this.outStr(v)).join(this.sget('OFS')) : this.str(this.getField(0))) + this.sget('ORS');
        this.writeOut(text, s.redir && { op: s.redir.op, target: this.str(await this.eval(s.redir.e)) });
        return;
      }
      case 'expr':
        await this.eval(s.e);
        return;
      case 'block':
        return this.block(s.body);
      case 'if':
        if (this.truthy(await this.eval(s.c))) await this.exec(s.a);
        else if (s.b) await this.exec(s.b);
        return;
      case 'while':
      case 'do':
      case 'for': {
        if (s.k === 'for' && s.init) await this.exec(s.init);
        let first = s.k === 'do';
        for (;;) {
          if (!first && s.c && !this.truthy(await this.eval(s.c))) break;
          first = false;
          try {
            await this.exec(s.body);
          } catch (e) {
            if (e instanceof Break) break;
            if (!(e instanceof Continue)) throw e;
          }
          if (s.k === 'for' && s.step) await this.exec(s.step);
          if (++this.ticks % 5000 === 0) {
            if (this.ctx.signal.aborted) throw new Exit(130);
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        return;
      }
      case 'forin': {
        const arr = this.array(s.arr);
        for (const k of [...arr.keys()]) {
          if (!arr.has(k)) continue;
          await this.assignTo(s.v, new StrNum(k));
          try {
            await this.exec(s.body);
          } catch (e) {
            if (e instanceof Break) break;
            if (!(e instanceof Continue)) throw e;
          }
        }
        return;
      }
      case 'next': throw new Next();
      case 'nextfile': throw new NextFile();
      case 'break': throw new Break();
      case 'continue': throw new Continue();
      case 'exit': throw new Exit(s.e ? Math.trunc(toNum(await this.eval(s.e))) : 0);
      case 'return': throw new Return(s.e ? await this.eval(s.e) : '');
      case 'delete':
        if (s.keys) this.array(s.name).delete(await this.key(s.keys));
        else this.array(s.name).clear();
        return;
    }
  }

  private async getline(e: Expr & { k: 'getline' }): Promise<Val> {
    let line: string | null;
    const take = (key: string, load: () => Promise<string>) => async () => {
      let lines = this.readers.get(key);
      if (!lines) {
        lines = (await load()).split('\n');
        if (lines.at(-1) === '') lines.pop();
        this.readers.set(key, lines);
      }
      return lines.length ? lines.shift()! : null;
    };
    if (e.cmd) {
      const cmd = this.str(await this.eval(e.cmd));
      line = await take('|' + cmd, async () => {
        let out = '';
        if (this.ctx.exec) await this.ctx.exec(['sh', '-c', cmd], { stdout: { write: (t) => (out += t) } });
        return out;
      })();
    } else if (e.file) {
      const f = this.str(await this.eval(e.file));
      try {
        line = await take(f, async () => (f === '-' || f === '/dev/stdin' ? (this.ctx.stdin ? this.ctx.stdin.readAll() : '') : this.ctx.vfs.readFileString(resolve(this.ctx.cwd, f))))();
      } catch {
        return -1;
      }
    } else {
      line = await this.nextRecord();
      if (line !== null) this.setVar('FNR', toNum(this.getVar('FNR')) + 1);
    }
    if (line === null) return 0;
    if (!e.file || !e.target) this.setVar('NR', toNum(this.getVar('NR')) + 1);
    if (e.target) await this.assignTo(e.target, new StrNum(line));
    else this.setRecord(line);
    return 1;
  }

  async run(files: string[], assigns: Array<[string, string]>): Promise<number> {
    for (const [k, v] of assigns) this.setVar(k, new StrNum(unescape(v)));
    const items = this.p.items;
    const main = items.filter((i) => i.pattern !== 'BEGIN' && i.pattern !== 'END');
    const end = items.filter((i) => i.pattern === 'END');
    let exitCode: number | null = null;
    try {
      for (const it of items.filter((i) => i.pattern === 'BEGIN')) await this.block(it.body ?? []);
    } catch (e) {
      if (!(e instanceof Exit)) throw e;
      exitCode = e.code;
    }
    if (exitCode === null && (main.length || end.length)) {
      const isAssign = (f: string) => /^[A-Za-z_]\w*=/.test(f);
      const sources = files.some((f) => !isAssign(f)) ? files : [...files, '-'];
      let pending: string[] = [];
      let at = 0;
      const load = async (): Promise<boolean> => {
        while (at < sources.length) {
          const f = sources[at++];
          const eq = /^([A-Za-z_]\w*)=([\s\S]*)$/.exec(f);
          if (eq) {
            this.setVar(eq[1], new StrNum(unescape(eq[2])));
            continue;
          }
          let text: string;
          if (f === '-' || f === '/dev/stdin') text = this.ctx.stdin ? await this.ctx.stdin.readAll() : '';
          else {
            try {
              text = this.ctx.vfs.readFileString(resolve(this.ctx.cwd, f));
            } catch {
              throw new AwkError(`cannot open ${f} (No such file or directory)`);
            }
          }
          this.setVar('FILENAME', f === '-' ? '' : f);
          this.setVar('FNR', 0);
          pending = this.records(text);
          return true;
        }
        return false;
      };
      this.nextRecord = async () => {
        while (!pending.length) if (!(await load())) return null;
        return pending.shift()!;
      };
      try {
        for (;;) {
          const rec = await this.nextRecord();
          if (rec === null) break;
          this.setVar('NR', toNum(this.getVar('NR')) + 1);
          this.setVar('FNR', toNum(this.getVar('FNR')) + 1);
          this.setRecord(rec);
          try {
            for (const it of main) {
              if (!(await this.matches(it))) continue;
              if (it.body) await this.block(it.body);
              else this.ctx.stdout.write(this.str(this.getField(0)) + this.sget('ORS'));
            }
          } catch (e) {
            if (e instanceof Next) continue;
            if (!(e instanceof NextFile)) throw e;
            pending = [];
          }
        }
      } catch (e) {
        if (!(e instanceof Exit)) throw e;
        exitCode = e.code;
      }
    }
    try {
      for (const it of end) await this.block(it.body ?? []);
    } catch (e) {
      if (!(e instanceof Exit)) throw e;
      exitCode = e.code;
    }
    await this.flushPipes();
    return exitCode ?? 0;
  }

  private async matches(it: Item): Promise<boolean> {
    if (it.range) {
      if (!it.inRange) {
        if (!this.truthy(await this.eval(it.range[0]))) return false;
        it.inRange = true;
      }
      if (this.truthy(await this.eval(it.range[1]))) it.inRange = false;
      return true;
    }
    return !it.pattern || this.truthy(await this.eval(it.pattern as Expr));
  }

  private records(text: string): string[] {
    const rs = this.sget('RS');
    if (rs === '\n') {
      const r = text.split('\n');
      if (r.at(-1) === '') r.pop();
      return r;
    }
    if (rs === '') return text.split(/\n\n+/).map((x) => x.replace(/^\n+|\n+$/g, '')).filter(Boolean);
    const r = text.split(rs.length === 1 ? rs : this.regex(rs));
    if (r.at(-1) === '' || r.at(-1) === '\n') r.pop();
    return r;
  }
}

const command: Command = async (ctx) => {
  let fs: string | null = null;
  const assigns: Array<[string, string]> = [];
  let program: string | null = null;
  let i = 0;
  const a = ctx.args;
  for (; i < a.length; i++) {
    const x = a[i];
    if (x === '--') { i++; break; }
    if (x === '-F') fs = a[++i] ?? '';
    else if (x.startsWith('-F')) fs = x.slice(2);
    else if (x === '-v' || (x.startsWith('-v') && x.length > 2)) {
      const as = x === '-v' ? a[++i] ?? '' : x.slice(2);
      const eq = as.indexOf('=');
      if (eq < 1) {
        ctx.stderr.write(`awk: improper assignment: -v ${as}\n`);
        return 2;
      }
      assigns.push([as.slice(0, eq), as.slice(eq + 1)]);
    } else if (x === '-f') {
      try {
        program = (program ?? '') + ctx.vfs.readFileString(resolve(ctx.cwd, a[++i] ?? '')) + '\n';
      } catch {
        ctx.stderr.write(`awk: couldn't open file ${a[i]}\n`);
        return 2;
      }
    } else if (x === '--version' || x === '-W') {
      ctx.stdout.write('mawk 1.3.4 20240123\n');
      return 0;
    } else if (/^-./.test(x)) {
      ctx.stderr.write(`awk: not an option: ${x}\n`);
      return 2;
    } else break;
  }
  if (program === null) {
    if (i >= a.length) {
      ctx.stderr.write('usage: awk [-F value] [-v var=value] [--] \'program text\' [file ...]\n');
      return 2;
    }
    program = a[i++];
  }
  try {
    const rt = new Runtime(new Parser(lex(program)).program(), ctx);
    if (fs !== null) rt.vars.set('FS', fs === 't' ? '\t' : unescape(fs));
    return await rt.run(a.slice(i), assigns);
  } catch (e) {
    if (e instanceof AwkError) {
      ctx.stderr.write(`awk: ${e.message}\n`);
      return 2;
    }
    throw e;
  }
};

export default command;
