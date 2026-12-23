/* cpio と dd（第35回）、watch（第36回）、tzselect（第46回）
   ------------------------------------------------------------------
   ponytail: パイプはバイトではなく文字列を運ぶ。cpio は文字だけの newc 形式なので、テキストのファイルなら正しく行き来する */
import { now as clockNow } from '../clock';
import type { LinuxRuntime } from '../runtime';
import { formatDate } from '../sys';
import { readLine } from './script';
import { fail, out, type Ctx } from './util';

const hex8 = (n: number) => n.toString(16).toUpperCase().padStart(8, '0');
const pad4 = (n: number) => '\0'.repeat((4 - (n % 4)) % 4);

/* newc 形式の書庫（rpm2cpio も使う）。返すのは書庫と、512 バイトのブロックの数 */
export function packNewc(list: Array<{ name: string; mode: number; data: string; mtime: number }>): { archive: string; blocks: number } {
  let archive = '', ino = 1000;
  for (const e of [...list, { name: 'TRAILER!!!', mode: 0, data: '', mtime: 0 }]) {
    const size = new TextEncoder().encode(e.data).length;
    const head = `070701${[ino++, e.mode, 0, 0, 1, Math.floor(e.mtime / 1000), size, 0, 0, 0, 0, e.name.length + 1, 0].map(hex8).join('')}`;
    archive += head + e.name + '\0' + pad4(head.length + e.name.length + 1) + e.data + pad4(size);
  }
  const bytes = new TextEncoder().encode(archive).length;
  const blocks = Math.ceil(bytes / 512);
  return { archive: archive + '\0'.repeat(blocks * 512 - bytes), blocks };
}

/* ---- cpio: -o 名前の一覧から書庫を作る、-i 取り出す、-t 中を見る（-d は途中のディレクトリも作る、-v は名前を言う） ---- */
async function cpio(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const f = new Set(ctx.args.filter((x) => /^-[a-zA-Z]+$/.test(x)).flatMap((x) => [...x.slice(1)]));
  const input = (await ctx.stdin?.readAll()) ?? '';
  if (f.has('o')) {
    const list: Array<{ name: string; mode: number; data: string; mtime: number }> = [];
    for (const name of input.split('\n').filter(Boolean)) {
      const abs = rt.resolvePath(name, ctx.cwd), m = rt.adapter.meta(abs);
      if (!m) { ctx.stderr.write(`cpio: ${name}: Cannot stat: No such file or directory\n`); continue; }
      if (m.type !== 'directory' && rt.access('read', abs)) { ctx.stderr.write(`cpio: ${name}: Cannot open: Permission denied\n`); continue; }
      const data = m.type === 'directory' ? '' : rt.adapter.peek(abs) ?? '';
      list.push({ name, mode: (m.type === 'directory' ? 0o040000 : 0o100000) | m.mode, data, mtime: m.mtime });
      if (f.has('v')) ctx.stderr.write(name + '\n');
    }
    const { archive, blocks } = packNewc(list);
    ctx.stdout.write(archive);
    ctx.stderr.write(`${blocks} block${blocks === 1 ? '' : 's'}\n`);
    return 0;
  }
  if (f.has('i') || f.has('t')) {
    const bytes = new TextEncoder().encode(input);
    const dec = new TextDecoder();
    let at = 0, blocks = 0;
    const got: Array<{ name: string; mode: number; data: string; mtime: number }> = [];
    while (at + 110 <= bytes.length) {
      const head = dec.decode(bytes.subarray(at, at + 110));
      if (!head.startsWith('070701')) break;
      const field = (k: number) => parseInt(head.slice(6 + k * 8, 14 + k * 8), 16);
      const mode = field(1), mtime = field(5) * 1000, size = field(6), nlen = field(11);
      const name = dec.decode(bytes.subarray(at + 110, at + 110 + nlen - 1));
      at += 110 + nlen; at += (4 - (at % 4)) % 4;
      const data = dec.decode(bytes.subarray(at, at + size));
      at += size; at += (4 - (at % 4)) % 4;
      if (name === 'TRAILER!!!') break;
      got.push({ name, mode, data, mtime });
    }
    if (!got.length && input) return fail(ctx, 'cpio: premature end of archive', 2);
    blocks = Math.ceil(bytes.length / 512);
    for (const e of got) {
      if (f.has('t')) { out(ctx, e.name + '\n'); continue; }
      const abs = rt.resolvePath(e.name, ctx.cwd);
      const parent = abs.slice(0, abs.lastIndexOf('/')) || '/';
      try {
        if (!rt.adapter.meta(parent)) {
          if (!f.has('d')) { ctx.stderr.write(`cpio: ${e.name}: Cannot open: No such file or directory\n`); continue; }
          ctx.vfs.mkdir(parent, { recursive: true });
        }
        if ((e.mode & 0o170000) === 0o040000) { if (!rt.adapter.meta(abs)) ctx.vfs.mkdir(abs); }
        else {
          if (rt.adapter.meta(abs) && !f.has('u')) { ctx.stderr.write(`cpio: ${e.name} not created: newer or same age version exists\n`); continue; }
          ctx.vfs.writeFile(abs, e.data);
        }
        rt.adapter.setMeta(abs, { mode: e.mode & 0o7777, mtime: f.has('m') ? e.mtime : undefined });
        if (f.has('v')) ctx.stderr.write(e.name + '\n');
      } catch { ctx.stderr.write(`cpio: ${e.name}: Cannot open: Permission denied\n`); }
    }
    ctx.stderr.write(`${blocks} block${blocks === 1 ? '' : 's'}\n`);
    return 0;
  }
  return fail(ctx, 'cpio: You must specify one of -oipt options.\nTry \'cpio --help\' or \'cpio --usage\' for more information.', 2);
}

