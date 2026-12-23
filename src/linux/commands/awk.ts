/* awk（小さな自作版）
   ------------------------------------------------------------------
   Lifo の awk は {print $1} と -F くらいしか動かず、条件や計算を書くと黙って空を返していた。
   教材で使う範囲だけを作り直している:
     パターン（/正規表現/・比較・~・&&・||・!）、BEGIN / END
     print / printf / 代入（= += -= *= /= %=）/ ++ -- / if else / for (初期; 条件; 増分) / for (k in 配列) / while / next
     変数（NR NF FS OFS と自分で作ったもの）、配列、$0 $1 … $NF $(式)
     関数 length substr index toupper tolower int split sprintf
   ponytail: print の > リダイレクト、getline、自作の関数（function）は無い。 */

type Val = number | string;

type Node =
  | { k: 'num'; v: number } | { k: 'str'; v: string } | { k: 're'; v: RegExp }
  | { k: 'var'; name: string } | { k: 'field'; e: Node } | { k: 'idx'; name: string; e: Node }
  | { k: 'bin'; op: string; a: Node; b: Node } | { k: 'not'; e: Node } | { k: 'neg'; e: Node }
  | { k: 'assign'; op: string; lv: Node; e: Node } | { k: 'incr'; op: '++' | '--'; pre: boolean; lv: Node }
  | { k: 'call'; name: string; args: Node[] } | { k: 'in'; key: Node; arr: string } | { k: 'cond'; c: Node; a: Node; b: Node };

type Stmt =
  | { k: 'print'; args: Node[] } | { k: 'printf'; args: Node[] } | { k: 'expr'; e: Node } | { k: 'block'; body: Stmt[] }
  | { k: 'if'; c: Node; a: Stmt; b?: Stmt } | { k: 'while'; c: Node; body: Stmt } | { k: 'for'; init?: Node; c?: Node; step?: Node; body: Stmt }
  | { k: 'forin'; v: string; arr: string; body: Stmt } | { k: 'next' };

interface Rule { kind: 'begin' | 'end' | 'main'; pattern?: Node; body?: Stmt[] }

export class AwkError extends Error {}

/* ---------------- 字句 ---------------- */

interface Tok { t: string; v?: string | number }
const KEYWORDS = new Set(['BEGIN', 'END', 'print', 'printf', 'if', 'else', 'while', 'for', 'in', 'next']);
const BUILTINS = new Set(['length', 'substr', 'index', 'toupper', 'tolower', 'int', 'split', 'sprintf']);

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  /* / が割り算か正規表現の始まりかは、直前の字句で決まる */
  const afterOperand = () => { const p = out[out.length - 1]; return !!p && ['num', 'str', 'name', ')', ']', 'incr'].includes(p.t); };
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '\\' && src[i + 1] === '\n') { i += 2; continue; }
    if (c === '\n') { out.push({ t: 'nl' }); i++; continue; }
    if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(src.slice(i))!;
      out.push({ t: 'num', v: Number(m[0]) }); i += m[0].length; continue;
    }
    if (c === '"') {
      let s = '';
      i++;
      while (i < src.length && src[i] !== '"') {
        if (src[i] === '\\') { i++; s += ({ n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/' } as Record<string, string>)[src[i]] ?? '\\' + src[i]; }
        else s += src[i];
        i++;
      }
      if (src[i] !== '"') throw new AwkError('文字列が閉じていません');
      out.push({ t: 'str', v: s }); i++; continue;
    }
    if (c === '/' && !afterOperand()) {
      let s = '';
      i++;
      while (i < src.length && src[i] !== '/') { if (src[i] === '\\' && src[i + 1] === '/') { s += '/'; i += 2; continue; } s += src[i++]; }
      if (src[i] !== '/') throw new AwkError('正規表現が閉じていません');
      out.push({ t: 're', v: s }); i++; continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))![0];
      out.push(KEYWORDS.has(m) ? { t: m } : { t: 'name', v: m }); i += m.length; continue;
    }
    const three = src.slice(i, i + 2);
    if (['++', '--'].includes(three)) { out.push({ t: 'incr', v: three }); i += 2; continue; }
    if (['+=', '-=', '*=', '/=', '%=', '==', '!=', '<=', '>=', '&&', '||', '!~'].includes(three)) { out.push({ t: three }); i += 2; continue; }
    if ('{}()[];,+-*/%<>=!~$?:^'.includes(c)) { out.push({ t: c }); i++; continue; }
    throw new AwkError(`使えない文字です: ${c}`);
  }
  out.push({ t: 'eof' });
  return out;
}

