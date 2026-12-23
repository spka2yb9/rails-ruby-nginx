/* 共有ライブラリ（第68回）: ldd・ldconfig・LD_LIBRARY_PATH・/etc/ld.so.conf
   ------------------------------------------------------------------
   この仮想Linuxの「実行ファイル」は、先頭が \x7fELF のテキスト。NEEDED の行が要るライブラリ、SAY の行が動かしたときに出す文字。
   動かすときに、ダイナミックリンカと同じ順（LD_LIBRARY_PATH → ld.so.cache）でライブラリを探し、1つでも無ければ動かない。
   ponytail: 標準のコマンド（ls など）は Lifo の中で動いているので、ldd には決まった一覧を見せるだけ */
import type { LinuxRuntime } from '../runtime';
import { fail, out, type Ctx } from './util';

const ARCH = '/usr/lib/x86_64-linux-gnu';
const LD = '/lib64/ld-linux-x86-64.so.2';
const SYSTEM_LIBS = ['libc.so.6', 'libm.so.6', 'libselinux.so.1', 'libpcre2-8.so.0', 'libtinfo.so.6', 'libcrypto.so.3', 'libssl.so.3', 'libz.so.1', 'libsystemd.so.0', 'libacl.so.1', 'libcap.so.2'];
/* 標準のコマンドが使うライブラリ（本物の Ubuntu 24.04 の ldd と同じ並び） */
const KNOWN: Record<string, string[]> = {
  ls: ['libselinux.so.1', 'libc.so.6', 'libpcre2-8.so.0'],
  bash: ['libtinfo.so.6', 'libc.so.6'],
  cp: ['libselinux.so.1', 'libacl.so.1', 'libc.so.6', 'libpcre2-8.so.0'],
  ssh: ['libcrypto.so.3', 'libz.so.1', 'libc.so.6'],
  sshd: ['libcrypto.so.3', 'libz.so.1', 'libsystemd.so.0', 'libc.so.6'],
  systemctl: ['libsystemd.so.0', 'libc.so.6'],
  curl: ['libssl.so.3', 'libcrypto.so.3', 'libz.so.1', 'libc.so.6'],
};
/* 読み込む場所（仮想のアドレス）。本物は起動のたびに変わる */
const addr = (name: string) => `0x00007f${[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16).padStart(8, '0').slice(0, 7)}000`;

export function bootLibs(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.mkdirp(ARCH);
  for (const lib of SYSTEM_LIBS) a.put(`${ARCH}/${lib}`, `\x7fELF (共有ライブラリ ${lib})\n`);
  a.mkdirp('/usr/lib64');
  a.put('/usr/lib64/ld-linux-x86-64.so.2', '\x7fELF (ダイナミックリンカ)\n');
  if (!a.meta('/lib64', false)) a.symlink('usr/lib64', '/lib64');
  a.put('/etc/ld.so.conf', 'include /etc/ld.so.conf.d/*.conf\n\n');
  a.mkdirp('/etc/ld.so.conf.d');
  a.put('/etc/ld.so.conf.d/libc.conf', '# libc default configuration\n/usr/local/lib\n');
  a.put('/etc/ld.so.conf.d/x86_64-linux-gnu.conf', '# Multiarch support\n/usr/local/lib/x86_64-linux-gnu\n/lib/x86_64-linux-gnu\n/usr/lib/x86_64-linux-gnu\n');
  rt.sys.ldCache = scan(rt);
  a.put('/etc/ld.so.cache', `glibc-ld.so.cache1.1 (${rt.sys.ldCache.length} libs)\n`);
}

