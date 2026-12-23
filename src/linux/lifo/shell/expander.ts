/* 単語の展開。Lifo の expander.ts を作り直した。
   順番は bash と同じ: ブレース展開 → チルダ → 変数・コマンド置換・算術 → 単語の分割 (IFS) → パス名 (ワイルドカード) → 引用符の除去。
   引用符の外の展開結果だけを分け、"$@" と "${a[@]}" は要素ごとに 1 語にする */
import type { VFS } from '../kernel/vfs/index.js';
import { expandGlob, globToRegExp, CLASSES } from '../utils/glob.js';
import { ArithError, evalArith, type ArithVars } from './arith.js';
import { readWord, scanBalanced } from './lexer.js';
import { ShellError, type State } from './state.js';
import type { Word, WordPart } from './types.js';

export interface ExpandHost {
  st: State;
  vfs: VFS;
  /** $( ) と ` ` (サブシェルで動かした標準出力) */
  commandSubst(cmd: string): Promise<string>;
  /** <( ) (結果を置いたファイルのパス) */
  processSubst(cmd: string): Promise<string>;
}

interface Field {
  text: string;
  /** ワイルドカードの型 (引用符の中の文字は \ で逃がしてある) */
  pat: string;
  glob: boolean;
}

type Mode = 'fields' | 'string' | 'pattern' | 'regex';
type Value = { scalar: string } | { list: string[]; star: boolean };

const globEscape = (s: string) => s.replace(/[\\*?[\]]/g, '\\$&');
const regexEscape = (s: string) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

class Builder {
  fields: Field[] = [];
  cur: Field | null = null;
  constructor(private mode: Mode) {}

  add(s: string, quoted: boolean): void {
    const c = (this.cur ??= { text: '', pat: '', glob: false });
    c.text += s;
    if (quoted) c.pat += this.mode === 'regex' ? regexEscape(s) : globEscape(s);
    else {
      c.pat += s;
      if (/[*?[]/.test(s)) c.glob = true;
    }
  }
  brk(force = false): void {
    if (this.cur || force) this.fields.push(this.cur ?? { text: '', pat: '', glob: false });
    this.cur = null;
  }
}

export class Expander {
  constructor(private h: ExpandHost) {}

  private get st(): State {
    return this.h.st;
  }

  /** コマンドの引数に (ブレース展開・分割・ワイルドカードまで) */
  async words(words: Word[]): Promise<string[]> {
    const out: string[] = [];
    for (const w of words) for (const b of braceExpand(w)) out.push(...(await this.fields(b)));
    return out;
  }

  async fields(word: Word): Promise<string[]> {
    const fields = await this.run(word, 'fields');
    const out: string[] = [];
    for (const f of fields) {
      if (f.glob && !this.st.opts.noglob) {
        const m = expandGlob(f.pat, this.st.cwd, this.h.vfs);
        if (m.length) {
          out.push(...m);
          continue;
        }
        if (this.st.shopts.has('nullglob')) continue;
      }
      out.push(f.text);
    }
    return out;
  }

  /** 分けずに 1 つの文字列に (代入の右辺、case の語、[[ ]] の左辺) */
  async string(word: Word): Promise<string> {
    return (await this.run(word, 'string')).map((f) => f.text).join(' ');
  }

  /** ワイルドカードの型として (case のパターン、[[ == ]] の右辺、${v#pat}) */
  async pattern(word: Word): Promise<string> {
    return (await this.run(word, 'pattern')).map((f) => f.pat).join(' ');
  }

  /** [[ =~ ]] の右辺。引用符の中は文字どおり */
  async regex(word: Word): Promise<string> {
    return ereToJs((await this.run(word, 'regex')).map((f) => f.pat).join(' '));
  }