/* ---- dd: if から of へ、bs の大きさで count 回写す ---- */
const SIZE: Record<string, number> = { '': 1, c: 1, w: 2, b: 512, K: 1024, k: 1024, M: 1024 ** 2, G: 1024 ** 3, kB: 1000, MB: 1000 ** 2, GB: 1000 ** 3 };
const LIMIT = 256 * 1024 ** 2;
async function dd(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const o: Record<string, string> = {};
  for (const a of ctx.args) {
    const m = /^(\w+)=(.*)$/.exec(a);
    if (!m) return fail(ctx, `dd: unrecognized operand '${a}'\nTry 'dd --help' for more information.`);
    o[m[1]] = m[2];
  }
  const num = (v: string | undefined, key: string): number | null => {
    if (v === undefined) return null;
    const m = /^(\d+)([a-zA-Z]*)$/.exec(v);
    if (!m || SIZE[m[2]] === undefined) { fail(ctx, `dd: invalid number: '${v}'`); return NaN; }
    return Number(m[1]) * SIZE[m[2]] * (key === 'count' ? 1 / SIZE[m[2]] : 1);
  };
  const bs = num(o.bs ?? o.ibs, 'bs') ?? 512, count = num(o.count, 'count');
  if (Number.isNaN(bs) || Number.isNaN(count)) return 1;
  const root = rt.identity()?.uid === 0;
  const isDev = (p: string) => /^\/dev\/(sd[a-z]\d*|vd[a-z]\d*|nvme\S+|loop\d+)$/.test(p);
  /* 読む */
  let data: Uint8Array;
  const want = count === null ? undefined : bs * count;
  if (want !== undefined && want > LIMIT) return fail(ctx, `\x1b[2m[学習環境] 大きすぎます（${want} バイト）。dd で作れるのは 256MiB までです\x1b[0m`);
  if (!o.if) data = new TextEncoder().encode((await ctx.stdin?.readAll()) ?? '');
  else if (o.if === '/dev/zero') { if (want === undefined) return fail(ctx, '\x1b[2m[学習環境] /dev/zero から読むときは count= を付けてください（終わりが無いので）\x1b[0m'); data = new Uint8Array(want); }
  else if (o.if === '/dev/urandom' || o.if === '/dev/random') { if (want === undefined) return fail(ctx, '\x1b[2m[学習環境] /dev/urandom から読むときは count= を付けてください\x1b[0m'); data = crypto.getRandomValues(new Uint8Array(Math.min(want, 65536))); if (want > 65536) { const big = new Uint8Array(want); for (let i = 0; i < want; i += 65536) big.set(data.subarray(0, Math.min(65536, want - i)), i); data = big; } }
  else if (isDev(o.if)) {
    if (!root) return fail(ctx, `dd: failed to open '${o.if}': Permission denied`);
    data = new Uint8Array(want ?? 512);
    /* ディスクの先頭（MBR）の最後の2バイトは 55 AA（ここまでが起動のための領域という印） */
    if (/^\/dev\/(sd[a-z]|vd[a-z])$/.test(o.if) && data.length >= 512) { data[510] = 0x55; data[511] = 0xaa; }
  } else {
    const abs = rt.resolvePath(o.if, ctx.cwd);
    if (!rt.adapter.meta(abs)) return fail(ctx, `dd: failed to open '${o.if}': No such file or directory`);
    if (rt.access('read', abs)) return fail(ctx, `dd: failed to open '${o.if}': Permission denied`);
    data = ctx.vfs.readFile(abs);
  }
  const skip = Number(o.skip ?? 0) * bs;
  data = data.subarray(skip, want === undefined ? undefined : skip + want);
  /* 書く */
  if (o.of && o.of !== '/dev/null') {
    if (isDev(o.of)) {
      if (!root) return fail(ctx, `dd: failed to open '${o.of}': Permission denied`);
      ctx.stderr.write(`\x1b[2m[学習環境] 装置 ${o.of} には書き込んだことにしました（本物なら、中身がまるごと上書きされます）\x1b[0m\n`);
    } else {
      try { ctx.vfs.writeFile(rt.resolvePath(o.of, ctx.cwd), data); } catch { return fail(ctx, `dd: failed to open '${o.of}': Permission denied`); }
    }
  } else if (!o.of) ctx.stdout.write(new TextDecoder().decode(data));
  if (o.status === 'none') return 0;
  const full = Math.floor(data.length / bs), part = data.length % bs ? 1 : 0;
  const n = data.length;
  const si = (x: number) => (x >= 1e9 ? `${(x / 1e9).toFixed(1)} GB` : x >= 1e6 ? `${(x / 1e6).toFixed(1).replace(/\.0$/, '')} MB` : x >= 1e3 ? `${(x / 1e3).toFixed(1).replace(/\.0$/, '')} kB` : `${x} bytes`);
  const bin = (x: number) => (x >= 1024 ** 3 ? `${(x / 1024 ** 3).toFixed(1)} GiB` : x >= 1024 ** 2 ? `${(x / 1024 ** 2).toFixed(1).replace(/\.0$/, '')} MiB` : x >= 1024 ? `${(x / 1024).toFixed(1).replace(/\.0$/, '')} KiB` : '');
  const secs = Math.max(0.000123, n / (o.of && o.of !== '/dev/null' && !isDev(o.of) ? rt.sys.ioRate?.(rt.resolvePath(o.of, ctx.cwd)) ?? 850e6 : 850e6));
  ctx.stderr.write(`${full}+${part} records in\n${full}+${part} records out\n${n} byte${n === 1 ? '' : 's'}${n >= 1000 ? ` (${si(n)}${bin(n) ? `, ${bin(n)}` : ''})` : ''} copied, ${secs.toFixed(secs < 0.01 ? 7 : 4)} s, ${si(n / secs).replace(' bytes', ' B')}/s\n`);
  return 0;
}

