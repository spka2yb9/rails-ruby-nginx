/* test / [ と [[ ]]。Lifo の test-builtin.ts を作り直した。
   ファイルの判定を今いるディレクトリから見る (Lifo は / から見ていた)、-x を実行権で見る、POSIX の引数の数による規則、
   整数でない値の誤り、[[ ]] の ==/!= のパターン、=~ と BASH_REMATCH、&& || ! ( ) を足した */
import type { VFS } from '../kernel/vfs/index.js';
import { globMatch } from '../utils/glob.js';
import { resolve } from '../utils/path.js';
import type { Expander } from './expander.js';
import { ShellError, type State } from './state.js';
import type { CondExpr } from './types.js';

interface Env {
  vfs: VFS;
  st: State;
}

function stat(env: Env, path: string) {
  if (!path) return null;
  try {
    return env.vfs.stat(resolve(env.st.cwd, path));
  } catch {
    return null;
  }
}

function fileTest(op: string, path: string, env: Env): boolean | null {
  const abs = resolve(env.st.cwd, path);
  const s = stat(env, path);
  switch (op) {
    case '-e':
    case '-a': return !!s;
    case '-f': return s?.type === 'file' && !s.rdev;
    case '-d': return s?.type === 'directory';
    case '-s': return !!s && s.size > 0;
    case '-r': return !!s && env.vfs.canAccess('read', abs);
    case '-w': return !!s && env.vfs.canAccess('write', abs);
    case '-x': return !!s && env.vfs.canAccess('enter', abs);
    case '-L':
    case '-h': {
      try {
        return env.vfs.lstat(abs).type === 'symlink';
      } catch {
        return false;
      }
    }
    case '-p':
    case '-S': return false;
    case '-b': return s?.rdev?.kind === 'b';
    case '-c': return s?.rdev?.kind === 'c';
    case '-g': return !!s && (s.mode & 0o2000) !== 0;
    case '-u': return !!s && (s.mode & 0o4000) !== 0;
    case '-k': return !!s && (s.mode & 0o1000) !== 0;
    case '-O': return !!s && (s.owner ?? 'root') === env.vfs.effectiveOwner().owner;
    case '-G': return !!s && (s.group ?? 'root') === env.vfs.effectiveOwner().group;
    case '-N': return !!s;
    case '-t': return false;
  }
  return null;
}

function int(s: string, who: string): number {
  const t = s.trim();
  if (!/^[+-]?\d+$/.test(t)) throw new ShellError(`${who}: ${s}: integer expression expected`, 2);
  return Number(t);
}

function compare(op: string, a: string, b: string, who: string, env: Env): boolean | null {
  switch (op) {
    case '=':
    case '==': return a === b;
    case '!=': return a !== b;
    case '<': return a < b;
    case '>': return a > b;
    case '-eq': return int(a, who) === int(b, who);
    case '-ne': return int(a, who) !== int(b, who);
    case '-lt': return int(a, who) < int(b, who);
    case '-le': return int(a, who) <= int(b, who);
    case '-gt': return int(a, who) > int(b, who);
    case '-ge': return int(a, who) >= int(b, who);
    case '-nt':
    case '-ot': {
      const x = stat(env, a);
      const y = stat(env, b);
      if (!x || !y) return op === '-nt' ? !!x : !!y;
      return op === '-nt' ? x.mtime > y.mtime : x.mtime < y.mtime;
    }
    case '-ef': return !!a && !!b && env.vfs.sameFile(resolve(env.st.cwd, a), resolve(env.st.cwd, b));
  }
  return null;
}

const UNARY = /^-[abcdefghkprstuwxzLnGNOSv]$/;
const BINARY = new Set(['=', '==', '!=', '<', '>', '-eq', '-ne', '-lt', '-le', '-gt', '-ge', '-nt', '-ot', '-ef']);

function unary(op: string, arg: string, env: Env, who: string): boolean {
  if (op === '-z') return arg === '';
  if (op === '-n') return arg !== '';
  if (op === '-v') return env.st.has(arg.replace(/\[.*\]$/, ''));
  if (op === '-o') return Object.entries(env.st.opts).some(([k, v]) => k === arg && v);
  const r = fileTest(op, arg, env);
  if (r === null) throw new ShellError(`${who}: ${op}: unary operator expected`, 2);
  return r;
}

