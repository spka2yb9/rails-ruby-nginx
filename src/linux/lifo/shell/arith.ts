/* 算術式 ($(( )) と (( )) と let)。Lifo の expander.ts の ArithParser を作り直した。
   足したもの: 代入演算子 (+= など)、前置の ++ --、カンマ、&& || ?: の短絡評価、16 進・8 進・N#数、配列の要素、
   中身が式の変数 (b=a; $((b+1)))、ゼロ除算と構文の誤りのメッセージ */

export interface ArithVars {
  get(name: string, index?: string): string | undefined;
  set(name: string, value: string, index?: string): void;
}

export class ArithError extends Error {}

type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string; index?: Node }
  | { t: 'un'; op: string; a: Node }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'assign'; op: string; target: Node & { t: 'var' }; b: Node }
  | { t: 'inc'; op: '++' | '--'; prefix: boolean; target: Node & { t: 'var' } }
  | { t: 'tern'; c: Node; a: Node; b: Node };

const OPS = ['<<=', '>>=', '**', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '^=', '|=', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+', '-', '*', '/', '%', '<', '>', '=', '!', '~', '&', '^', '|', '?', ':', ',', '(', ')', '[', ']'];
const BINARY: Array<string[]> = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '<<=', '>>=', '&=', '^=', '|=']);

interface Tok {
  v: string;
  kind: 'num' | 'id' | 'op';
  pos: number;
}

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^(?:0[xX][0-9a-fA-F]+|\d+#[0-9a-zA-Z@_]+|\d+)/.exec(src.slice(i));
    if (num) { out.push({ v: num[0], kind: 'num', pos: i }); i += num[0].length; continue; }
    const id = /^[A-Za-z_]\w*/.exec(src.slice(i));
    if (id) { out.push({ v: id[0], kind: 'id', pos: i }); i += id[0].length; continue; }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new ArithError(`syntax error: invalid arithmetic operator (error token is "${src.slice(i)}")`);
    out.push({ v: op, kind: 'op', pos: i });
    i += op.length;
  }
  return out;
}