/* ---- watch: コマンドを2秒ごとに動かして、画面を描き直す（Ctrl+C でやめる）。画面の無い実行では1回だけ ---- */
async function watch(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const args = [...ctx.args];
  let every = 2;
  while (args[0]?.startsWith('-')) {
    const a = args.shift()!;
    if (a === '-n' || a === '--interval') every = Number(args.shift());
    else if (/^-n\d/.test(a)) every = Number(a.slice(2));
  }
  if (!args.length) return fail(ctx, 'Usage:\n watch [options] command', 1);
  const command = args.join(' ');
  for (let first = true; first || (rt.isInteractive() && !ctx.signal.aborted); first = false) {
    const chunks: string[] = [];
    const sub: Ctx = Object.create(ctx);
    sub.stdout = { write: (d: string) => { chunks.push(d); } } as Ctx['stdout'];
    sub.stderr = sub.stdout;
    await rt.invoke(sub, ['bash', '-c', command]);
    const head = `Every ${every.toFixed(1)}s: ${command}`;
    const right = `${rt.hostname}: ${formatDate(clockNow(), rt.sys.timezone, '%a %b %e %T %Y')}`;
    out(ctx, `${rt.isInteractive() ? '\x1b[2J\x1b[H' : ''}${head}${' '.repeat(Math.max(2, rt.viewport().cols - head.length - right.length))}${right}\n\n${chunks.join('')}`);
    if (!rt.isInteractive()) break;
    for (let w = 0; w < every * 10 && !ctx.signal.aborted; w++) await new Promise((r) => setTimeout(r, 100));
  }
  return ctx.signal.aborted ? 130 : 0;
}

