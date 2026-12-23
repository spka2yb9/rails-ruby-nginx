/* bash の組み込みコマンド。Lifo の Shell.ts にあった cd / echo / export / source / alias などを移し、
   set、shift、local、declare、read、mapfile、eval、unset、type、command、getopts、trap、let、wait、bash / sh などを足した */
import { formatPrintf } from '../commands/io/printf.js';
import { resolve } from '../utils/path.js';
import { BreakSignal, ContinueSignal, ExitSignal, ReturnSignal, quote, type Builtin, type Exec } from './interpreter.js';
import { OPTION_LETTERS, ShellError, type Options, type State } from './state.js';
import { evaluateTest } from './test-builtin.js';
import { help } from './help.js';

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SIGNALS: Record<string, string> = { '0': 'EXIT', EXIT: 'EXIT', ERR: 'ERR', DEBUG: 'DEBUG', RETURN: 'RETURN', '1': 'HUP', '2': 'INT', '3': 'QUIT', '9': 'KILL', '15': 'TERM', HUP: 'HUP', INT: 'INT', QUIT: 'QUIT', KILL: 'KILL', TERM: 'TERM', USR1: 'USR1', USR2: 'USR2' };

const out = (x: Exec, s: string) => x.io.stdout.write(s);

function numArg(who: string, s: string): number {
  if (!/^[+-]?\d+$/.test(s)) throw new ShellError(`${who}: ${s}: numeric argument required`, who === 'exit' ? 2 : 1);
  return Number(s);
}

/** declare -p の値の書き方 ("..." の中の " \ $ ` を逃がす) */
const dq = (s: string) => `"${s.replace(/["\\$`]/g, '\\$&')}"`;

function describe(st: State, name: string): string | null {
  const v = st.vars.get(name);
  if (!v) return null;
  let flags = '';
  if (Array.isArray(v.value)) flags += 'a';
  if (v.value instanceof Map) flags += 'A';
  if (v.integer) flags += 'i';
  if (v.readonly) flags += 'r';
  if (v.exported) flags += 'x';
  const head = `declare -${flags || '-'} ${name}`;
  if (v.value === undefined) return head;
  if (typeof v.value === 'string') return `${head}=${dq(v.value)}`;
  if (Array.isArray(v.value)) return `${head}=(${v.value.flatMap((x, i) => (x === undefined ? [] : [`[${i}]=${dq(x)}`])).join(' ')})`;
  return `${head}=(${[...v.value].map(([k, x]) => `[${/^[\w.-]+$/.test(k) ? k : dq(k)}]=${dq(x)} `).join('')})`;
}

/** declare / typeset / local / export / readonly の共通部分 */
async function declare(who: 'declare' | 'local' | 'export' | 'readonly', args: string[], x: Exec): Promise<number> {
  const { st } = x;
  if (who === 'local' && !st.funcNames.length) throw new ShellError('local: can only be used in a function');
  const set = new Set<string>();
  const unset = new Set<string>();
  if (who === 'export') set.add('x');
  if (who === 'readonly') set.add('r');
  let i = 0;
  for (; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { i++; break; }
    if (!/^[-+][a-zA-Z]+$/.test(a)) break;
    for (const c of a.slice(1)) (a[0] === '-' ? set : unset).add(c);
  }
  const names = args.slice(i);
  if (set.has('f') || set.has('F')) {
    const list = names.length ? names : [...st.functions.keys()].sort();
    let status = 0;
    for (const n of list) {
      if (st.functions.has(n)) out(x, set.has('F') ? `declare -f ${n}\n` : `${n} () \n{ \n    …\n}\n`);
      else status = 1;
    }
    return status;
  }
  if (set.has('p') || !names.length) {
    if (who === 'export' && unset.has('n')) return 0;
    const list = names.length ? names : [...st.vars.keys()].sort();
    let status = 0;
    for (const n of list) {
      const v = st.vars.get(n);
      if (!names.length && ((who === 'export' && !v?.exported) || (who === 'readonly' && !v?.readonly))) continue;
      const d = describe(st, n);
      if (d) out(x, d + '\n');
      else if (names.length) {
        x.sh.error(x, `${who}: ${n}: not found`);
        status = 1;
      }
    }
    return status;
  }
  const local = who === 'local' || (who === 'declare' && st.funcNames.length > 0 && !set.has('g'));
  let status = 0;
  for (const [k, arg] of names.entries()) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)(\[[^\]]*\])?(\+?=)?([\s\S]*)$/.exec(arg);
    if (!m || (!m[3] && m[4])) {
      x.sh.error(x, `${who}: \`${arg}': not a valid identifier`);
      status = 1;
      continue;
    }
    const name = m[1];
    if (local) st.makeLocal(name);
    let v = st.vars.get(name);
    if (!v) st.vars.set(name, (v = {}));
    if (unset.has('x') || (who === 'export' && unset.has('n'))) v.exported = false;
    if (set.has('a') && !Array.isArray(v.value)) v.value = v.value === undefined ? [] : typeof v.value === 'string' ? [v.value] : v.value;
    if (set.has('A') && !(v.value instanceof Map)) v.value = new Map();
    if (set.has('i')) v.integer = true;
    if (unset.has('i')) v.integer = false;
    const elems = x.arrays?.get(k + i + 1);
    if (elems) st.setArray(name, await x.sh.arrayValues(elems, x.exp, v.value instanceof Map), m[3] === '+=');
    else if (m[3]) {
      const value = v.integer ? String(await x.exp.arith(m[4])) : m[4];
      if (m[2]) st.setElement(name, m[2].slice(1, -1), value, m[3] === '+=');
      else st.set(name, value, { append: m[3] === '+=' });
    }
    if (set.has('x')) v.exported = true;
    if (set.has('r')) v.readonly = true;
  }
  return status;
}

