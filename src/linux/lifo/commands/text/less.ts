/* less (ページャー)。Lifo には無かったので足した。全画面 (代替画面) で、
   スクロール (↑ ↓ j k Enter、スペース f b、d u、g G < >、PageUp PageDown Home End)、q で終わる、/ で探す (n N)。
   標準出力が端末でなければ cat と同じ。-F (1 画面に収まれば出して終わる)、-X (代替画面を使わない)、-R、-S (折り返さない)、-N (行番号)。
   オプションは環境変数 LESS からも読む (AWS CLI は LESS が無ければ FRX を渡す) */
import { resolve } from '../../utils/path.js';
import { VFSError } from '../../kernel/vfs/index.js';
import type { Command, TerminalHandle } from '../types.js';

// 色のエスケープ (ESC [ ... m) を幅に数えないため、ESC を正規表現に書く
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
// eslint-disable-next-line no-control-regex
const ANSI_AT = /^\x1b\[[0-9;?]*[A-Za-z]/;
const WIDE = /[ᄀ-ᅟ⺀-〾぀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/u;
const width = (c: string) => (WIDE.test(c) ? 2 : 1);

interface Row {
  text: string;
  /** 元の行の番号 (0 から) */
  line: number;
}

/** 画面の行に分ける (折り返す。-S なら切る)。色のエスケープは幅に数えない */
function layout(lines: string[], cols: number, chop: boolean, numbers: boolean): Row[] {
  const rows: Row[] = [];
  lines.forEach((l, line) => {
    const head = numbers ? String(line + 1).padStart(7) + ' ' : '';
    const text = head + l;
    let cur = '';
    let w = 0;
    for (let i = 0; i < text.length; i++) {
      const m = text[i] === '\x1b' ? ANSI_AT.exec(text.slice(i)) : null;
      if (m) {
        cur += m[0];
        i += m[0].length - 1;
        continue;
      }
      const c = text[i] === '\t' ? ' '.repeat(8 - (w % 8)) : text[i];
      const cw = text[i] === '\t' ? c.length : width(c);
      if (w + cw > cols) {
        if (chop) break;
        rows.push({ text: cur, line });
        cur = '';
        w = 0;
      }
      cur += c;
      w += cw;
    }
    rows.push({ text: cur, line });
  });
  return rows;
}

async function page(term: TerminalHandle, out: (s: string) => void, content: string, name: string, o: { chop: boolean; numbers: boolean; noInit: boolean }): Promise<void> {
  const lines = content.replace(/\n$/, '').split('\n');
  let pattern: RegExp | null = null;
  let top = 0;
  let message = '';
  const rows = () => layout(lines, term.cols, o.chop, o.numbers);
  const height = () => Math.max(1, term.rows - 1);
  const maxTop = () => Math.max(0, rows().length - height());
  const mark = (s: string) => (pattern ? s.replace(new RegExp(pattern.source, 'g'), (m) => `\x1b[7m${m}\x1b[27m`) : s);

  const draw = (status?: string) => {
    const all = rows();
    const view = all.slice(top, top + height());
    let screen = '\x1b[H';
    for (let i = 0; i < height(); i++) screen += (view[i] ? mark(view[i].text) : '~') + '\x1b[K\r\n';
    const end = top >= maxTop();
    const st = status ?? (message || (end ? '(END)' : top === 0 && name ? name : ':'));
    screen += (st === ':' || st.startsWith('/') ? st : `\x1b[7m${st}\x1b[27m`) + '\x1b[K';
    out(screen);
  };

  /** / の後ろ: Enter まで読む (Backspace で消す、ESC でやめる) */
  const prompt = async (): Promise<string | null> => {
    let text = '';
    for (;;) {
      draw('/' + text);
      const k = await term.readKey();
      if (k === null || k === '\x1b' || k === '\x03') return null;
      if (k === '\n' || k === '\r') return text;
      if (k === '\x7f' || k === '\b') {
        if (!text) return null;
        text = text.slice(0, -1);
      } else if (k >= ' ' && !k.startsWith('\x1b')) text += k;
    }
  };

  const find = (from: number, dir: 1 | -1) => {
    if (!pattern) return;
    const all = rows();
    for (let i = from; i >= 0 && i < all.length; i += dir) {
      if (pattern.test(all[i].text.replace(ANSI, ''))) {
        top = Math.min(i, maxTop());
        if (i > maxTop()) top = maxTop();
        return;
      }
    }
    message = 'Pattern not found  (press RETURN)';
  };

  if (!o.noInit) out('\x1b[?1049h');
  out('\x1b[2J');
  for (;;) {
    draw();
    message = '';
    const k = await term.readKey();
    if (k === null || k === 'q' || k === 'Q') break;
    const h = height();
    switch (k) {
      case ' ':
      case 'f':
      case 'z':
      case '\x06':
      case '\x1b[6~':
        top = Math.min(maxTop(), top + h);
        break;
      case 'b':
      case '\x02':
      case '\x1b[5~':
        top = Math.max(0, top - h);
        break;
      case '\n':
      case '\r':
      case 'j':
      case 'e':
      case '\x0e':
      case '\x1b[B':
        top = Math.min(maxTop(), top + 1);
        break;
      case 'k':
      case 'y':
      case '\x10':
      case '\x1b[A':
        top = Math.max(0, top - 1);
        break;
      case 'd':
      case '\x04':
        top = Math.min(maxTop(), top + Math.floor(h / 2));
        break;
      case 'u':
      case '\x15':
        top = Math.max(0, top - Math.floor(h / 2));
        break;
      case 'g':
      case '<':
      case '\x1b[H':
      case '\x1b[1~':
        top = 0;
        break;
      case 'G':
      case '>':
      case '\x1b[F':
      case '\x1b[4~':
        top = maxTop();
        break;
      case '/': {
        const text = await prompt();
        if (text === null) break;
        if (text) {
          try {
            pattern = new RegExp(text);
          } catch {
            message = 'Invalid pattern  (press RETURN)';
            break;
          }
        }
        find(top + 1, 1);
        break;
      }
      case 'n':
        find(top + 1, 1);
        break;
      case 'N':
        find(top - 1, -1);
        break;
    }
  }
  if (!o.noInit) out('\x1b[?1049l');
  else out('\r\x1b[K');
}

const command: Command = async (ctx) => {
  const o = { chop: false, numbers: false, noInit: false, quitIfOne: false };
  const files: string[] = [];
  const flags = (s: string) => {
    for (const c of s) {
      if (c === 'S') o.chop = true;
      else if (c === 'N') o.numbers = true;
      else if (c === 'X') o.noInit = true;
      else if (c === 'F') o.quitIfOne = true;
    }
  };
  flags((ctx.env.LESS ?? '').replace(/^-/, ''));
  for (const a of ctx.args) {
    if (a === '--version' || a === '-V') {
      ctx.stdout.write('less 668 (PCRE2 regular expressions)\nCopyright (C) 1984-2024  Mark Nudelman\n');
      return 0;
    }
    if (/^-[A-Za-z]+$/.test(a)) flags(a.slice(1));
    else if (/^--(chop-long-lines|LINE-NUMBERS|no-init|quit-if-one-screen|RAW-CONTROL-CHARS)$/.test(a)) flags({ '--chop-long-lines': 'S', '--LINE-NUMBERS': 'N', '--no-init': 'X', '--quit-if-one-screen': 'F' }[a] ?? '');
    else if (!a.startsWith('-') || a === '-') files.push(a);
  }
  let content = '';
  let name = '';
  if (!files.length || files.includes('-')) {
    if (!ctx.stdin || (ctx.stdinTty && !files.length)) {
      ctx.stderr.write('Missing filename ("less --help" for help)\n');
      return 1;
    }
    content = await ctx.stdin.readAll();
  }
  let status = 0;
  for (const f of files.filter((x) => x !== '-')) {
    try {
      const path = resolve(ctx.cwd, f);
      if (ctx.vfs.stat(path).type === 'directory') {
        ctx.stderr.write(`${f} is a directory\n`);
        status = 1;
        continue;
      }
      content += ctx.vfs.readFileString(path);
      name ||= f;
    } catch (error) {
      if (!(error instanceof VFSError)) throw error;
      ctx.stderr.write(`${f}: ${error.message}\n`);
      status = 1;
    }
  }
  if (!content && status) return status;
  const term = ctx.terminal;
  const lines = content.replace(/\n$/, '').split('\n');
  // 端末でなければ cat と同じ。-F なら 1 画面に収まるときは出して終わる
  if (!term || (o.quitIfOne && layout(lines, term.cols, o.chop, o.numbers).length <= term.rows - 1)) {
    ctx.stdout.write(content);
    return status;
  }
  await page(term, (s) => ctx.stdout.write(s), content, name, o);
  // Ctrl+C: 画面は戻したうえで、止められたものとして終わる (行の残りも止まる)
  if (ctx.signal.aborted) throw Object.assign(new Error('interrupted'), { name: 'AbortError' });
  return status;
};

export default command;
