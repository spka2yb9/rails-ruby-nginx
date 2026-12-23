/* コマンドの履歴 (端末で打った行)。bash と同じく、
   - 打った行は実行する前に履歴に入る (HISTCONTROL=ignorespace / ignoredups / ignoreboth / erasedups、HISTSIZE で古いものから消える)
   - ~/.bash_history (HISTFILE) は端末を開いたときに読み、閉じたとき (save) に書く。shopt -s histappend なら書いていない分だけ足す。
     HISTFILESIZE を超えた古い行はファイルから消える
   - !! / !n / !-n / !文字列 / !$ / !* / ^古^新 は、実行する前に打った行を置き換える (置き換えた行を画面に出す)。
     bash と同じく、ヒアドキュメントの本文の行と、語の頭の # から後ろ (#!/bin/bash) は置き換えない。
     ダブルクォートの中の ! は置き換える ("[?!contains(...)]" は event not found) */
import type { VFS } from '../kernel/vfs/index.js';
import { resolve } from '../utils/path.js';
import type { State } from './state.js';

export class History {
  lines: string[] = [];
  /** lines[0] の番号 */
  base = 1;
  /** ファイルに書いた (またはファイルから読んだ) 行の数 (lines の頭から) */
  written = 0;

  private size(st: State, name: string, fallback: number): number {
    const v = st.get(name);
    if (v === undefined || v === '' || !/^-?\d+$/.test(v)) return fallback;
    return Number(v) < 0 ? Infinity : Number(v);
  }

  private trim(st: State): void {
    const max = this.size(st, 'HISTSIZE', 500);
    const drop = this.lines.length - max;
    if (drop <= 0) return;
    this.lines.splice(0, drop);
    this.base += drop;
    this.written = Math.max(0, this.written - drop);
  }

  add(line: string, st: State): void {
    const text = line.replace(/\n+$/, '');
    if (!text.trim()) return;
    const control = (st.get('HISTCONTROL') ?? '').split(':');
    if ((control.includes('ignorespace') || control.includes('ignoreboth')) && /^[ \t]/.test(text)) return;
    if ((control.includes('ignoredups') || control.includes('ignoreboth')) && this.lines.at(-1) === text) return;
    if (control.includes('erasedups')) {
      for (let i = this.lines.length - 1; i >= 0; i--) {
        if (this.lines[i] !== text) continue;
        this.lines.splice(i, 1);
        if (i < this.written) this.written--;
      }
    }
    this.lines.push(text);
    this.trim(st);
  }

  private file(st: State, given?: string): string | null {
    const f = given ?? st.get('HISTFILE');
    return f ? resolve(st.cwd, f) : null;
  }

  /** ファイルを読んで足す (端末を開いたとき、history -r) */
  read(vfs: VFS, st: State, given?: string): boolean {
    const path = this.file(st, given);
    if (!path) return false;
    let text: string;
    try {
      text = vfs.readFileString(path);
    } catch {
      return false;
    }
    for (const l of text.split('\n')) if (l) this.lines.push(l);
    this.trim(st);
    this.written = this.lines.length;
    return true;
  }

  /** 書く。append なら書いていない分だけ足す (history -a、histappend の端末を閉じたとき)。そのあと HISTFILESIZE 行に切る */
  write(vfs: VFS, st: State, append: boolean, given?: string): void {
    const c = this.contents(vfs, st, append, given);
    if (!c) return;
    try {
      vfs.writeFile(c.path, c.text);
      this.written = this.lines.length;
    } catch {
      /* 書けない場所 (bash も黙っている) */
    }
  }

  /** 書いたときのファイルの中身 (書かずに求める) */
  contents(vfs: VFS, st: State, append: boolean, given?: string): { path: string; text: string } | null {
    const path = this.file(st, given);
    if (!path) return null;
    let old = '';
    if (append) {
      try {
        old = vfs.readFileString(path);
      } catch {
        old = '';
      }
    }
    const add = append ? this.lines.slice(this.written) : this.lines;
    let all = [...old.split('\n').filter(Boolean), ...add];
    const max = this.size(st, 'HISTFILESIZE', this.size(st, 'HISTSIZE', 500));
    if (all.length > max) all = all.slice(all.length - max);
    return { path, text: all.length ? all.join('\n') + '\n' : '' };
  }

  clear(): void {
    this.lines = [];
    this.base = 1;
    this.written = 0;
  }