/** read の IFS による分割 (\ で逃がした文字は区切りにしない) */
function splitRead(chars: Array<{ c: string; lit: boolean }>, ifs: string, n: number): string[] {
  const isWs = (x: { c: string; lit: boolean }) => !x.lit && ifs.includes(x.c) && ' \t\n'.includes(x.c);
  const isIfs = (x: { c: string; lit: boolean }) => !x.lit && ifs.includes(x.c);
  const text = (xs: typeof chars) => xs.map((x) => x.c).join('');
  const fields: string[] = [];
  let i = 0;
  const skipWs = () => {
    while (i < chars.length && isWs(chars[i])) i++;
  };
  skipWs();
  while (fields.length < n - 1 && i < chars.length) {
    const start = i;
    while (i < chars.length && !isIfs(chars[i])) i++;
    fields.push(text(chars.slice(start, i)));
    skipWs();
    if (i < chars.length && isIfs(chars[i]) && !isWs(chars[i])) {
      i++;
      skipWs();
    }
  }
  let rest = chars.slice(i);
  while (rest.length && isWs(rest[rest.length - 1])) rest = rest.slice(0, -1);
  if (n === Infinity && rest.length && isIfs(rest[rest.length - 1])) rest = rest.slice(0, -1);
  if (rest.length) fields.push(text(rest));
  return fields;
}

async function read(args: string[], x: Exec): Promise<number> {
  const { st, io } = x;
  let raw = false;
  let delim = '\n';
  let nchars = -1;
  let exact = false;
  let array: string | null = null;
  let prompt = '';
  let silent = false;
  let i = 0;
  for (; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { i++; break; }
    if (!a.startsWith('-') || a === '-') break;
    for (let k = 1; k < a.length; k++) {
      const c = a[k];
      const val = () => {
        const v = a.slice(k + 1) || args[++i];
        if (v === undefined) throw new ShellError(`read: -${c}: option requires an argument`, 2);
        k = a.length;
        return v;
      };
      if (c === 'r') raw = true;
      else if (c === 's') silent = true;
      else if (c === 'e') continue;
      else if (c === 'p') prompt = val();
      else if (c === 'a') array = val();
      else if (c === 'd') delim = val().slice(0, 1);
      else if (c === 'n' || c === 'N') {
        nchars = Number(val());
        exact = c === 'N';
      } else if (c === 't' || c === 'u' || c === 'i') val();
      else throw new ShellError(`read: -${c}: invalid option`, 2);
    }
  }
  const names = args.slice(i);
  for (const n of names) if (!NAME.test(n)) throw new ShellError(`read: \`${n}': not a valid identifier`);
  const input = io.stdin;
  let line = '';
  let found = false;
  // プロンプトは端末から読むときだけ (bash と同じ)。端末が無い (テストや模範解答) ときも、Ctrl+D と同じく出してから 1 で戻る
  if ((!input || input.tty) && prompt) io.stderr.write(prompt);
  // -s: 打った文字を出さない。-n / -N: Enter を待たずに 1 文字ずつ
  const tty = input?.tty;
  const saved = tty && { echo: tty.echo, mode: tty.mode };
  if (tty && silent) tty.echo = false;
  if (tty && nchars >= 0) tty.mode = 'raw';
  try {
    if (input) {
      if (nchars >= 0) {
        const t = await input.readChars(nchars, exact ? '' : delim);
        line = t ?? '';
        if (!exact && delim && line.includes(delim)) {
          line = line.slice(0, line.indexOf(delim));
          found = true;
        } else found = t !== null && [...line].length === nchars;
      } else {
        for (;;) {
          const r = await input.readUntil(delim);
          if (!r) break;
          found = r.found;
          if (!raw && r.found && /(^|[^\\])(\\\\)*\\$/.test(r.text) && delim === '\n') {
            line += r.text.slice(0, -1);
            continue;
          }
          line += r.text;
          break;
        }
      }
    }
  } finally {
    if (tty && saved) Object.assign(tty, saved);
  }
  const chars: Array<{ c: string; lit: boolean }> = [];
  for (let k = 0; k < line.length; k++) {
    if (!raw && line[k] === '\\' && k + 1 < line.length) chars.push({ c: line[++k], lit: true });
    else if (!raw && line[k] === '\\') continue;
    else chars.push({ c: line[k], lit: false });
  }
  const ifs = st.get('IFS') ?? ' \t\n';
  if (array) st.setArray(array, splitRead(chars, ifs, Infinity));
  else if (!names.length) st.set('REPLY', chars.map((c) => c.c).join(''));
  else {
    const fields = splitRead(chars, ifs, names.length);
    names.forEach((n, k) => st.set(n, fields[k] ?? ''));
  }
  return found ? 0 : 1;
}