/** test / [ の引数を評価する (終了コード 0 / 1 / 2) */
export function evaluateTest(args: string[], env: Env, bracket: boolean): number {
  const who = bracket ? '[' : 'test';
  if (bracket) {
    if (args.at(-1) !== ']') throw new ShellError("[: missing `]'", 2);
    args = args.slice(0, -1);
  }
  const res = (b: boolean) => (b ? 0 : 1);
  const n = args.length;
  // POSIX: 引数の数で決まる
  if (n === 0) return 1;
  if (n === 1) return res(args[0] !== '');
  if (n === 2) {
    if (args[0] === '!') return res(args[1] === '');
    if (UNARY.test(args[0])) return res(unary(args[0], args[1], env, who));
    throw new ShellError(`${who}: ${args[0]}: unary operator expected`, 2);
  }
  if (n === 3) {
    if (BINARY.has(args[1]) || args[1] === '-a' || args[1] === '-o') {
      if (args[1] === '-a') return res(args[0] !== '' && args[2] !== '');
      if (args[1] === '-o') return res(args[0] !== '' || args[2] !== '');
      return res(compare(args[1], args[0], args[2], who, env)!);
    }
    if (args[0] === '!') return evaluateTest(args.slice(1), env, false) === 0 ? 1 : 0;
    if (args[0] === '(' && args[2] === ')') return res(args[1] !== '');
    throw new ShellError(`${who}: ${args[1]}: binary operator expected`, 2);
  }
  if (n === 4 && args[0] === '!') return evaluateTest(args.slice(1), env, false) === 0 ? 1 : 0;
  // それより多い: -a -o ( ) の式
  let i = 0;
  const or = (): boolean => {
    let v = and();
    while (args[i] === '-o') {
      i++;
      const r = and();
      v = v || r;
    }
    return v;
  };
  const and = (): boolean => {
    let v = not();
    while (args[i] === '-a') {
      i++;
      const r = not();
      v = v && r;
    }
    return v;
  };
  const not = (): boolean => {
    if (args[i] === '!') {
      i++;
      return !not();
    }
    return primary();
  };
  const primary = (): boolean => {
    const a = args[i];
    if (a === undefined) throw new ShellError(`${who}: argument expected`, 2);
    if (a === '(') {
      i++;
      const v = or();
      if (args[i] !== ')') throw new ShellError(`${who}: \`)' expected`, 2);
      i++;
      return v;
    }
    if (UNARY.test(a) && i + 1 < args.length) {
      i += 2;
      return unary(a, args[i - 1], env, who);
    }
    if (BINARY.has(args[i + 1]) && i + 2 < args.length) {
      i += 3;
      return compare(args[i - 2], a, args[i - 1], who, env)!;
    }
    i++;
    return a !== '';
  };
  const v = or();
  if (i !== args.length) throw new ShellError(`${who}: too many arguments`, 2);
  return res(v);
}

/** [[ ]] を評価する (終了コード 0 / 1)。誤りは ShellError (終了コード 2) */
export async function evaluateCond(e: CondExpr, ctx: { exp: Expander; st: State; vfs: VFS }): Promise<number> {
  const env: Env = { vfs: ctx.vfs, st: ctx.st };
  const ev = async (n: CondExpr): Promise<boolean> => {
    switch (n.kind) {
      case 'and': return (await ev(n.left)) && ev(n.right);
      case 'or': return (await ev(n.left)) || ev(n.right);
      case 'not': return !(await ev(n.expr));
      case 'word': return (await ctx.exp.string(n.word)) !== '';
      case 'unary': return unary(n.op, await ctx.exp.string(n.arg), env, '[[');
      case 'binary': {
        const left = await ctx.exp.string(n.left);
        if (n.op === '==' || n.op === '=' || n.op === '!=') {
          const hit = globMatch(await ctx.exp.pattern(n.right), left);
          return n.op === '!=' ? !hit : hit;
        }
        if (n.op === '=~') {
          const src = await ctx.exp.regex(n.right);
          let re: RegExp;
          try {
            re = new RegExp(src);
          } catch {
            throw new ShellError(`[[: invalid regular expression \`${src}'`, 2);
          }
          const m = re.exec(left);
          if (m) ctx.st.vars.set('BASH_REMATCH', { value: [...m].map((x) => x ?? '') });
          else ctx.st.vars.set('BASH_REMATCH', { value: [] });
          return !!m;
        }
        const right = await ctx.exp.string(n.right);
        if (/^-(eq|ne|lt|le|gt|ge)$/.test(n.op)) {
          const a = await ctx.exp.arith(left);
          const b = await ctx.exp.arith(right);
          return compare(n.op, String(a), String(b), '[[', env)!;
        }
        return compare(n.op, left, right, '[[', env)!;
      }
    }
  };
  return (await ev(e)) ? 0 : 1;
}
