/* help (bash 5.2 の builtins/help.def と同じ形)。中身は help-topics.ts (本物の bash から作ったもの。使うときに読む)
   - 引数なし: 組み込みの一覧を 2 列で。列の幅は COLUMNS の半分 (無ければ端末の幅、それも無ければ 80)。はみ出す書き方は > で切る
   - help パターン…: 名前そのものかパターンに合うもの。1 つも無ければ前方一致 (help c は c で始まるものすべて)
     -d は 1 行の説明、-s は書き方だけ、-m は man の形。1 つ目のパターンがワイルドカードなら、見出しを付ける */
import { BASH_VERSION, ShellError } from './state.js';
import type { Exec } from './interpreter.js';

const HEADER = `These shell commands are defined internally.  Type \`help' to see this list.
Type \`help name' to find out more about the function \`name'.
Use \`info bash' to find out more about the shell in general.
Use \`man -k' or \`info' to find out more about commands not in this list.

A star (*) next to a name means that the command is disabled.

`;
const VERSION = `GNU bash, version ${BASH_VERSION} (x86_64-pc-linux-gnu)`;

/** パターン (* ? [...]) に名前が合うか */
function globMatch(pattern: string, name: string): boolean {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') re += '.*';
    else if (c === '?') re += '.';
    else if (c === '[' && pattern.indexOf(']', i + 2) > 0) {
      const end = pattern.indexOf(']', i + 2);
      re += `[${pattern.slice(i + 1, end).replace(/^!/, '^').replace(/\\/g, '\\\\')}]`;
      i = end;
    } else re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 's').test(name);
}

export async function help(args: string[], x: Exec): Promise<number> {
  const { TOPICS } = await import('./help-topics.js');
  const out = (s: string) => x.io.stdout.write(s);
  const flags = { d: false, m: false, s: false };
  let i = 0;
  for (; i < args.length && /^-./.test(args[i]); i++) {
    if (args[i] === '--') {
      i++;
      break;
    }
    for (const c of args[i].slice(1)) {
      if (!(c in flags)) throw new ShellError(`help: -${c}: invalid option\nhelp: usage: help [-dms] [pattern ...]`, 2);
      flags[c as keyof typeof flags] = true;
    }
  }
  const patterns = args.slice(i);
  if (!patterns.length) {
    // bash の default_columns (COLUMNS、端末の幅、80) の半分。128 より広くはしない
    const columns = Number(x.st.get('COLUMNS')) || (x.io.stdout.tty && x.io.tty?.cols) || 80;
    const half = Math.min(Math.floor(columns / 2), 128);
    const width = half > 3 ? half : 40;
    const height = Math.ceil(TOPICS.length / 2);
    // dispcolumn: 幅 - 2 文字に届いたら、その位置を > にする (ちょうど収まる長さでも > が付く)。右の列は幅を 1 つ狭くする (bash と同じ)
    const cell = (n: number, w: number) => {
      const s = ' ' + TOPICS[n][1];
      return s.length >= w - 2 ? s.slice(0, w - 2) + '>' : s;
    };
    let text = `${VERSION}\n${HEADER}`;
    for (let r = 0; r < height; r++) {
      const right = r + height < TOPICS.length;
      text += (right ? cell(r, width).padEnd(width) + cell(r + height, width - 1) : cell(r, width)) + '\n';
    }
    out(text);
    return 0;
  }
  // glob_pattern_p: * か ?、閉じた [...] があればワイルドカード ([[ だけでは違う)
  if (/[*?]|\[.*\]/.test(patterns[0])) out(`Shell commands matching keyword${patterns.length > 1 ? 's' : ''} \`${patterns.join(', ')}'\n\n`);
  let found = 0;
  for (const p of patterns) {
    const exact = TOPICS.filter(([name]) => name === p || globMatch(p, name));
    for (const [name, short, desc, long] of exact.length ? exact : TOPICS.filter(([name]) => name.startsWith(p))) {
      found++;
      if (flags.d) out(`${name} - ${desc}\n`);
      else if (flags.m) out(`NAME\n    ${name} - ${desc}\n\nSYNOPSIS\n    ${short}\n\nDESCRIPTION\n${long}\nSEE ALSO\n    bash(1)\n\nIMPLEMENTATION\n    ${VERSION}\n    Copyright (C) 2022 Free Software Foundation, Inc.\n    License GPLv3+: GNU GPL version 3 or later <http://gnu.org/licenses/gpl.html>\n\n`);
      else out(`${name}: ${short}\n${flags.s ? '' : long}`);
    }
  }
  if (found) return 0;
  const p = patterns.at(-1)!;
  throw new ShellError(`help: no help topics match \`${p}'.  Try \`help help' or \`man -k ${p}' or \`info ${p}'.`, 1);
}