async function mapfile(args: string[], x: Exec): Promise<number> {
  let strip = false;
  let delim = '\n';
  let count = 0;
  let skip = 0;
  let i = 0;
  for (; i < args.length && args[i].startsWith('-'); i++) {
    const a = args[i];
    if (a === '-t') strip = true;
    else if (a === '-d') delim = (args[++i] ?? '').slice(0, 1);
    else if (a === '-n') count = Number(args[++i]);
    else if (a === '-s') skip = Number(args[++i]);
    else if (a === '-u' || a === '-C' || a === '-c' || a === '-O') i++;
    else throw new ShellError(`mapfile: ${a}: invalid option`, 2);
  }
  const name = args[i] ?? 'MAPFILE';
  const lines: string[] = [];
  if (x.io.stdin) {
    for (;;) {
      if (count && lines.length >= count + skip) break;
      const r = await x.io.stdin.readUntil(delim);
      if (!r) break;
      lines.push(r.text + (r.found && !strip ? delim || '\0' : ''));
    }
  }
  x.st.setArray(name, lines.slice(skip));
  return 0;
}

function cd(args: string[], x: Exec): number {
  const { st, io, sh } = x;
  const list = args.filter((a) => a !== '-L' && a !== '-P' && a !== '--');
  if (list.length > 1) throw new ShellError('cd: too many arguments');
  let target = list[0];
  let print = false;
  if (target === undefined || target === '') {
    target = st.get('HOME') ?? '';
    if (!target) throw new ShellError('cd: HOME not set');
  } else if (target === '-') {
    target = st.get('OLDPWD') ?? '';
    if (!target) throw new ShellError('cd: OLDPWD not set');
    print = true;
  }
  const path = resolve(st.cwd, target);
  let s;
  try {
    s = sh.vfs.stat(path);
  } catch {
    throw st.dash ? new ShellError(`cd: can't cd to ${target}`, 2) : new ShellError(`cd: ${target}: No such file or directory`);
  }
  if (s.type !== 'directory') throw st.dash ? new ShellError(`cd: can't cd to ${target}`, 2) : new ShellError(`cd: ${target}: Not a directory`);
  st.set('OLDPWD', st.cwd);
  st.cwd = path;
  st.set('PWD', path);
  if (print) io.stdout.write(path + '\n');
  return 0;
}

function echo(args: string[], x: Exec): number {
  let nl = true;
  let esc = false;
  let i = 0;
  while (i < args.length && /^-[neE]+$/.test(args[i])) {
    for (const c of args[i].slice(1)) {
      if (c === 'n') nl = false;
      else esc = c === 'e';
    }
    i++;
  }
  let text = args.slice(i).join(' ');
  if (esc) {
    let r = '';
    for (let k = 0; k < text.length; k++) {
      if (text[k] !== '\\' || k + 1 >= text.length) { r += text[k]; continue; }
      const n = text[k + 1];
      const map: Record<string, string> = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\' };
      let m: RegExpExecArray | null;
      if (n === 'c') { x.io.stdout.write(r); return 0; }
      if (n in map) { r += map[n]; k++; }
      else if ((m = /^0[0-7]{0,3}/.exec(text.slice(k + 1)))) { r += String.fromCharCode(parseInt(m[0], 8)); k += m[0].length; }
      else if (n === 'x' && (m = /^[0-9a-fA-F]{1,2}/.exec(text.slice(k + 2)))) { r += String.fromCharCode(parseInt(m[0], 16)); k += 1 + m[0].length; }
      else r += '\\';
    }
    text = r;
  }
  x.io.stdout.write(text + (nl ? '\n' : ''));
  return 0;
}