/* ---------------- 構文 ---------------- */

function parse(src: string): Rule[] {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];
  const is = (t: string) => toks[p].t === t;
  const eat = (t: string) => { if (!is(t)) throw new AwkError(`syntax error near ${String(toks[p].v ?? toks[p].t)}`); return next(); };
  const skipNl = () => { while (is('nl') || is(';')) p++; };
  const skipNlOnly = () => { while (is('nl')) p++; };

  const rules: Rule[] = [];
  skipNl();
  while (!is('eof')) {
    if (is('BEGIN') || is('END')) {
      const kind = next().t === 'BEGIN' ? 'begin' : 'end';
      skipNlOnly();
      rules.push({ kind, body: block() });
    } else if (is('{')) {
      rules.push({ kind: 'main', body: block() });
    } else {
      const pattern = expr();
      rules.push({ kind: 'main', pattern, body: is('{') ? block() : undefined });
    }
    skipNl();
  }
  return rules;

  function block(): Stmt[] {
    eat('{');
    const body: Stmt[] = [];
    skipNl();
    while (!is('}')) { body.push(stmt()); skipNl(); }
    eat('}');
    return body;
  }

  function simpleEnd() { if (!is('}') && !is('eof')) { if (is(';') || is('nl')) next(); else if (!is('else')) throw new AwkError(`syntax error near ${String(peek().v ?? peek().t)}`); } }

  function stmt(): Stmt {
    if (is('{')) return { k: 'block', body: block() };
    if (is('if')) {
      next(); eat('('); const c = expr(); eat(')'); skipNlOnly();
      const a = stmt();
      const save = p;
      skipNl();
      if (is('else')) { next(); skipNlOnly(); return { k: 'if', c, a, b: stmt() }; }
      p = save;
      return { k: 'if', c, a };
    }
    if (is('while')) { next(); eat('('); const c = expr(); eat(')'); skipNlOnly(); return { k: 'while', c, body: stmt() }; }
    if (is('for')) {
      next(); eat('(');
      if (peek().t === 'name' && toks[p + 1].t === 'in' && toks[p + 2].t === 'name' && toks[p + 3].t === ')') {
        const v = String(next().v); next(); const arr = String(next().v); eat(')'); skipNlOnly();
        return { k: 'forin', v, arr, body: stmt() };
      }
      const init = is(';') ? undefined : expr(); eat(';');
      const c = is(';') ? undefined : expr(); eat(';');
      const step = is(')') ? undefined : expr(); eat(')'); skipNlOnly();
      return { k: 'for', init, c, step, body: stmt() };
    }
    if (is('next')) { next(); simpleEnd(); return { k: 'next' }; }
    if (is('print') || is('printf')) {
      const kind = next().t as 'print' | 'printf';
      const args: Node[] = [];
      const paren = is('(') && closesArgs();
      if (paren) next();
      if (!is(';') && !is('nl') && !is('}') && !is('eof') && !is(')')) {
        args.push(expr(true));
        while (is(',')) { next(); skipNlOnly(); args.push(expr(true)); }
      }
      if (paren) eat(')');
      if (is('>')) throw new AwkError('print の > リダイレクトは、この学習環境では使えません');
      simpleEnd();
      return { k: kind, args };
    }
    const e = expr();
    simpleEnd();
    return { k: 'expr', e };
  }

  /* print (a, b) のような、引数全体を囲むかっこか */
  function closesArgs(): boolean {
    let depth = 0;
    for (let q = p; q < toks.length; q++) {
      if (toks[q].t === '(') depth++;
      if (toks[q].t === ')' && --depth === 0) return ['nl', ';', '}', 'eof'].includes(toks[q + 1].t);
    }
    return false;
  }

  function expr(noGt = false): Node { return assign(noGt); }

  function assign(noGt: boolean): Node {
    const left = ternary(noGt);
    const op = peek().t;
    if (['=', '+=', '-=', '*=', '/=', '%='].includes(op) && ['var', 'field', 'idx'].includes(left.k)) {
      next();
      return { k: 'assign', op, lv: left, e: assign(noGt) };
    }
    return left;
  }

  function ternary(noGt: boolean): Node {
    const c = or(noGt);
    if (!is('?')) return c;
    next(); const a = ternary(noGt); eat(':');
    return { k: 'cond', c, a, b: ternary(noGt) };
  }

  function or(noGt: boolean): Node {
    let a = and(noGt);
    while (is('||')) { next(); skipNlOnly(); a = { k: 'bin', op: '||', a, b: and(noGt) }; }
    return a;
  }

  function and(noGt: boolean): Node {
    let a = inExpr(noGt);
    while (is('&&')) { next(); skipNlOnly(); a = { k: 'bin', op: '&&', a, b: inExpr(noGt) }; }
    return a;
  }

  function inExpr(noGt: boolean): Node {
    const a = matchExpr(noGt);
    if (is('in') && toks[p + 1].t === 'name') { next(); return { k: 'in', key: a, arr: String(next().v) }; }
    return a;
  }

  function matchExpr(noGt: boolean): Node {
    let a = compare(noGt);
    while (is('~') || is('!~')) { const op = next().t; a = { k: 'bin', op, a, b: compare(noGt) }; }
    return a;
  }

  function compare(noGt: boolean): Node {
    const a = concat();
    const op = peek().t;
    if (['<', '<=', '==', '!=', '>='].includes(op) || (op === '>' && !noGt)) { next(); return { k: 'bin', op, a, b: concat() }; }
    return a;
  }

  /* 並べて書くと文字列の連結になる（$1 " " $2） */
  function concat(): Node {
    let a = additive();
    while (['num', 'str', 'name', '$', '(', '!', 'incr'].includes(peek().t)) a = { k: 'bin', op: 'concat', a, b: additive() };
    return a;
  }

  function additive(): Node {
    let a = mult();
    while (is('+') || is('-')) { const op = next().t; a = { k: 'bin', op, a, b: mult() }; }
    return a;
  }

  function mult(): Node {
    let a = unary();
    while (is('*') || is('/') || is('%')) { const op = next().t; a = { k: 'bin', op, a, b: unary() }; }
    return a;
  }

  function unary(): Node {
    if (is('!')) { next(); return { k: 'not', e: unary() }; }
    if (is('-')) { next(); return { k: 'neg', e: unary() }; }
    if (is('+')) { next(); return unary(); }
    return power();
  }

  function power(): Node {
    const a = postfix();
    if (is('^')) { next(); return { k: 'bin', op: '^', a, b: unary() }; }
    return a;
  }

  function postfix(): Node {
    const e = primary();
    if (is('incr') && ['var', 'field', 'idx'].includes(e.k)) return { k: 'incr', op: next().v as '++' | '--', pre: false, lv: e };
    return e;
  }

  function primary(): Node {
    const tok = next();
    switch (tok.t) {
      case 'num': return { k: 'num', v: tok.v as number };
      case 'str': return { k: 'str', v: tok.v as string };
      case 're': return { k: 're', v: toRegExp(tok.v as string) };
      case '$': return { k: 'field', e: postfixless() };
      case '(': { const e = expr(); eat(')'); return e; }
      case 'incr': { const lv = primary(); return { k: 'incr', op: tok.v as '++' | '--', pre: true, lv }; }
      case '-': return { k: 'neg', e: primary() };
      case 'name': {
        const name = String(tok.v);
        if (is('(') && BUILTINS.has(name)) {
          next();
          const args: Node[] = [];
          if (!is(')')) { args.push(expr()); while (is(',')) { next(); args.push(expr()); } }
          eat(')');
          return { k: 'call', name, args };
        }
        if (name === 'length') return { k: 'call', name, args: [] };
        if (is('[')) { next(); const e = expr(); eat(']'); return { k: 'idx', name, e }; }
        return { k: 'var', name };
      }
      default:
        throw new AwkError(`syntax error near ${String(tok.v ?? tok.t)}`);
    }
  }

  /* $NF や $(NF-1)。$ のうしろは1つの値だけ（$1+1 は ($1)+1） */
  function postfixless(): Node {
    if (is('incr')) { const op = next().v as '++' | '--'; return { k: 'incr', op, pre: true, lv: primary() }; }
    return primary();
  }
}