  /** 端末に打った (貼り付けた) 入力の各行を expand する。ヒアドキュメントの本文の行はそのまま */
  expandInput(src: string): { line: string; changed: boolean } | { error: string } {
    const out: string[] = [];
    let changed = false;
    /** これから来るヒアドキュメントの終わりの行 (<<- なら先頭のタブを除いて比べる) */
    const pending: { delim: string; tabs: boolean }[] = [];
    for (const line of src.split('\n')) {
      const doc = pending[0];
      if (doc) {
        if ((doc.tabs ? line.replace(/^\t+/, '') : line) === doc.delim) pending.shift();
        out.push(line);
        continue;
      }
      const h = this.expand(line);
      if ('error' in h) return h;
      changed ||= h.changed;
      out.push(h.line);
      for (const m of h.line.matchAll(/(?<!<)<<(?!<)(-?)\s*(?:'([^']*)'|"([^"]*)"|\\?([^\s;&|<>()'"]+))/g)) pending.push({ delim: m[2] ?? m[3] ?? m[4], tabs: m[1] === '-' });
    }
    return { line: out.join('\n'), changed };
  }

  /** !! などを置き換える。置き換えたら changed。見つからなければ error (bash: !x: event not found) */
  expand(line: string): { line: string; changed: boolean } | { error: string } {
    const last = this.lines.at(-1);
    const quick = /^\^([^^]*)\^([^^\n]*)\^?(.*)$/s.exec(line);
    if (quick) {
      if (last === undefined || !last.includes(quick[1])) return { error: `:s${quick[1]}^${quick[2]}: substitution failed` };
      return { line: last.replace(quick[1], quick[2]) + quick[3], changed: true };
    }
    if (!line.includes('!')) return { line, changed: false };
    const words = (s: string) => s.trim().split(/\s+/);
    let out = '';
    let changed = false;
    let single = false;
    let double = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      // ダブルクォートの中のシングルクォートは、! を守らない
      if (c === "'" && !double) single = !single;
      if (c === '"' && !single) double = !double;
      // 語の頭の # (履歴のコメントの文字) から後ろは置き換えない
      if (c === '#' && !single && !double && (i === 0 || /[\s;&()|<>]/.test(line[i - 1]))) {
        out += line.slice(i);
        break;
      }
      if (c === '\\' && line[i + 1] === '!') {
        out += '\\!';
        i++;
        continue;
      }
      if (c !== '!' || single || i + 1 >= line.length || /[\s=(]/.test(line[i + 1])) {
        out += c;
        continue;
      }
      const rest = line.slice(i + 1);
      let m: RegExpExecArray | null;
      let event: string | undefined;
      let len: number;
      if (rest[0] === '!') {
        event = last;
        len = 1;
      } else if ((m = /^-?\d+/.exec(rest))) {
        const n = Number(m[0]);
        event = n < 0 ? this.lines[this.lines.length + n] : this.lines[n - this.base];
        len = m[0].length;
      } else if (rest[0] === '$' || rest[0] === '^' || rest[0] === '*') {
        event = last;
        len = 0;
      } else if ((m = /^\?([^?\n]*)\??/.exec(rest))) {
        event = [...this.lines].reverse().find((l) => l.includes(m![1]));
        len = m[0].length;
      } else if ((m = /^[^\s;&|<>()`"']+/.exec(rest))) {
        const prefix = m[0].replace(/:.*$/, '');
        event = [...this.lines].reverse().find((l) => l.startsWith(prefix));
        len = prefix.length;
      } else {
        out += c;
        continue;
      }
      const spec = line.slice(i, i + 1 + len);
      if (event === undefined) return { error: `${spec}: event not found` };
      let value = event;
      // 語の指定 (!$ !^ !* と、!!:$ のような : の後ろ)
      const w = /^:?([$^*]|\d+)/.exec(rest.slice(len));
      if (w && (len === 0 || rest[len] === ':')) {
        const ws = words(event);
        const d = w[1];
        const picked = d === '$' ? ws.at(-1) : d === '^' ? ws[1] : d === '*' ? ws.slice(1).join(' ') : ws[Number(d)];
        if (picked === undefined) return { error: `${spec}${w[0]}: bad word specifier` };
        value = picked;
        len += w[0].length;
      }
      out += value;
      changed = true;
      i += len;
    }
    return { line: out, changed };
  }
}