function set(args: string[], x: Exec): number {
  const { st } = x;
  if (!args.length) {
    for (const k of [...st.vars.keys()].sort()) {
      const v = st.vars.get(k)!;
      if (typeof v.value === 'string') out(x, `${k}=${quote(v.value)}\n`);
      else if (v.value !== undefined) out(x, describe(st, k)!.replace(/^declare -\S+ /, '') + '\n');
    }
    return 0;
  }
  const names: Record<string, keyof Options> = { allexport: 'allexport', errexit: 'errexit', nounset: 'nounset', xtrace: 'xtrace', pipefail: 'pipefail', noglob: 'noglob', noclobber: 'noclobber' };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--' || a === '-') {
      st.positional = args.slice(i + 1);
      return 0;
    }
    if (a === '-o' || a === '+o') {
      const name = args[i + 1];
      if (name === undefined) {
        const all = ['allexport', 'braceexpand', 'emacs', 'errexit', 'errtrace', 'functrace', 'hashall', 'histexpand', 'history', 'ignoreeof', 'interactive-comments', 'keyword', 'monitor', 'noclobber', 'noexec', 'noglob', 'nolog', 'notify', 'nounset', 'onecmd', 'physical', 'pipefail', 'posix', 'privileged', 'verbose', 'vi', 'xtrace'];
        const on = (n: string) => (n in names ? st.opts[names[n]] : ['braceexpand', 'emacs', 'hashall', 'interactive-comments'].includes(n) || (st.interactive && ['histexpand', 'history', 'monitor'].includes(n)));
        for (const n of all) out(x, a === '-o' ? `${n.padEnd(15)}\t${on(n) ? 'on' : 'off'}\n` : `set ${on(n) ? '-' : '+'}o ${n}\n`);
        return 0;
      }
      i++;
      if (name in names) st.opts[names[name]] = a === '-o';
      else if (!['braceexpand', 'emacs', 'vi', 'history', 'histexpand', 'monitor', 'hashall', 'interactive-comments', 'posix', 'verbose', 'errtrace', 'functrace'].includes(name)) throw new ShellError(`set: ${name}: invalid option name`);
      continue;
    }
    if (/^[-+][a-zA-Z]+$/.test(a)) {
      for (const c of a.slice(1)) {
        if (c === 'o') {
          const name = args[++i];
          if (name === undefined) throw new ShellError('set: -o: option requires an argument', 2);
          if (name in names) st.opts[names[name]] = a[0] === '-';
          else throw new ShellError(`set: ${name}: invalid option name`);
        } else if (c in OPTION_LETTERS) st.opts[OPTION_LETTERS[c]] = a[0] === '-';
        else if (!'vhBHmETbknpt'.includes(c)) throw new ShellError(`set: ${a[0]}${c}: invalid option\nset: usage: set [-abefhkmnptuvxBCEHPT] [-o option-name] [--] [-] [arg ...]`, 2);
      }
      continue;
    }
    st.positional = args.slice(i);
    return 0;
  }
  return 0;
}

function unset(args: string[], x: Exec): number {
  const { st } = x;
  let mode: 'v' | 'f' | '' = '';
  let status = 0;
  for (const a of args) {
    if (a === '-v' || a === '-f') { mode = a[1] as 'v' | 'f'; continue; }
    if (a === '-n') continue;
    const m = /^([A-Za-z_]\w*)(?:\[(.*)\])?$/.exec(a);
    if (!m) {
      x.sh.error(x, `unset: \`${a}': not a valid identifier`);
      status = 1;
      continue;
    }
    if (mode === 'f') { st.functions.delete(a); continue; }
    if (m[2] !== undefined) st.unsetElement(m[1], st.isAssoc(m[1]) ? m[2] : String(Number(m[2]) || 0));
    else if (!st.vars.has(m[1]) && mode === '' && st.functions.has(m[1])) st.functions.delete(m[1]);
    else st.unset(m[1]);
  }
  return status;
}

/** type / command -v / which が使う、コマンドの正体 */
function kind(name: string, x: Exec): { type: 'alias' | 'keyword' | 'function' | 'builtin' | 'file'; text: string; path?: string } | null {
  const { st, sh } = x;
  if (st.aliases.has(name)) return { type: 'alias', text: `${name} is aliased to \`${st.aliases.get(name)}'` };
  if (sh.isKeyword(name)) return { type: 'keyword', text: `${name} is a shell keyword` };
  if (st.functions.has(name)) return { type: 'function', text: `${name} is a function` };
  if (sh.builtins.has(name) && !EXTERNAL.has(name)) return { type: 'builtin', text: `${name} is a shell builtin` };
  const path = filePath(name, x);
  return path ? { type: 'file', text: `${name} is ${path}`, path } : null;
}

function filePath(name: string, x: Exec): string | null {
  if (name.includes('/')) {
    const p = resolve(x.st.cwd, name);
    return x.sh.vfs.exists(p) ? name : null;
  }
  if ((x.sh.registry.has(name) && x.sh.registry.available(name)) || EXTERNAL.has(name)) return x.sh.registry.pathOf(name);
  return x.sh.lookPath(name, x.st);
}

/** 組み込みとして動かすが、本物ではファイルのもの (which、bash、sh) */
const EXTERNAL = new Set(['which', 'bash', 'sh']);