/* ---- tzselect: 質問に答えてタイムゾーンの名前を探す（設定は変えない。見つけた名前を教えるだけ） ---- */
const ZONES: Record<string, Array<[string, string]>> = {
  Asia: [['China', 'Asia/Shanghai'], ['India', 'Asia/Kolkata'], ['Japan', 'Asia/Tokyo'], ['Korea (South)', 'Asia/Seoul'], ['Singapore', 'Asia/Singapore'], ['Taiwan', 'Asia/Taipei'], ['Thailand', 'Asia/Bangkok']],
  Europe: [['France', 'Europe/Paris'], ['Germany', 'Europe/Berlin'], ['Italy', 'Europe/Rome'], ['Spain', 'Europe/Madrid'], ['United Kingdom', 'Europe/London']],
  Americas: [['Brazil', 'America/Sao_Paulo'], ['Canada', 'America/Toronto'], ['Mexico', 'America/Mexico_City'], ['United States', 'America/New_York']],
  Australia: [['Australia', 'Australia/Sydney']],
};
async function tzselect(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const stdin = ctx.stdin as unknown as { read?: () => Promise<string | null> } | undefined;
  const ask = async (prompt: string) => {
    if (stdin && typeof stdin.read === 'function') { out(ctx, prompt); const l = await readLine(stdin as { read(): Promise<string | null> }); out(ctx, (l ?? '\n')); return l?.trim() ?? null; }
    return rt.isInteractive() ? (await rt.readLine(ctx, prompt, true))?.trim() ?? null : null;
  };
  const menu = (items: string[]) => items.map((x, i) => `${String(i + 1).padStart(2)}) ${x}`).join('\n') + '\n';
  const continents = ['Africa', 'Americas', 'Antarctica', 'Asia', 'Atlantic Ocean', 'Australia', 'Europe', 'Indian Ocean', 'Pacific Ocean', 'coord - I want to use geographical coordinates.', 'TZ - I want to specify the timezone using the Posix TZ format.'];
  out(ctx, `Please identify a location so that time zone rules can be set correctly.\nPlease select a continent, ocean, "coord", or "TZ".\n${menu(continents)}`);
  const c = continents[Number(await ask('#? ')) - 1]?.split(' ')[0];
  if (!c) return 1;
  const list = ZONES[c];
  if (!list) return fail(ctx, `\x1b[2m[学習環境] この仮想Linuxで選べるのは Americas・Asia・Australia・Europe だけです\x1b[0m`, 1);
  out(ctx, `Please select a country whose clocks agree with yours.\n${menu(list.map((x) => x[0]))}`);
  const hit = list[Number(await ask('#? ')) - 1];
  if (!hit) return 1;
  const now = clockNow();
  out(ctx, `\nThe following information has been given:\n\n\t${hit[0]}\n\nTherefore TZ='${hit[1]}' will be used.\nSelected time is now:\t${formatDate(now, hit[1], '%a %b %e %T %Z %Y')}.\nUniversal Time is now:\t${formatDate(now, 'UTC', '%a %b %e %T UTC %Y')}.\nIs the above information OK?\n 1) Yes\n 2) No\n`);
  if ((await ask('#? ')) !== '1') return 1;
  out(ctx, `\nYou can make this change permanent for yourself by appending the line\n\tTZ='${hit[1]}'; export TZ\nto the file '.profile' in your home directory; then log out and log in again.\n\nHere is that TZ value again, this time on standard output so that you\ncan use the /usr/bin/tzselect command in shell scripts:\n${hit[1]}\n`);
  return 0;
}

export function registerCopying(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('cpio', (ctx) => cpio(rt, ctx));
  a.define('dd', (ctx) => dd(rt, ctx));
  a.define('watch', (ctx) => watch(rt, ctx));
  a.define('tzselect', (ctx) => tzselect(rt, ctx));
}