  /** ヒアドキュメントの中身 (区切りを引用符で囲まなかったとき) */
  async heredoc(body: string): Promise<string> {
    const parts: WordPart[] = [];
    let seg = '';
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (c === '\\' && (body[i + 1] === '$' || body[i + 1] === '`' || body[i + 1] === '\\')) {
        if (seg) parts.push({ text: seg, quoted: 'double' });
        seg = '';
        parts.push({ text: body[++i], quoted: 'single' });
      } else if (c === '\\' && body[i + 1] === '\n') i++;
      else if (c === '$' && (body[i + 1] === '(' || body[i + 1] === '{')) {
        const e = body[i + 1] === '{' ? scanBalanced(body, i + 1, '{', '}', true) : scanBalanced(body, i + 1, '(', ')');
        seg += body.slice(i, e);
        i = e - 1;
      } else seg += c;
    }
    if (seg) parts.push({ text: seg, quoted: 'double' });
    return this.string(parts);
  }

  /** 算術式 ($(( )) の中身)。先に $x と $( ) を展開する */
  async arith(expr: string): Promise<number> {
    const text = await this.text(expr);
    try {
      return evalArith(text, this.arithVars());
    } catch (e) {
      if (e instanceof ArithError) throw new ShellError(`${text.replace(/^\s+/, '')}: ${e.message}`, 1, 'arith');
      throw e;
    }
  }

  arithVars(): ArithVars {
    const st = this.st;
    return {
      get: (name, index) => {
        if (index === undefined) return st.get(name);
        return st.element(name, st.isAssoc(name) ? index : String(Number(index)));
      },
      set: (name, value, index) => (index === undefined ? st.set(name, value) : st.setElement(name, index, value)),
    };
  }

  /** $ と ` だけを展開した文字列 (算術式の中身) */
  private async text(s: string): Promise<string> {
    const b = new Builder('string');
    await this.scan(b, s, true);
    b.brk();
    return b.fields.map((f) => f.text).join('');
  }