async function bash(name: string, args: string[], x: Exec): Promise<number> {
  const { st, io, sh } = x;
  const opts: Partial<Options> = {};
  let i = 0;
  let cmd: string | null = null;
  for (; i < args.length; i++) {
    const a = args[i];
    if (a === '--version') {
      out(x, `GNU bash, version 5.2.21(1)-release (x86_64-pc-linux-gnu)\nCopyright (C) 2022 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <http://gnu.org/licenses/gpl.html>\n\nThis is free software; you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n`);
      return 0;
    }
    if (a === '--') { i++; break; }
    if (a === '-o' || a === '+o') {
      const n = args[++i];
      if (n === 'pipefail' || n === 'errexit' || n === 'nounset' || n === 'xtrace' || n === 'noglob') opts[n] = a === '-o';
      continue;
    }
    if (!/^[-+][a-zA-Z]+$/.test(a)) break;
    for (const c of a.slice(1)) {
      if (c === 'c') cmd = '';
      else if (c in OPTION_LETTERS) opts[OPTION_LETTERS[c]] = a[0] === '-';
      else if (!'ilsvnrB'.includes(c)) throw new ShellError(`${a}: invalid option`, 2);
    }
  }
  const rest = args.slice(i);
  if (cmd !== null) {
    if (!rest.length) throw new ShellError('-c: option requires an argument', 2);
    const child = st.child();
    child.arg0 = rest[1] ?? name;
    child.scriptName = name;
    child.dashC = true;
    child.dash = name === 'sh';
    child.positional = rest.slice(2);
    Object.assign(child.opts, opts);
    return sh.runTop(rest[0], child, io);
  }
  if (!rest.length) {
    if (!io.stdin) return 0;
    return sh.runScript(await io.stdin.readAll(), name, [], st, io, opts, name === 'sh');
  }
  const file = rest[0];
  let path = resolve(st.cwd, file);
  if (!sh.vfs.exists(path) && !file.includes('/')) path = sh.lookPath(file, st) ?? path;
  let src: string;
  try {
    src = sh.vfs.readFileString(path);
  } catch {
    io.stderr.write(`${name}: ${file}: ${sh.vfs.exists(path) ? 'Is a directory' : 'No such file or directory'}\n`);
    return sh.vfs.exists(path) ? 126 : 127;
  }
  return sh.runScript(src, file, rest.slice(1), st, io, opts, name === 'sh');
}

async function source(args: string[], x: Exec): Promise<number> {
  const { st, io, sh } = x;
  const file = args[0];
  if (file === undefined) throw new ShellError('source: filename argument required\nsource: usage: source filename [arguments]', 2);
  let path = file.includes('/') ? resolve(st.cwd, file) : null;
  if (!path) {
    for (const dir of [...(st.get('PATH') ?? '').split(':').filter(Boolean), st.cwd]) {
      const p = resolve(st.cwd, `${dir}/${file}`);
      if (sh.vfs.exists(p) && sh.vfs.stat(p).type === 'file') { path = p; break; }
    }
  }
  let src: string;
  try {
    src = sh.vfs.readFileString(path ?? resolve(st.cwd, file));
  } catch {
    throw new ShellError(`${file}: No such file or directory`);
  }
  const saved = { positional: st.positional, scriptName: st.scriptName, lineno: st.lineno };
  const from = { source: st.interactive && !st.sourceDepth ? '' : st.dashC ? 'bash -c' : st.scriptName, line: st.lineno };
  if (args.length > 1) st.positional = args.slice(1);
  io.trace?.source(file, src);
  io.trace?.step({ ...from, type: 'script', name: file, args: args.slice(1) });
  st.scriptName = file;
  st.sourceDepth++;
  let status = 1;
  try {
    return (status = await sh.runString(src, st, io));
  } catch (e) {
    if (e instanceof ReturnSignal) return (status = e.status);
    throw e;
  } finally {
    io.trace?.step({ ...from, type: 'script-end', name: file, exitCode: status });
    st.sourceDepth--;
    st.scriptName = saved.scriptName;
    st.lineno = saved.lineno;
    if (args.length > 1) st.positional = saved.positional;
  }
}

function getopts(args: string[], x: Exec): number {
  const { st } = x;
  const [spec, name, ...given] = args;
  if (!spec || !name) throw new ShellError('getopts: usage: getopts optstring name [arg ...]', 2);
  const list = given.length ? given : st.positional;
  let optind = Number(st.get('OPTIND') ?? 1) || 1;
  if (optind !== st.getoptsInd) st.getoptsPos = 0;
  const finish = (c: string, status: number) => {
    st.set('OPTIND', String(optind));
    st.getoptsInd = optind;
    st.set(name, c);
    return status;
  };
  const silent = spec.startsWith(':');
  if (st.getoptsPos === 0) {
    const a = list[optind - 1];
    if (a === undefined || !a.startsWith('-') || a === '-') return finish('?', 1);
    if (a === '--') {
      optind++;
      return finish('?', 1);
    }
    st.getoptsPos = 1;
  }
  const arg = list[optind - 1];
  const c = arg[st.getoptsPos++];
  const at = c === ':' ? -1 : spec.indexOf(c);
  const advance = () => {
    if (st.getoptsPos >= arg.length) {
      optind++;
      st.getoptsPos = 0;
    }
  };
  if (at < 0) {
    if (silent) st.set('OPTARG', c);
    else {
      st.unset('OPTARG');
      x.io.stderr.write(`${st.arg0}: illegal option -- ${c}\n`);
    }
    advance();
    return finish('?', 0);
  }
  if (spec[at + 1] === ':') {
    if (st.getoptsPos < arg.length) st.set('OPTARG', arg.slice(st.getoptsPos));
    else if (optind < list.length) st.set('OPTARG', list[optind++]);
    else {
      optind++;
      st.getoptsPos = 0;
      if (silent) {
        st.set('OPTARG', c);
        return finish(':', 0);
      }
      st.unset('OPTARG');
      x.io.stderr.write(`${st.arg0}: option requires an argument -- ${c}\n`);
      return finish('?', 0);
    }
    optind++;
    st.getoptsPos = 0;
    return finish(c, 0);
  }
  st.unset('OPTARG');
  advance();
  return finish(c, 0);
}

