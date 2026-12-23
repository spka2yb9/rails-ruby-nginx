/* シェルの状態 (変数、配列、位置パラメータ、関数、オプション)。Lifo は env の 1 つのオブジェクトだけだった。
   サブシェル (パイプライン、$( )、( )) は clone() した状態で動かし、変更を親に返さない (bash と同じ) */
import type { FunctionDef } from './types.js';

export type Value = string | Array<string | undefined> | Map<string, string>;

export interface Var {
  value?: Value;
  exported?: boolean;
  readonly?: boolean;
  integer?: boolean;
}

export class ShellError extends Error {
  /** arith: 算術の誤り (その行の残りだけを捨てる。変数の誤りはスクリプトごと止まる) */
  constructor(message: string, public status = 1, public kind: 'arith' | '' = '') {
    super(message);
  }
}

export interface Options {
  allexport: boolean;
  errexit: boolean;
  nounset: boolean;
  xtrace: boolean;
  pipefail: boolean;
  noglob: boolean;
  noclobber: boolean;
}

export const OPTION_LETTERS: Record<string, keyof Options> = { a: 'allexport', e: 'errexit', u: 'nounset', x: 'xtrace', f: 'noglob', C: 'noclobber' };

const cloneVar = (v: Var): Var => ({ ...v, value: Array.isArray(v.value) ? [...v.value] : v.value instanceof Map ? new Map(v.value) : v.value });

export const BASH_VERSION = '5.2.21(1)-release';

export class State {
  vars = new Map<string, Var>();
  positional: string[] = [];
  arg0 = 'bash';
  cwd = '/';
  functions = new Map<string, FunctionDef>();
  aliases = new Map<string, string>();
  /** shopt -s で入れたもの (histappend など) */
  shopts = new Set<string>();
  /** complete で登録した補完 (コマンド名 → complete に渡した引数。-C '/usr/local/bin/aws_completer' など) */
  completions = new Map<string, string[]>();
  opts: Options = { allexport: false, errexit: false, nounset: false, xtrace: false, pipefail: false, noglob: false, noclobber: false };
  status = 0;
  lastBg = '';
  /** 関数の中の local が隠した外側の変数 (呼び出しごと) */
  locals: Array<Map<string, Var | undefined>> = [];
  funcNames: string[] = [];
  /** 端末で打っている (エラーの頭が bash: になる)。スクリプトなら false */
  interactive = true;
  /** エラーの頭に出す名前 (スクリプトの名前)。端末なら bash */
  scriptName = 'bash';
  sourceDepth = 0;
  /** bash -c で動いている (構文の誤りの頭が bash: -c: line 1: になる) */
  dashC = false;
  /** sh (Ubuntu の /bin/sh は dash) として動いている: #!/bin/sh のスクリプト、sh x.sh、sh -c。誤りを dash の形で出す
   *  (x.sh: 3: nosuch: not found)。中身は bash のまま動かす (ponytail: dash に無い [[ ]] や配列も通る) */
  dash = false;
  loopDepth = 0;
  subshell = 0;
  lineno = 0;
  traps = new Map<string, string>();
  pid = 4242;
  /** 代入だけのコマンドの終了コード (x=$(false) は 1) */
  substStatus = 0;
  /** set -x の + の数 ($( ) の中で増える) */
  subshellTrace = 0;
  getoptsInd = 0;
  getoptsPos = 0;
  started: number;

  constructor(public now: () => number = Date.now) {
    this.started = now();
  }

  clone(): State {
    const s = Object.assign(Object.create(State.prototype) as State, this);
    s.vars = new Map([...this.vars].map(([k, v]) => [k, cloneVar(v)]));
    s.positional = [...this.positional];
    s.functions = new Map(this.functions);
    s.aliases = new Map(this.aliases);
    s.opts = { ...this.opts };
    s.shopts = new Set(this.shopts);
    s.completions = new Map(this.completions);
    s.locals = this.locals.map((m) => new Map(m));
    s.funcNames = [...this.funcNames];
    s.traps = new Map();
    return s;
  }

  /** bash script.sh / ./script.sh で起動する子のシェル: export した変数だけを引き継ぐ */
  child(): State {
    const s = new State(this.now);
    for (const [k, v] of this.vars) if (v.exported && typeof v.value === 'string') s.vars.set(k, { value: v.value, exported: true });
    s.cwd = this.cwd;
    s.interactive = false;
    s.vars.set('SHLVL', { value: String(Number(this.get('SHLVL') ?? 0) + 1), exported: true });
    if (!s.vars.has('OLDPWD')) s.vars.set('OLDPWD', { exported: true });
    s.pid = this.pid + 1 + Math.floor(Math.random() * 1000);
    return s;
  }

  /** 外のコマンドに渡す環境変数 (export したものだけ) */
  environ(): Record<string, string> {
    const env: Record<string, string> = {};
    for (const [k, v] of this.vars) if (v.exported && typeof v.value === 'string') env[k] = v.value;
    return env;
  }

  private dynamic(name: string): string | string[] | undefined {
    switch (name) {
      case 'RANDOM': return String(Math.floor(Math.random() * 32768));
      case 'SECONDS': return String(Math.floor((this.now() - this.started) / 1000));
      case 'EPOCHSECONDS': return String(Math.floor(this.now() / 1000));
      case 'LINENO': return String(this.lineno);
      case 'BASH_SUBSHELL': return String(this.subshell);
      case 'BASHPID': return String(this.pid + this.subshell);
      case 'PPID': return '4200';
      case 'UID':
      case 'EUID': return '1000';
      case 'BASH_VERSION': return BASH_VERSION;
      case 'BASH': return '/usr/bin/bash';
      case 'FUNCNAME': return this.funcNames.length ? [...this.funcNames].reverse() : undefined;
    }
    return undefined;
  }