  private async run(word: Word, mode: Mode): Promise<Field[]> {
    const b = new Builder(mode);
    for (let k = 0; k < word.length; k++) {
      const part = word[k];
      if (part.quoted === 'single') b.add(part.text, true);
      else if (part.quoted === 'double') {
        if (part.text === '') b.add('', true);
        else await this.scan(b, part.text, true, mode);
      } else {
        let text = part.text;
        if (k === 0 && text.startsWith('~')) {
          const m = /^~([+-]?)(?=\/|$)/.exec(text);
          if (m) {
            const dir = m[1] === '+' ? this.st.get('PWD') : m[1] === '-' ? this.st.get('OLDPWD') : this.st.get('HOME');
            if (dir !== undefined) {
              b.add(dir, true);
              text = text.slice(m[0].length);
            }
          }
        }
        if (k === 0 && /^[<>]\(/.test(text)) {
          const end = scanBalanced(text, 1, '(', ')');
          b.add(await this.h.processSubst(text.slice(2, end - 1)), true);
          text = text.slice(end);
        }
        await this.scan(b, text, false, mode);
      }
    }
    b.brk();
    return b.fields;
  }

  /** 文字列の中の $ と ` を展開して b に足す */
  private async scan(b: Builder, s: string, quoted: boolean, mode: Mode = 'string'): Promise<void> {
    let lit = '';
    const flush = () => {
      if (lit) b.add(lit, quoted);
      lit = '';
    };
    for (let i = 0; i < s.length; ) {
      const c = s[i];
      if (c === '`') {
        let j = i + 1;
        let cmd = '';
        while (j < s.length && s[j] !== '`') {
          if (s[j] === '\\' && '\\`$'.includes(s[j + 1])) j++;
          cmd += s[j++];
        }
        flush();
        this.insert(b, { scalar: await this.h.commandSubst(cmd) }, quoted, mode);
        i = j + 1;
        continue;
      }
      if (c !== '$') {
        lit += c;
        i++;
        continue;
      }
      const r = await this.dollar(s, i);
      if (!r) {
        lit += '$';
        i++;
        continue;
      }
      flush();
      this.insert(b, r.value, quoted, mode);
      i = r.end;
    }
    flush();
  }

  private insert(b: Builder, v: Value, quoted: boolean, mode: Mode): void {
    const split = mode === 'fields' && !quoted;
    if ('scalar' in v) {
      if (split) this.split(b, v.scalar);
      else b.add(v.scalar, quoted);
      return;
    }
    const ifs = this.st.get('IFS');
    if (quoted && v.star) b.add(v.list.join(ifs === undefined ? ' ' : ifs.slice(0, 1)), true);
    else if (split) {
      v.list.forEach((x, i) => {
        if (i > 0) b.brk();
        this.split(b, x);
      });
    } else if (quoted && mode === 'fields') {
      v.list.forEach((x, i) => {
        if (i > 0) b.brk();
        b.add(x, true);
      });
    } else if (v.list.length) b.add(v.list.join(v.star && ifs !== undefined ? ifs.slice(0, 1) : ' '), quoted);
  }

  /** 引用符の外の展開結果を IFS で分ける */
  private split(b: Builder, v: string): void {
    const ifs = this.st.get('IFS') ?? ' \t\n';
    if (ifs === '') {
      if (v) b.add(v, false);
      return;
    }
    const isWs = (c: string) => ifs.includes(c) && ' \t\n'.includes(c);
    const isNws = (c: string) => ifs.includes(c) && !' \t\n'.includes(c);
    let i = 0;
    while (i < v.length) {
      if (isWs(v[i]) || isNws(v[i])) {
        let j = i;
        while (j < v.length && isWs(v[j])) j++;
        let force = false;
        if (j < v.length && isNws(v[j])) {
          force = true;
          j++;
          while (j < v.length && isWs(v[j])) j++;
        }
        b.brk(force);
        i = j;
      } else {
        let j = i;
        while (j < v.length && !ifs.includes(v[j])) j++;
        b.add(v.slice(i, j), false);
        i = j;
      }
    }
  }

  /** $ で始まる展開。展開でなければ null */
  private async dollar(s: string, i: number): Promise<{ value: Value; end: number } | null> {
    const n = s[i + 1];
    if (n === undefined) return null;
    if (n === '{') {
      const end = scanBalanced(s, i + 1, '{', '}', true);
      return { value: await this.param(s.slice(i + 2, end - 1)), end };
    }
    if (n === '(' && s[i + 2] === '(') {
      const end = scanBalanced(s, i + 1, '(', ')');
      if (s[end - 2] === ')') return { value: { scalar: String(await this.arith(s.slice(i + 3, end - 2))) }, end };
    }
    if (n === '(') {
      const end = scanBalanced(s, i + 1, '(', ')');
      return { value: { scalar: await this.h.commandSubst(s.slice(i + 2, end - 1)) }, end };
    }
    if ('@*#?$!-0123456789'.includes(n)) return { value: this.special(n), end: i + 2 };
    const m = /^[A-Za-z_]\w*/.exec(s.slice(i + 1));
    if (!m) return null;
    return { value: { scalar: this.scalar(m[0]) }, end: i + 1 + m[0].length };
  }

  /** bash -c では 127、スクリプトと端末では 1 (bash と同じ) */
  private unbound(name: string): never {
    throw new ShellError(`${name}: unbound variable`, this.st.dashC ? 127 : 1);
  }

  private scalar(name: string): string {
    const v = this.st.get(name);
    if (v === undefined && this.st.opts.nounset) this.unbound(name);
    return v ?? '';
  }

  private special(n: string): Value {
    const st = this.st;
    switch (n) {
      case '@': return { list: st.positional, star: false };
      case '*': return { list: st.positional, star: true };
      case '#': return { scalar: String(st.positional.length) };
      case '?': return { scalar: String(st.status) };
      case '$': return { scalar: String(st.pid) };
      case '!': return { scalar: st.lastBg };
      case '-': return { scalar: st.flags() };
      case '0': return { scalar: st.arg0 };
    }
    const v = st.positional[Number(n) - 1];
    if (v === undefined && st.opts.nounset) this.unbound(n);
    return { scalar: v ?? '' };
  }

  /** ${...} の中身 */
  private async param(inner: string): Promise<Value> {
    const bad: () => never = () => {
      throw new ShellError(`\${${inner}}: bad substitution`);
    };
    const NAME = /^([A-Za-z_]\w*|\d+|[@*#?$!-])/;
    if (inner === '#') return this.special('#');
    // ${#name} ${#a[@]}
    if (inner.startsWith('#') && /^#([A-Za-z_]\w*|\d+|[@*#?$!-])(\[[^\]]*\])?$/.test(inner)) {
      const ref = await this.ref(inner.slice(1), bad);
      const v = await this.lookup(ref);
      if (v.value === undefined && this.st.opts.nounset && !ref.all) this.unbound(ref.name);
      if (v.value && 'list' in v.value) return { scalar: String(v.value.list.length) };
      return { scalar: String([...(v.value?.scalar ?? '')].length) };
    }
    let indirect = false;
    let body = inner;
    if (body.startsWith('!') && body.length > 1) {
      indirect = true;
      body = body.slice(1);
      const pre = /^([A-Za-z_]\w*)([*@])$/.exec(body);
      if (pre) return { list: [...this.st.vars.keys()].filter((k) => k.startsWith(pre[1]) && this.st.vars.get(k)!.value !== undefined).sort(), star: pre[2] === '*' };
      const keys = /^([A-Za-z_]\w*)\[([@*])\]$/.exec(body);
      if (keys) return { list: this.st.keys(keys[1]), star: keys[2] === '*' };
    }
    const m = NAME.exec(body);
    if (!m) bad();
    let end = m[0].length;
    if (body[end] === '[') {
      let depth = 0;
      for (; end < body.length; end++) {
        if (body[end] === '[') depth++;
        else if (body[end] === ']' && --depth === 0) break;
      }
      if (end >= body.length) bad();
      end++;
    }
    let ref = await this.ref(body.slice(0, end), bad);
    const op = body.slice(end);
    if (indirect) {
      const target = (await this.lookup(ref)).value;
      const t = target && 'scalar' in target ? target.scalar : '';
      if (!t) {
        if (this.st.opts.nounset) this.unbound(ref.name);
        return { scalar: '' };
      }
      if (!/^([A-Za-z_]\w*|\d+)(\[[^\]]*\])?$/.test(t)) throw new ShellError(`${t}: invalid variable name`);
      ref = await this.ref(t, bad);
    }
    const { value } = await this.lookup(ref);
    return this.operate(ref, value, op, bad);
  }

  private async ref(s: string, bad: () => never): Promise<{ name: string; index?: string; all?: '@' | '*' }> {
    const m = /^([A-Za-z_]\w*|\d+|[@*#?$!-])(?:\[(.*)\])?$/s.exec(s);
    if (!m) bad();
    if (m[2] === undefined) return { name: m[1] };
    if (m[2] === '@' || m[2] === '*') return { name: m[1], all: m[2] };
    const idx = this.st.isAssoc(m[1]) ? await this.string(readWord(m[2], 0, true).parts) : String(await this.arith(m[2]));
    return { name: m[1], index: idx };
  }

  private async lookup(ref: { name: string; index?: string; all?: '@' | '*' }): Promise<{ value?: Value }> {
    const st = this.st;
    if (ref.all) {
      if (ref.name === '@' || ref.name === '*') return { value: { list: st.positional, star: ref.all === '*' } };
      const list = st.list(ref.name);
      return { value: list === undefined ? undefined : { list, star: ref.all === '*' } };
    }
    if (ref.index !== undefined) {
      const v = st.element(ref.name, ref.index);
      return { value: v === undefined ? undefined : { scalar: v } };
    }
    if (/^[@*#?$!-]$|^\d+$/.test(ref.name)) {
      if (/^\d+$/.test(ref.name) && ref.name !== '0') {
        const v = st.positional[Number(ref.name) - 1];
        return { value: v === undefined ? undefined : { scalar: v } };
      }
      return { value: this.special(ref.name) };
    }
    const v = st.get(ref.name);
    return { value: v === undefined ? undefined : { scalar: v } };
  }

  private async operate(ref: { name: string; index?: string; all?: '@' | '*' }, value: Value | undefined, op: string, bad: () => never): Promise<Value> {
    const st = this.st;
    const isNull = (v: Value | undefined) => v === undefined || ('scalar' in v ? v.scalar === '' : v.list.length === 0);
    const operand = async (s: string) => this.string(readWord(s, 0, 'all').parts);
    const pattern = async (s: string) => this.pattern(readWord(s, 0, 'all').parts);
    const each = async (f: (s: string) => string | Promise<string>): Promise<Value> => {
      if (value === undefined) return { scalar: '' };
      if ('scalar' in value) return { scalar: await f(value.scalar) };
      const list: string[] = [];
      for (const x of value.list) list.push(await f(x));
      return { list, star: value.star };
    };
    const name = ref.name + (ref.index !== undefined ? `[${ref.index}]` : '');

    if (op === '') {
      if (value === undefined && st.opts.nounset && !(ref.all && (ref.name === '@' || ref.name === '*'))) this.unbound(ref.all ? `${ref.name}[${ref.all}]` : name);
      return value ?? { scalar: '' };
    }
    const m = /^(:?)([-=?+])([\s\S]*)$/.exec(op);
    if (m) {
      const missing = m[1] ? isNull(value) : value === undefined;
      switch (m[2]) {
        case '-': return missing ? { scalar: await operand(m[3]) } : value!;
        case '+': return missing ? { scalar: '' } : { scalar: await operand(m[3]) };
        case '=': {
          if (!missing) return value!;
          if (!/^[A-Za-z_]/.test(ref.name)) throw new ShellError(`$${ref.name}: cannot assign in this way`);
          const v = await operand(m[3]);
          if (ref.index !== undefined) st.setElement(ref.name, ref.index, v);
          else st.set(ref.name, v);
          return { scalar: v };
        }
        case '?':
          if (!missing) return value!;
          throw new ShellError(`${name}: ${m[3] ? await operand(m[3]) : 'parameter null or not set'}`, st.dashC ? 127 : 1);
      }
    }
    if (value === undefined && st.opts.nounset) this.unbound(name);
    const sub = /^:\s*([^:]*)(?::([\s\S]*))?$/.exec(op);
    if (sub) {
      const off = await this.arith(sub[1]);
      const len = sub[2] === undefined ? undefined : await this.arith(sub[2]);
      const cut = <T,>(xs: T[], base = 0): T[] => {
        let from = off < 0 ? xs.length + off : off - base;
        if (from < 0) from = off < 0 ? xs.length + 1 : 0;
        if (len === undefined) return xs.slice(from);
        if (len < 0) {
          const to = xs.length + len;
          if (to < from) throw new ShellError(`${sub[2]}: substring expression < 0`);
          return xs.slice(from, to);
        }
        return xs.slice(from, from + len);
      };
      if (value === undefined) return { scalar: '' };
      if ('scalar' in value) return { scalar: cut([...value.scalar]).join('') };
      if (ref.name === '@' || ref.name === '*') return { list: cut([st.arg0, ...value.list]), star: value.star };
      return { list: cut(value.list), star: value.star };
    }
    const strip = /^(##?|%%?)([\s\S]*)$/.exec(op);
    if (strip) {
      const re = new RegExp(`^${globToRegExp(await pattern(strip[2]))}$`);
      return each((v) => {
        const n = v.length;
        if (strip[1] === '#') { for (let k = 0; k <= n; k++) if (re.test(v.slice(0, k))) return v.slice(k); }
        else if (strip[1] === '##') { for (let k = n; k >= 0; k--) if (re.test(v.slice(0, k))) return v.slice(k); }
        else if (strip[1] === '%') { for (let k = n; k >= 0; k--) if (re.test(v.slice(k))) return v.slice(0, k); }
        else for (let k = 0; k <= n; k++) if (re.test(v.slice(k))) return v.slice(0, k);
        return v;
      });
    }
    const rep = /^\/([/#%]?)((?:\\.|[^/])*)(?:\/([\s\S]*))?$/.exec(op);
    if (rep) {
      const pat = globToRegExp(await pattern(rep[2]));
      const to = rep[3] === undefined ? '' : await operand(rep[3]);
      if (!rep[2]) return each((v) => v);
      const re = new RegExp(rep[1] === '#' ? `^${pat}` : rep[1] === '%' ? `${pat}$` : pat, rep[1] === '/' ? 'g' : '');
      return each((v) => v.replace(re, () => to));
    }
    const kase = /^(\^\^?|,,?)(.*)$/.exec(op);
    if (kase) {
      const up = kase[1][0] === '^';
      const f = (c: string) => (up ? c.toUpperCase() : c.toLowerCase());
      return each((v) => (kase[1].length === 2 ? f(v) : f(v.slice(0, 1)) + v.slice(1)));
    }
    if (op === '@Q') return each((v) => `'${v.replace(/'/g, `'\\''`)}'`);
    if (op === '@U') return each((v) => v.toUpperCase());
    if (op === '@L') return each((v) => v.toLowerCase());
    return bad();
  }
}

/** ERE の文字クラス ([[:digit:]]) を JavaScript の正規表現に */
export function ereToJs(s: string): string {
  return s.replace(/\[:([a-z]+):\]/g, (m, c: string) => CLASSES[c] ?? m);
}

/** ブレース展開 ({a,b}、{1..5}、{a..e}、{01..10..2})。引用符の外の 1 つの片の中だけを見る */
export function braceExpand(word: Word): Word[] {
  for (let k = 0; k < word.length; k++) {
    const part = word[k];
    if (part.quoted !== 'none' || !part.text.includes('{')) continue;
    const t = part.text;
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '$' && (t[i + 1] === '{' || t[i + 1] === '(')) {
        i = scanBalanced(t, i + 1, t[i + 1], t[i + 1] === '{' ? '}' : ')') - 1;
        continue;
      }
      if (t[i] !== '{') continue;
      let depth = 0;
      let j = i;
      const commas: number[] = [];
      for (; j < t.length; j++) {
        if (t[j] === '$' && (t[j + 1] === '{' || t[j + 1] === '(')) {
          j = scanBalanced(t, j + 1, t[j + 1], t[j + 1] === '{' ? '}' : ')') - 1;
          continue;
        }
        if (t[j] === '{') depth++;
        else if (t[j] === '}' && --depth === 0) break;
        else if (t[j] === ',' && depth === 1) commas.push(j);
      }
      if (j >= t.length) break;
      const inner = t.slice(i + 1, j);
      let alts: string[] | null;
      if (commas.length) {
        alts = [];
        let from = i + 1;
        for (const c of [...commas, j]) {
          alts.push(t.slice(from, c));
          from = c + 1;
        }
      } else alts = sequence(inner);
      if (!alts) continue;
      const pre = t.slice(0, i);
      const post = t.slice(j + 1);
      return alts.flatMap((a) => braceExpand([...word.slice(0, k), { text: pre + a + post, quoted: 'none' }, ...word.slice(k + 1)]));
    }
  }
  return [word];
}

function sequence(s: string): string[] | null {
  const num = /^(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?$/.exec(s);
  const chr = /^([a-zA-Z])\.\.([a-zA-Z])(?:\.\.(-?\d+))?$/.exec(s);
  const m = num ?? chr;
  if (!m) return null;
  const a = num ? Number(m[1]) : m[1].charCodeAt(0);
  const b = num ? Number(m[2]) : m[2].charCodeAt(0);
  const step = Math.abs(Number(m[3] ?? 1)) || 1;
  const width = num && /^-?0\d/.test(m[1] + ' ' + m[2]) ? Math.max(m[1].length, m[2].length) : 0;
  const pad = (n: number) => (width ? (n < 0 ? '-' + String(-n).padStart(width - 1, '0') : String(n).padStart(width, '0')) : String(n));
  const out: string[] = [];
  for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? step : -step) {
    out.push(num ? pad(x) : String.fromCharCode(x));
    if (out.length > 100000) break;
  }
  return out;
}