function trap(args: string[], x: Exec): number {
  const { st } = x;
  if (!args.length || args[0] === '-p') {
    for (const [sig, cmd] of st.traps) out(x, `trap -- ${quote(cmd)} ${sig}\n`);
    return 0;
  }
  if (args[0] === '-l') {
    out(x, ' 1) SIGHUP\t 2) SIGINT\t 3) SIGQUIT\t 9) SIGKILL\t15) SIGTERM\n');
    return 0;
  }
  const list = args[0] === '--' ? args.slice(1) : args;
  const [action, ...sigs] = list.length === 1 ? ['-', ...list] : list;
  let status = 0;
  for (const s of sigs) {
    const sig = SIGNALS[s.toUpperCase().replace(/^SIG/, '')];
    if (!sig) {
      x.sh.error(x, `trap: ${s}: invalid signal specification`);
      status = 1;
      continue;
    }
    if (action === '-') st.traps.delete(sig);
    else st.traps.set(sig, action);
  }
  return status;
}

/** history (端末の行の履歴。スクリプトの中では何も無い) */
function history(args: string[], x: Exec): number {
  const { st, sh } = x;
  const h = sh.history;
  if (!st.interactive) return 0;
  const usage = 'history: usage: history [-c] [-d offset] [n] or history -anrw [filename] or history -ps arg [arg...]';
  const a = args[0];
  if (a === '-c') {
    h.clear();
    return 0;
  }
  if (a === '-d') {
    const spec = args[1];
    if (spec === undefined) throw new ShellError('history: -d: option requires an argument', 2);
    const pos = (v: string) => {
      const n = Number(v);
      if (!/^-?\d+$/.test(v)) throw new ShellError(`history: ${v}: numeric argument required`);
      const i = n < 0 ? h.lines.length + n : n - h.base;
      if (i < 0 || i >= h.lines.length) throw new ShellError(`history: ${v}: history position out of range`);
      return i;
    };
    const m = /^(-?\d+)-(-?\d+)$/.exec(spec);
    const [from, to] = m ? [pos(m[1]), pos(m[2])] : [pos(spec), pos(spec)];
    h.lines.splice(from, to - from + 1);
    h.written = Math.min(h.written, h.lines.length);
    return 0;
  }
  if (a === '-a' || a === '-w' || a === '-r' || a === '-n') {
    if (a === '-r' || a === '-n') h.read(sh.vfs, st, args[1]);
    else h.write(sh.vfs, st, a === '-a', args[1]);
    return 0;
  }
  if (a === '-s') {
    h.lines.pop();
    h.add(args.slice(1).join(' '), st);
    return 0;
  }
  if (a === '-p') {
    for (const w of args.slice(1)) {
      const r = h.expand(w);
      if ('error' in r) throw new ShellError(`history: ${r.error}`);
      out(x, r.line + '\n');
    }
    return 0;
  }
  if (a !== undefined && a.startsWith('-') && a !== '--') throw new ShellError(`history: ${a}: invalid option\n${usage}`, 2);
  const n = a === undefined || a === '--' ? h.lines.length : Number(a);
  if (!Number.isInteger(n) || n < 0) throw new ShellError(`history: ${a}: numeric argument required`);
  const from = Math.max(0, h.lines.length - n);
  for (let i = from; i < h.lines.length; i++) out(x, `${String(h.base + i).padStart(5)}  ${h.lines[i]}\n`);
  return 0;
}

/** shopt (histappend などを覚えるだけ。nullglob はワイルドカードに効く) */
const SHOPTS = ['autocd', 'cdspell', 'checkwinsize', 'cmdhist', 'dotglob', 'expand_aliases', 'extglob', 'globstar', 'histappend', 'lithist', 'nocaseglob', 'nullglob', 'progcomp', 'promptvars'];
function shopt(args: string[], x: Exec): number {
  const { st } = x;
  const flag = args.find((a) => /^-[supqo]+$/.test(a)) ?? '';
  const names = args.filter((a) => !/^-[supqo]+$/.test(a));
  const on = (n: string) => st.shopts.has(n) || (['checkwinsize', 'cmdhist', 'expand_aliases', 'progcomp', 'promptvars'].includes(n) && !st.shopts.has('-' + n));
  let status = 0;
  for (const n of names) {
    if (!SHOPTS.includes(n)) {
      x.sh.error(x, `shopt: ${n}: invalid shell option name`);
      status = 1;
    }
  }
  if (status) return status;
  if (flag.includes('s') || flag.includes('u')) {
    for (const n of names) {
      st.shopts.delete(n);
      st.shopts.delete('-' + n);
      if (flag.includes('s')) st.shopts.add(n);
      else st.shopts.add('-' + n);
    }
    return 0;
  }
  const list = names.length ? names : SHOPTS;
  if (flag.includes('q')) return list.every(on) ? 0 : 1;
  for (const n of list) out(x, flag.includes('p') ? `shopt ${on(n) ? '-s' : '-u'} ${n}\n` : `${n.padEnd(15)}\t${on(n) ? 'on' : 'off'}\n`);
  return names.length && !names.every(on) ? 1 : 0;
}