const toRegExp = (s: string) => {
  try { return new RegExp(s); } catch { throw new AwkError(`正規表現が正しくありません: /${s}/`); }
};

/* ---------------- 実行 ---------------- */

const NUMERIC = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/;
const toNum = (v: Val) => (typeof v === 'number' ? v : parseFloat(v) || 0);
const numStr = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toPrecision(6))));
const toStr = (v: Val) => (typeof v === 'number' ? numStr(v) : v);
const looksNum = (v: Val) => typeof v === 'number' || NUMERIC.test(v);
const truthy = (v: Val) => (typeof v === 'number' ? v !== 0 : NUMERIC.test(v) ? toNum(v) !== 0 : v !== '');

export function sprintf(fmt: string, args: Val[]): string {
  let i = 0;
  return fmt.replace(/%([-+ 0#]*)(\d+|\*)?(?:\.(\d+))?([diouxXeEfgGcs%])/g, (_, flags: string, width: string | undefined, prec: string | undefined, conv: string) => {
    if (conv === '%') return '%';
    const w = width === '*' ? toNum(args[i++] ?? 0) : width ? Number(width) : 0;
    const v = args[i++] ?? '';
    let s: string;
    switch (conv) {
      case 'd': case 'i': s = String(Math.trunc(toNum(v))); break;
      case 'o': s = Math.trunc(toNum(v)).toString(8); break;
      case 'x': s = Math.trunc(toNum(v)).toString(16); break;
      case 'X': s = Math.trunc(toNum(v)).toString(16).toUpperCase(); break;
      case 'u': s = String(Math.abs(Math.trunc(toNum(v)))); break;
      case 'e': case 'E': s = toNum(v).toExponential(prec ? Number(prec) : 6); if (conv === 'E') s = s.toUpperCase(); break;
      case 'f': s = toNum(v).toFixed(prec ? Number(prec) : 6); break;
      case 'g': case 'G': s = numStr(Number(toNum(v).toPrecision(prec ? Number(prec) || 1 : 6))); break;
      case 'c': s = typeof v === 'number' ? String.fromCharCode(v) : v.charAt(0); break;
      default: s = toStr(v); if (prec !== undefined) s = s.slice(0, Number(prec));
    }
    if (flags.includes('+') && /[dif]/.test(conv) && toNum(v) >= 0) s = '+' + s;
    if (s.length >= w) return s;
    if (flags.includes('-')) return s.padEnd(w);
    return flags.includes('0') && /[diouxXfeEgG]/.test(conv) ? (s.startsWith('-') ? '-' + s.slice(1).padStart(w - 1, '0') : s.padStart(w, '0')) : s.padStart(w);
  });
}

class Next {}

export interface AwkOptions { fs?: string; vars?: Record<string, string> }

/* プログラムを、入力（ファイルごとのテキスト）に対して実行して、出力を返す */
export function runAwk(program: string, inputs: string[], opts: AwkOptions = {}): string {
  const rules = parse(program);
  const vars = new Map<string, Val>([['FS', opts.fs ?? ' '], ['OFS', ' '], ['NR', 0], ['NF', 0]]);
  for (const [k, v] of Object.entries(opts.vars ?? {})) vars.set(k, v);
  const arrays = new Map<string, Map<string, Val>>();
  let fields: string[] = [];
  let record = '';
  let out = '';

  const split = (line: string, fs: string) => {
    if (fs === ' ') return line.trim() ? line.trim().split(/[ \t\n]+/) : [];
    if (fs.length === 1) return line === '' ? [] : line.split(fs);
    return line === '' ? [] : line.split(new RegExp(fs));
  };
  const setRecord = (line: string) => {
    record = line;
    fields = split(line, toStr(vars.get('FS') ?? ' '));
    vars.set('NF', fields.length);
  };
  const getField = (i: number): Val => (i === 0 ? record : fields[i - 1] ?? '');
  const setField = (i: number, v: Val) => {
    if (i === 0) { setRecord(toStr(v)); return; }
    while (fields.length < i) fields.push('');
    fields[i - 1] = toStr(v);
    vars.set('NF', fields.length);
    record = fields.join(toStr(vars.get('OFS') ?? ' '));
  };
  const arr = (name: string) => { let a = arrays.get(name); if (!a) { a = new Map(); arrays.set(name, a); } return a; };

  const get = (n: Node): Val => {
    switch (n.k) {
      case 'var': return vars.get(n.name) ?? '';
      case 'field': return getField(Math.trunc(toNum(ev(n.e))));
      case 'idx': return arr(n.name).get(toStr(ev(n.e))) ?? '';
      default: return ev(n);
    }
  };
  const set = (n: Node, v: Val) => {
    if (n.k === 'var') {
      vars.set(n.name, v);
      if (n.name === 'NF') { fields = fields.slice(0, toNum(v)); record = fields.join(toStr(vars.get('OFS') ?? ' ')); }
    } else if (n.k === 'field') setField(Math.trunc(toNum(ev(n.e))), v);
    else if (n.k === 'idx') arr(n.name).set(toStr(ev(n.e)), v);
    return v;
  };

  const ev = (n: Node): Val => {
    switch (n.k) {
      case 'num': return n.v;
      case 'str': return n.v;
      case 're': return n.v.test(record) ? 1 : 0;
      case 'var': case 'field': case 'idx': return get(n);
      case 'not': return truthy(ev(n.e)) ? 0 : 1;
      case 'neg': return -toNum(ev(n.e));
      case 'cond': return truthy(ev(n.c)) ? ev(n.a) : ev(n.b);
      case 'in': return arr(n.arr).has(toStr(ev(n.key))) ? 1 : 0;
      case 'assign': {
        if (n.op === '=') return set(n.lv, ev(n.e));
        const a = toNum(get(n.lv)), b = toNum(ev(n.e));
        const r = n.op === '+=' ? a + b : n.op === '-=' ? a - b : n.op === '*=' ? a * b : n.op === '/=' ? a / b : a % b;
        return set(n.lv, r);
      }
      case 'incr': {
        const old = toNum(get(n.lv));
        const now = n.op === '++' ? old + 1 : old - 1;
        set(n.lv, now);
        return n.pre ? now : old;
      }
      case 'bin': {
        if (n.op === '&&') return truthy(ev(n.a)) && truthy(ev(n.b)) ? 1 : 0;
        if (n.op === '||') return truthy(ev(n.a)) || truthy(ev(n.b)) ? 1 : 0;
        if (n.op === '~' || n.op === '!~') {
          const re = n.b.k === 're' ? n.b.v : toRegExp(toStr(ev(n.b)));
          const hit = re.test(toStr(ev(n.a)));
          return (n.op === '~') === hit ? 1 : 0;
        }
        const a = ev(n.a), b = ev(n.b);
        switch (n.op) {
          case 'concat': return toStr(a) + toStr(b);
          case '+': return toNum(a) + toNum(b);
          case '-': return toNum(a) - toNum(b);
          case '*': return toNum(a) * toNum(b);
          case '/': if (toNum(b) === 0) throw new AwkError('division by zero'); return toNum(a) / toNum(b);
          case '%': return toNum(a) % toNum(b);
          case '^': return toNum(a) ** toNum(b);
        }
        /* 比べる: 両方とも数に見えれば数として、そうでなければ文字列として */
        const numeric = looksNum(a) && looksNum(b);
        const x = numeric ? toNum(a) : toStr(a), y = numeric ? toNum(b) : toStr(b);
        const r = n.op === '<' ? x < y : n.op === '<=' ? x <= y : n.op === '>' ? x > y : n.op === '>=' ? x >= y : n.op === '==' ? x === y : x !== y;
        return r ? 1 : 0;
      }
      case 'call': {
        const a = n.args.map((x, i) => (n.name === 'split' && i === 1 ? '' : ev(x)));
        switch (n.name) {
          case 'length': return [...toStr(n.args.length ? a[0] : record)].length;
          case 'substr': {
            const s = [...toStr(a[0])], m = Math.round(toNum(a[1] ?? 1));
            const len = a.length > 2 ? Math.round(toNum(a[2])) : s.length;
            const start = Math.max(1, m), end = Math.min(s.length + 1, m + len);
            return end > start ? s.slice(start - 1, end - 1).join('') : '';
          }
          case 'index': return toStr(a[0]).indexOf(toStr(a[1])) + 1;
          case 'toupper': return toStr(a[0]).toUpperCase();
          case 'tolower': return toStr(a[0]).toLowerCase();
          case 'int': return Math.trunc(toNum(a[0]));
          case 'sprintf': return sprintf(toStr(a[0]), a.slice(1));
          case 'split': {
            const target = n.args[1];
            if (target?.k !== 'var') throw new AwkError('split の2つ目には配列の名前を書きます');
            const parts = split(toStr(a[0]), a.length > 2 ? toStr(a[2]) : toStr(vars.get('FS') ?? ' '));
            const m = new Map<string, Val>();
            parts.forEach((x, i) => m.set(String(i + 1), x));
            arrays.set(target.name, m);
            return parts.length;
          }
        }
        return '';
      }
    }
  };

  const run = (s: Stmt): void => {
    switch (s.k) {
      case 'print': out += (s.args.length ? s.args.map((a) => toStr(ev(a))).join(toStr(vars.get('OFS') ?? ' ')) : record) + '\n'; return;
      case 'printf': if (s.args.length) out += sprintf(toStr(ev(s.args[0])), s.args.slice(1).map(ev)); return;
      case 'expr': ev(s.e); return;
      case 'block': s.body.forEach(run); return;
      case 'if': if (truthy(ev(s.c))) run(s.a); else if (s.b) run(s.b); return;
      case 'while': { let guard = 0; while (truthy(ev(s.c))) { run(s.body); if (++guard > 1e6) throw new AwkError('ループが終わりません'); } return; }
      case 'for': {
        let guard = 0;
        for (s.init && ev(s.init); !s.c || truthy(ev(s.c)); s.step && ev(s.step)) { run(s.body); if (++guard > 1e6) throw new AwkError('ループが終わりません'); }
        return;
      }
      case 'forin': for (const key of [...arr(s.arr).keys()]) { vars.set(s.v, key); run(s.body); } return;
      case 'next': throw new Next();
    }
  };

  for (const r of rules.filter((x) => x.kind === 'begin')) r.body!.forEach(run);
  const main = rules.filter((x) => x.kind === 'main');
  if (main.length || rules.some((x) => x.kind === 'end')) {
    for (const text of inputs) {
      const lines = text.split('\n');
      if (lines[lines.length - 1] === '') lines.pop();
      for (const line of lines) {
        vars.set('NR', toNum(vars.get('NR') ?? 0) + 1);
        setRecord(line);
        try {
          for (const r of main) {
            if (r.pattern && !truthy(ev(r.pattern))) continue;
            if (r.body) r.body.forEach(run); else out += record + '\n';
          }
        } catch (e) {
          if (!(e instanceof Next)) throw e;
        }
      }
    }
  }
  for (const r of rules.filter((x) => x.kind === 'end')) r.body!.forEach(run);
  return out;
}