/* ldconfig が見る場所: /etc/ld.so.conf（と include したもの）に書いた場所と、決まりの /lib・/usr/lib */
function dirs(rt: LinuxRuntime): string[] {
  const list: string[] = [];
  const read = (file: string) => {
    for (const raw of (rt.adapter.peek(file) ?? '').split('\n')) {
      const line = raw.replace(/#.*/, '').trim();
      if (!line) continue;
      const inc = /^include\s+(.+)$/.exec(line);
      if (inc) {
        const dir = inc[1].replace(/\/\*\.conf$/, '');
        for (const e of rt.adapter.entries(dir).filter((x) => x.name.endsWith('.conf')).sort((x, y) => x.name.localeCompare(y.name))) read(`${dir}/${e.name}`);
      } else list.push(line);
    }
  };
  read('/etc/ld.so.conf');
  return [...new Set([...list, '/lib', '/usr/lib'])];
}
function scan(rt: LinuxRuntime): Array<{ name: string; path: string }> {
  const found: Array<{ name: string; path: string }> = [];
  for (const d of dirs(rt)) {
    for (const e of rt.adapter.entries(d)) if (/\.so(\.\d+)*$/.test(e.name) && e.meta.type !== 'directory' && !found.some((f) => f.name === e.name)) found.push({ name: e.name, path: `${d}/${e.name}` });
  }
  return found;
}

/* ライブラリを探す（LD_LIBRARY_PATH の場所が先、次に ld.so.cache）。見つからなければ null */
function find(rt: LinuxRuntime, ctx: Ctx, lib: string): string | null {
  for (const d of (ctx.env.LD_LIBRARY_PATH ?? '').split(':').filter(Boolean)) {
    if (rt.adapter.meta(`${d.replace(/\/$/, '')}/${lib}`)) return `${d.replace(/\/$/, '')}/${lib}`;
  }
  const hit = (rt.sys.ldCache ?? []).find((c) => c.name === lib);
  return hit && rt.adapter.meta(hit.path) ? hit.path : null;
}
const needed = (text: string) => [...text.matchAll(/^NEEDED (\S+)$/gm)].map((m) => m[1]);

/* 実行ファイルを動かす */
export function runElf(rt: LinuxRuntime, ctx: Ctx, text: string, shown: string): number {
  for (const lib of needed(text)) {
    if (!find(rt, ctx, lib)) return fail(ctx, `${shown}: error while loading shared libraries: ${lib}: cannot open shared object file: No such file or directory`, 127);
  }
  return out(ctx, [...text.matchAll(/^SAY (.*)$/gm)].map((m) => m[1] + '\n').join('')), 0;
}

function ldd(rt: LinuxRuntime, ctx: Ctx): number {
  const files = ctx.args.filter((x) => !x.startsWith('-'));
  if (!files.length) return fail(ctx, 'ldd: missing file arguments\nTry `ldd --help\' for more information.', 1);
  let code = 0;
  for (const f of files) {
    const abs = rt.resolvePath(f, ctx.cwd);
    const text = rt.adapter.peek(abs);
    if (text === null) { code = fail(ctx, `ldd: ${f}: No such file or directory`, 1); continue; }
    const name = abs.split('/').pop()!;
    const own = text.startsWith('\x7fELF');
    const builtin = /仮想Linuxに組み込まれたコマンド|パッケージのコマンド/.test(text);
    if (!own && !builtin) { code = fail(ctx, '\tnot a dynamic executable', 1); continue; }
    if (own && text.includes('(共有ライブラリ') || own && text.includes('(ダイナミックリンカ')) { out(ctx, '\tstatically linked\n'); continue; }
    const libs = builtin ? KNOWN[name] ?? ['libc.so.6'] : needed(text);
    if (files.length > 1) out(ctx, `${f}:\n`);
    out(ctx, `\tlinux-vdso.so.1 (0x00007ffd3c5f2000)\n${libs.map((l) => { const p = find(rt, ctx, l); return `\t${l} => ${p ? `${p} (${addr(l)})` : 'not found'}`; }).join('\n')}\n\t${LD} (0x00007f8a1c9e4000)\n`);
  }
  return code;
}

function ldconfig(rt: LinuxRuntime, ctx: Ctx): number {
  const f = new Set(ctx.args.filter((x) => /^-[a-zA-Z]+$/.test(x)).flatMap((x) => [...x.slice(1)]));
  if (f.has('p')) {
    const list = [...(rt.sys.ldCache ?? [])].sort((x, y) => y.name.localeCompare(x.name));
    return out(ctx, `${list.length} libs found in cache \`/etc/ld.so.cache'\n${list.map((c) => `\t${c.name} (libc6,x86-64) => ${c.path}`).join('\n')}\n`), 0;
  }
  if (rt.identity()?.uid !== 0) return fail(ctx, 'ldconfig: Can\'t create temporary cache file /etc/ld.so.cache~: Permission denied', 1);
  rt.sys.ldCache = scan(rt);
  rt.adapter.put('/etc/ld.so.cache', `glibc-ld.so.cache1.1 (${rt.sys.ldCache.length} libs)\n`);
  if (f.has('v')) {
    for (const d of dirs(rt)) {
      const here = rt.sys.ldCache.filter((c) => c.path.startsWith(d + '/'));
      if (!rt.adapter.meta(d)) { ctx.stderr.write(`ldconfig: Can't stat ${d}: No such file or directory\n`); continue; }
      out(ctx, `${d}: (from /etc/ld.so.conf)\n${here.map((c) => `\t${c.name} -> ${c.name}\n`).join('')}`);
    }
  }
  return 0;
}

export function registerLibs(rt: LinuxRuntime): void {
  rt.adapter.define('ldd', async (ctx) => ldd(rt, ctx));
  rt.adapter.define('ldconfig', async (ctx) => ldconfig(rt, ctx));
}