/** complete (登録するだけ。どの補完が効くかは端末の補完 (CliShell.complete) が見る。aws_completer の -C が使われる) */
function complete(args: string[], x: Exec): number {
  const { st } = x;
  // bash と同じく、-C / -W などの値は ' で囲む
  const print = (name: string) => out(x, `complete ${st.completions.get(name)!.map((v, k, all) => (/^-[CWGXPS]$/.test(all[k - 1] ?? '') ? `'${v.replace(/'/g, `'\\''`)}'` : v)).join(' ')} ${name}\n`);
  if (!args.length || (args.length === 1 && args[0] === '-p')) {
    for (const name of [...st.completions.keys()].sort()) print(name);
    return 0;
  }
  const opts: string[] = [];
  let i = 0;
  let mode = '';
  for (; i < args.length && args[i].startsWith('-'); i++) {
    const a = args[i];
    if (a === '--') { i++; break; }
    if (a === '-p' || a === '-r') { mode = a; continue; }
    opts.push(a);
    if (/^-[CFWAGXPSo]$/.test(a)) opts.push(args[++i] ?? '');
  }
  const names = args.slice(i);
  let status = 0;
  for (const name of names) {
    if (mode === '-p' || mode === '-r') {
      if (!st.completions.has(name)) {
        x.sh.error(x, `complete: ${name}: no completion specification`);
        status = 1;
      } else if (mode === '-p') print(name);
      else st.completions.delete(name);
    } else st.completions.set(name, opts);
  }
  if (mode === '-r' && !names.length) st.completions.clear();
  return status;
}

async function wait(args: string[], x: Exec): Promise<number> {
  const ids = args.filter((a) => a !== '-n').map((a) => (a.startsWith('%') ? -Number(a.slice(1)) : Number(a)));
  return x.sh.wait(ids.length ? ids : null, args.includes('-n'));
}