  has(name: string): boolean {
    return this.vars.get(name)?.value !== undefined || this.dynamic(name) !== undefined;
  }

  /** 変数の値。配列なら [0] (bash と同じ) */
  get(name: string): string | undefined {
    const v = this.vars.get(name)?.value;
    if (v === undefined) {
      const d = this.dynamic(name);
      return Array.isArray(d) ? d[0] : d;
    }
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return v[0];
    return v.get('0');
  }

  /** 配列の要素の一覧 (${a[@]})。普通の変数なら 1 つ */
  list(name: string): string[] | undefined {
    const v = this.vars.get(name)?.value;
    if (v === undefined) {
      const d = this.dynamic(name);
      return d === undefined ? undefined : Array.isArray(d) ? d : [d];
    }
    if (typeof v === 'string') return [v];
    if (Array.isArray(v)) return v.filter((x): x is string => x !== undefined);
    return [...v.values()];
  }

  keys(name: string): string[] {
    const v = this.vars.get(name)?.value;
    if (v === undefined) return [];
    if (typeof v === 'string') return ['0'];
    if (Array.isArray(v)) return v.flatMap((x, i) => (x === undefined ? [] : [String(i)]));
    return [...v.keys()];
  }

  isAssoc(name: string): boolean {
    return this.vars.get(name)?.value instanceof Map;
  }

  element(name: string, key: string): string | undefined {
    const v = this.vars.get(name)?.value;
    if (v === undefined) {
      const d = this.dynamic(name);
      return Array.isArray(d) ? d[Number(key)] : key === '0' ? d : undefined;
    }
    if (v instanceof Map) return v.get(key);
    const i = Number(key);
    if (typeof v === 'string') return i === 0 ? v : undefined;
    return v[i < 0 ? v.length + i : i];
  }

  private writable(name: string): Var {
    const cur = this.vars.get(name);
    if (cur?.readonly) throw new ShellError(`${name}: readonly variable`);
    if (cur) return cur;
    const v: Var = {};
    this.vars.set(name, v);
    return v;
  }

  set(name: string, value: string, opts: { append?: boolean; export?: boolean } = {}): void {
    const v = this.writable(name);
    if (Array.isArray(v.value)) v.value[0] = opts.append ? (v.value[0] ?? '') + value : value;
    else if (v.value instanceof Map) v.value.set('0', opts.append ? (v.value.get('0') ?? '') + value : value);
    else v.value = opts.append ? (v.value ?? '') + value : value;
    if (opts.export || this.opts.allexport) v.exported = true;
  }

  setElement(name: string, key: string, value: string, append = false): void {
    const v = this.writable(name);
    if (v.value instanceof Map) {
      v.value.set(key, append ? (v.value.get(key) ?? '') + value : value);
      return;
    }
    if (!Array.isArray(v.value)) v.value = v.value === undefined ? [] : [v.value];
    let i = Number(key);
    if (i < 0) i += v.value.length;
    if (!Number.isInteger(i) || i < 0) throw new ShellError(`${name}[${key}]: bad array subscript`);
    v.value[i] = append ? (v.value[i] ?? '') + value : value;
  }

  setArray(name: string, value: Array<string | undefined> | Map<string, string>, append = false): void {
    const v = this.writable(name);
    if (append && v.value !== undefined) {
      if (v.value instanceof Map && value instanceof Map) for (const [k, x] of value) v.value.set(k, x);
      else if (Array.isArray(value)) v.value = [...(Array.isArray(v.value) ? v.value : v.value instanceof Map ? [...v.value.values()] : [v.value]), ...value];
      return;
    }
    v.value = value;
  }

  unset(name: string): void {
    const v = this.vars.get(name);
    if (v?.readonly) throw new ShellError(`${name}: cannot unset: readonly variable`);
    if (this.locals.length && this.locals.at(-1)!.has(name)) {
      if (v) v.value = undefined;
      return;
    }
    this.vars.delete(name);
  }

  unsetElement(name: string, key: string): void {
    const v = this.vars.get(name);
    if (!v || v.value === undefined) return;
    if (v.readonly) throw new ShellError(`${name}: cannot unset: readonly variable`);
    if (v.value instanceof Map) v.value.delete(key);
    else if (Array.isArray(v.value)) delete v.value[Number(key) < 0 ? v.value.length + Number(key) : Number(key)];
    else if (key === '0') this.vars.delete(name);
  }

  /** local x: いまの関数を抜けるときに元へ戻す */
  makeLocal(name: string): void {
    const frame = this.locals.at(-1)!;
    if (!frame.has(name)) {
      const cur = this.vars.get(name);
      frame.set(name, cur && cloneVar(cur));
      this.vars.set(name, { exported: cur?.exported });
    }
  }

  pushFrame(name: string): void {
    this.locals.push(new Map());
    this.funcNames.push(name);
  }

  popFrame(): void {
    const frame = this.locals.pop()!;
    this.funcNames.pop();
    for (const [k, v] of frame) {
      if (v) this.vars.set(k, v);
      else this.vars.delete(k);
    }
  }

  /** $- の値 */
  flags(): string {
    let f = this.interactive ? 'hiB' : 'hB';
    for (const [letter, name] of Object.entries(OPTION_LETTERS)) if (this.opts[name]) f += letter;
    return f + (this.interactive ? 'Hs' : '');
  }
}