function parseNumber(s: string): number {
  let m: RegExpExecArray | null;
  if (/^0[xX]/.test(s)) return parseInt(s, 16);
  if ((m = /^(\d+)#(.+)$/.exec(s))) {
    const base = Number(m[1]);
    const digits = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ@_';
    let v = 0;
    for (const ch of m[2]) {
      const d = base <= 36 ? digits.indexOf(ch.toLowerCase()) : digits.indexOf(ch);
      if (d < 0 || d >= base) throw new ArithError(`value too great for base (error token is "${s}")`);
      v = v * base + d;
    }
    return v;
  }
  if (/^0\d+$/.test(s)) {
    if (/[89]/.test(s)) throw new ArithError(`value too great for base (error token is "${s}")`);
    return parseInt(s, 8);
  }
  return Number(s);
}

class Parser {
  private i = 0;
  constructor(private toks: Tok[], private src: string) {}

  private peek(): Tok | undefined {
    return this.toks[this.i];
  }
  private is(v: string): boolean {
    return this.peek()?.kind === 'op' && this.peek()!.v === v;
  }
  private fail(): never {
    const t = this.peek();
    if (t) throw new ArithError(`syntax error in expression (error token is "${this.src.slice(t.pos)}")`);
    throw new ArithError(`syntax error: operand expected (error token is "${this.src.slice(this.toks.at(-1)?.pos ?? 0)}")`);
  }

  parse(): Node {
    const n = this.comma();
    if (this.peek()) this.fail();
    return n;
  }
  private comma(): Node {
    let a = this.assign();
    while (this.is(',')) {
      this.i++;
      a = { t: 'bin', op: ',', a, b: this.assign() };
    }
    return a;
  }
  private assign(): Node {
    const start = this.i;
    const target = this.ternary();
    const t = this.peek();
    if (t?.kind === 'op' && ASSIGN.has(t.v)) {
      if (target.t !== 'var') {
        this.i = start;
        throw new ArithError(`attempted assignment to non-variable (error token is "${this.src.slice(t.pos).trim()}")`);
      }
      this.i++;
      return { t: 'assign', op: t.v, target, b: this.assign() };
    }
    return target;
  }
  private ternary(): Node {
    const c = this.binary(0);
    if (!this.is('?')) return c;
    this.i++;
    const a = this.assign();
    if (!this.is(':')) this.fail();
    this.i++;
    return { t: 'tern', c, a, b: this.assign() };
  }
  private binary(level: number): Node {
    if (level >= BINARY.length) return this.power();
    let a = this.binary(level + 1);
    while (this.peek()?.kind === 'op' && BINARY[level].includes(this.peek()!.v)) {
      const op = this.toks[this.i++].v;
      a = { t: 'bin', op, a, b: this.binary(level + 1) };
    }
    return a;
  }
  private power(): Node {
    const a = this.unary();
    if (this.is('**')) {
      this.i++;
      return { t: 'bin', op: '**', a, b: this.power() };
    }
    return a;
  }
  private unary(): Node {
    const t = this.peek();
    if (t?.kind === 'op' && (t.v === '++' || t.v === '--')) {
      this.i++;
      const target = this.unary();
      if (target.t !== 'var') this.fail();
      return { t: 'inc', op: t.v, prefix: true, target };
    }
    if (t?.kind === 'op' && ['!', '~', '-', '+'].includes(t.v)) {
      this.i++;
      return { t: 'un', op: t.v, a: this.unary() };
    }
    return this.postfix();
  }
  private postfix(): Node {
    const a = this.primary();
    const t = this.peek();
    if (a.t === 'var' && t?.kind === 'op' && (t.v === '++' || t.v === '--')) {
      this.i++;
      return { t: 'inc', op: t.v, prefix: false, target: a };
    }
    return a;
  }
  private primary(): Node {
    const t = this.peek();
    if (!t) this.fail();
    if (t.kind === 'num') {
      this.i++;
      return { t: 'num', v: parseNumber(t.v) };
    }
    if (t.kind === 'id') {
      this.i++;
      if (this.is('[')) {
        this.i++;
        const index = this.comma();
        if (!this.is(']')) this.fail();
        this.i++;
        return { t: 'var', name: t.v, index };
      }
      return { t: 'var', name: t.v };
    }
    if (this.is('(')) {
      this.i++;
      const n = this.comma();
      if (!this.is(')')) this.fail();
      this.i++;
      return n;
    }
    this.fail();
  }
}

const int = (n: number) => (Number.isFinite(n) ? Math.trunc(n) : 0);
const big = (f: (a: bigint, b: bigint) => bigint) => (a: number, b: number) => Number(BigInt.asIntN(64, f(BigInt(int(a)), BigInt(int(b)))));

export function evalArith(src: string, vars: ArithVars, depth = 0): number {
  if (!src.trim()) return 0;
  if (depth > 32) throw new ArithError('expression recursion level exceeded');
  const tree = new Parser(tokenize(src), src).parse();

  const index = (n: Node & { t: 'var' }) => (n.index ? String(ev(n.index)) : undefined);
  const read = (n: Node & { t: 'var' }, idx = index(n)): number => {
    const v = vars.get(n.name, idx);
    if (v === undefined || v.trim() === '') return 0;
    if (/^\s*-?\d+\s*$/.test(v)) return Number(v);
    return evalArith(v, vars, depth + 1);
  };
  const write = (n: Node & { t: 'var' }, v: number, idx = index(n)) => {
    vars.set(n.name, String(v), idx);
    return v;
  };
  const bin = (op: string, a: number, b: number): number => {
    switch (op) {
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      case '/':
      case '%':
        if (b === 0) throw new ArithError(`division by 0 (error token is "${src.slice(src.lastIndexOf(op) + 1).trim()}")`);
        return op === '/' ? Math.trunc(a / b) : a % b;
      case '**':
        if (b < 0) throw new ArithError('exponent less than 0');
        return a ** b;
      case '<<': return big((x, y) => x << y)(a, b);
      case '>>': return big((x, y) => x >> y)(a, b);
      case '&': return big((x, y) => x & y)(a, b);
      case '|': return big((x, y) => x | y)(a, b);
      case '^': return big((x, y) => x ^ y)(a, b);
      case '<': return +(a < b);
      case '>': return +(a > b);
      case '<=': return +(a <= b);
      case '>=': return +(a >= b);
      case '==': return +(a === b);
      case '!=': return +(a !== b);
    }
    throw new ArithError(`syntax error: invalid arithmetic operator (error token is "${op}")`);
  };
  const ev = (n: Node): number => {
    switch (n.t) {
      case 'num': return n.v;
      case 'var': return read(n);
      case 'un': {
        const a = ev(n.a);
        return n.op === '!' ? +!a : n.op === '~' ? ~a : n.op === '-' ? -a : a;
      }
      case 'bin':
        if (n.op === '&&') return ev(n.a) ? +!!ev(n.b) : 0;
        if (n.op === '||') return ev(n.a) ? 1 : +!!ev(n.b);
        if (n.op === ',') {
          ev(n.a);
          return ev(n.b);
        }
        return int(bin(n.op, ev(n.a), ev(n.b)));
      case 'tern': return ev(n.c) ? ev(n.a) : ev(n.b);
      case 'assign': {
        const idx = index(n.target);
        const b = ev(n.b);
        return write(n.target, n.op === '=' ? b : int(bin(n.op.slice(0, -1), read(n.target, idx), b)), idx);
      }
      case 'inc': {
        const idx = index(n.target);
        const old = read(n.target, idx);
        const v = n.op === '++' ? old + 1 : old - 1;
        write(n.target, v, idx);
        return n.prefix ? v : old;
      }
    }
  };
  return ev(tree);
}