export function createBuiltins(): Map<string, Builtin> {
  const b = new Map<string, Builtin>();
  b.set(':', () => 0);
  b.set('true', () => 0);
  b.set('false', () => 1);
  b.set('echo', echo);
  b.set('printf', (args, x) => {
    let v: string | null = null;
    if (args[0] === '-v') {
      v = args[1];
      args = args.slice(2);
    }
    if (args[0] === '--') args = args.slice(1);
    if (!args.length) throw new ShellError('printf: usage: printf [-v var] format [arguments]', 2);
    const r = formatPrintf(args[0], args.slice(1));
    if (v) {
      const m = /^([A-Za-z_]\w*)(?:\[(.*)\])?$/.exec(v);
      if (!m) throw new ShellError(`printf: \`${v}': not a valid identifier`, 2);
      if (m[2] !== undefined) x.st.setElement(m[1], m[2], r.out);
      else x.st.set(m[1], r.out);
    } else out(x, r.out);
    for (const e of r.errors) x.sh.error(x, e);
    return r.errors.length ? 1 : 0;
  });
  b.set('cd', cd);
  b.set('pwd', (_a, x) => (out(x, x.st.cwd + '\n'), 0));
  b.set('export', (args, x) => declare('export', args, x));
  b.set('readonly', (args, x) => declare('readonly', args, x));
  b.set('declare', (args, x) => declare('declare', args, x));
  b.set('typeset', (args, x) => declare('declare', args, x));
  b.set('local', (args, x) => declare('local', args, x));
  b.set('unset', unset);
  b.set('set', set);
  b.set('shift', (args, x) => {
    const n = args[0] === undefined ? 1 : numArg('shift', args[0]);
    if (n < 0 || n > x.st.positional.length) return 1;
    x.st.positional = x.st.positional.slice(n);
    return 0;
  });
  b.set('exit', (args, x) => {
    const code = (args[0] === undefined ? x.st.status : numArg('exit', args[0])) & 255;
    x.io.trace?.step({ source: x.st.interactive && !x.st.sourceDepth ? '' : x.st.dashC ? 'bash -c' : x.st.scriptName, line: x.st.lineno, type: 'exit', exitCode: code });
    throw new ExitSignal(code);
  });
  b.set('return', (args, x) => {
    if (!x.st.funcNames.length && !x.st.sourceDepth) throw new ShellError("return: can only `return' from a function or sourced script");
    throw new ReturnSignal((args[0] === undefined ? x.st.status : numArg('return', args[0])) & 255);
  });
  for (const name of ['break', 'continue'] as const) {
    b.set(name, (args, x) => {
      const n = args[0] === undefined ? 1 : numArg(name, args[0]);
      if (n < 1) throw new ShellError(`${name}: ${args[0]}: loop count out of range`);
      if (!x.st.loopDepth) {
        x.sh.error(x, `${name}: only meaningful in a \`for', \`while', or \`until' loop`);
        return 0;
      }
      throw name === 'break' ? new BreakSignal(n) : new ContinueSignal(n);
    });
  }
  b.set('help', help);
  b.set('read', read);
  b.set('mapfile', mapfile);
  b.set('readarray', mapfile);
  b.set('source', source);
  b.set('.', source);
  b.set('eval', (args, x) => x.sh.runString(args.join(' '), x.st, x.io, x.st.lineno));
  b.set('test', (args, x) => evaluateTest(args, { vfs: x.sh.vfs, st: x.st }, false));
  b.set('[', (args, x) => evaluateTest(args, { vfs: x.sh.vfs, st: x.st }, true));
  b.set('let', async (args, x) => {
    if (!args.length) throw new ShellError('let: expression expected');
    let v = 0;
    try {
      for (const a of args) v = await x.exp.arith(a);
    } catch (e) {
      if (e instanceof ShellError) throw new ShellError(`let: ${e.message}`);
      throw e;
    }
    return v ? 0 : 1;
  });
  b.set('alias', (args, x) => {
    const { st } = x;
    let status = 0;
    if (!args.length || args[0] === '-p') for (const [k, v] of [...st.aliases].sort()) out(x, `alias ${k}=${quote(v).startsWith("'") ? quote(v) : `'${v}'`}\n`);
    for (const a of args.filter((a) => a !== '-p')) {
      const eq = a.indexOf('=');
      if (eq > 0) st.aliases.set(a.slice(0, eq), a.slice(eq + 1));
      else if (st.aliases.has(a)) out(x, `alias ${a}='${st.aliases.get(a)}'\n`);
      else {
        x.sh.error(x, `alias: ${a}: not found`);
        status = 1;
      }
    }
    return status;
  });
  b.set('unalias', (args, x) => {
    if (!args.length) throw new ShellError('unalias: usage: unalias [-a] name [name ...]', 2);
    if (args[0] === '-a') {
      x.st.aliases.clear();
      return 0;
    }
    let status = 0;
    for (const a of args) {
      if (!x.st.aliases.delete(a)) {
        x.sh.error(x, `unalias: ${a}: not found`);
        status = 1;
      }
    }
    return status;
  });
  b.set('type', (args, x) => {
    const flag = args.find((a) => /^-[atpP]+$/.test(a)) ?? '';
    const names = args.filter((a) => !/^-[atpP]+$/.test(a));
    let status = 0;
    for (const n of names) {
      const k = kind(n, x);
      if (!k || ((flag === '-p' || flag === '-P') && k.type !== 'file')) {
        if (!flag.includes('t') && !flag.includes('p') && !flag.includes('P')) x.sh.error(x, `type: ${n}: not found`);
        status = 1;
        continue;
      }
      out(x, (flag === '-t' ? k.type : flag === '-p' || flag === '-P' ? k.path! : k.text) + '\n');
    }
    return status;
  });
  b.set('command', async (args, x) => {
    if (args[0] === '-v' || args[0] === '-V') {
      // 1 つでも見つかれば 0 (bash と同じ)
      let found = false;
      for (const n of args.slice(1)) {
        const k = kind(n, x);
        if (!k) {
          if (args[0] === '-V') x.sh.error(x, `command: ${n}: not found`);
        } else {
          found = true;
          out(x, (args[0] === '-V' ? k.text : k.type === 'alias' ? `alias ${n}='${x.st.aliases.get(n)}'` : k.type === 'file' ? k.path : n) + '\n');
        }
      }
      return found ? 0 : 1;
    }
    const argv = args[0] === '-p' || args[0] === '--' ? args.slice(1) : args;
    if (!argv.length) return 0;
    return x.sh.execute(argv, x, true, { functions: false });
  });
  b.set('which', (args, x) => {
    let status = 0;
    for (const n of args.filter((a) => !a.startsWith('-'))) {
      const p = filePath(n, x);
      if (p) out(x, (p.startsWith('/') ? p : resolve(x.st.cwd, p)) + '\n');
      else status = 1;
    }
    return status;
  });
  b.set('hash', () => 0);
  b.set('getopts', getopts);
  b.set('trap', trap);
  b.set('wait', wait);
  b.set('history', history);
  b.set('shopt', shopt);
  b.set('complete', complete);
  b.set('jobs', (_a, x) => {
    for (const j of x.sh.jobs.values()) out(x, `[${j.id}]${j.id === x.sh.jobs.size ? '+' : '-'}  ${j.status === 'running' ? 'Running' : 'Done'}                 ${j.command} &\n`);
    return 0;
  });
  b.set('exec', async (args, x) => {
    if (!args.length) return 0;
    throw new ExitSignal(await x.sh.execute(args, x, true, { functions: false }));
  });
  b.set('bash', (args, x) => bash('bash', args, x));
  b.set('sh', (args, x) => bash('sh', args, x));
  b.set('clear', (_a, x) => (out(x, '\x1b[H\x1b[2J\x1b[3J'), 0));
  b.set('umask', (args, x) => (args.length ? 0 : (out(x, '0002\n'), 0)));
  return b;
}
