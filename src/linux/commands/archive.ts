/* アーカイブと圧縮: tar / gzip・gunzip・zcat / bzip2・bunzip2・bzcat / xz・unxz・xzcat / file
   ------------------------------------------------------------------
   Lifo の tar は「tar czvf」のようにハイフン無しで書けず、-t で圧縮を見分けず、持ち主やパーミッションを残さない。
   GNU tar と同じ ustar 形式で書き、読むときは中身の先頭で圧縮の種類を見分ける。
   gzip は本物（CompressionStream）。ponytail: bzip2 と xz は、先頭の印だけ本物で、中身は deflate
   （仮想Linuxの外へ持ち出さないので困らない。持ち出すなら本物の実装に差し替える） */
import { guessText } from '../charset';
import type { LinuxRuntime } from '../runtime';
import { modeString } from '../perm';
import { fail, isoDate, out, type Ctx } from './util';

/* ---- 圧縮 ---- */
type Codec = 'gzip' | 'bzip2' | 'xz';
const CODECS: Record<Codec, { ext: string; magic: number[] }> = {
  gzip: { ext: '.gz', magic: [0x1f, 0x8b] },
  bzip2: { ext: '.bz2', magic: [0x42, 0x5a, 0x68, 0x39] },         // BZh9
  xz: { ext: '.xz', magic: [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00] },  // \xfd7zXZ\0
};

async function through(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());
}

export function codecOf(data: Uint8Array): Codec | null {
  for (const [name, c] of Object.entries(CODECS) as Array<[Codec, (typeof CODECS)[Codec]]>) {
    if (c.magic.every((b, i) => data[i] === b)) return name;
  }
  return null;
}

export async function compress(codec: Codec, data: Uint8Array): Promise<Uint8Array> {
  if (codec === 'gzip') return through(data, new CompressionStream('gzip'));
  const body = await through(data, new CompressionStream('deflate-raw'));
  const magic = CODECS[codec].magic;
  const outBytes = new Uint8Array(magic.length + body.length);
  outBytes.set(magic);
  outBytes.set(body, magic.length);
  return outBytes;
}

async function decompress(data: Uint8Array): Promise<Uint8Array> {
  const codec = codecOf(data);
  if (codec === 'gzip') return through(data, new DecompressionStream('gzip'));
  if (codec) return through(data.slice(CODECS[codec].magic.length), new DecompressionStream('deflate-raw'));
  throw new Error('not compressed');
}

const bytesOf = (s: string | Uint8Array) => (typeof s === 'string' ? new TextEncoder().encode(s) : s);

/* gzip / bzip2 / xz と、その展開・表示。-d 展開、-k 元を残す、-c 標準出力へ（展開のときだけ）、-f 上書き、-v 報告 */
function compressor(rt: LinuxRuntime, prog: string, codec: Codec, mode: 'compress' | 'decompress' | 'cat') {
  const ext = CODECS[codec].ext;
  return async (ctx: Ctx): Promise<number> => {
    const flags = new Set<string>();
    const files: string[] = [];
    for (const a of ctx.args) {
      if (a === '--keep') flags.add('k');
      else if (a === '--decompress' || a === '--uncompress') flags.add('d');
      else if (a === '--stdout' || a === '--to-stdout') flags.add('c');
      else if (a === '--force') flags.add('f');
      else if (a === '--verbose') flags.add('v');
      else if (/^-[a-zA-Z0-9]+$/.test(a)) for (const ch of a.slice(1)) flags.add(ch);
      else files.push(a);
    }
    const unpack = mode !== 'compress' || flags.has('d');
    const toStdout = mode === 'cat' || flags.has('c');
    if (!files.length) return fail(ctx, `${prog}: 学習環境では、ファイル名を書いてください（標準入力からの圧縮・展開はできません）`);
    if (toStdout && !unpack) return fail(ctx, `${prog}: 学習環境では、圧縮したデータを標準出力には出せません。元のファイルを残すなら -k を使ってください`);
    let code = 0;
    for (const f of files) {
      const abs = rt.resolvePath(f, ctx.cwd);
      const m = rt.adapter.meta(abs);
      if (!m) { code = Math.max(code, fail(ctx, `${prog}: ${f}: No such file or directory`)); continue; }
      if (m.type === 'directory') { ctx.stderr.write(`${prog}: ${f} is a directory -- ignored\n`); code = 2; continue; }
      if (!unpack && f.endsWith(ext)) { ctx.stderr.write(`${prog}: ${f} already has ${ext} suffix -- unchanged\n`); code = 2; continue; }
      if (unpack && !toStdout && !f.endsWith(ext)) { ctx.stderr.write(`${prog}: ${f}: unknown suffix -- ignored\n`); code = 2; continue; }
      let data: Uint8Array;
      try { data = bytesOf(ctx.vfs.readFile(abs)); } catch { code = Math.max(code, fail(ctx, `${prog}: ${f}: Permission denied`)); continue; }
      let result: Uint8Array;
      try {
        result = unpack ? await decompress(data) : await compress(codec, data);
      } catch {
        code = Math.max(code, fail(ctx, `${prog}: ${f}: not in ${codec} format`));
        continue;
      }
      if (toStdout) { ctx.stdout.write(new TextDecoder().decode(result)); continue; }
      const dest = unpack ? abs.slice(0, -ext.length) : abs + ext;
      const shownDest = unpack ? f.slice(0, -ext.length) : f + ext;
      if (rt.adapter.meta(dest, false) && !flags.has('f')) { ctx.stderr.write(`${prog}: ${shownDest} already exists; not overwritten\n`); code = 2; continue; }
      try {
        ctx.vfs.writeFile(dest, result);
        rt.adapter.setMeta(dest, { mode: m.mode });
        if (!flags.has('k')) ctx.vfs.unlink(abs);
      } catch (e) {
        code = Math.max(code, fail(ctx, `${prog}: ${shownDest}: ${e instanceof Error && /EACCES/.test(e.message) ? 'Permission denied' : String(e)}`));
        continue;
      }
      if (flags.has('v')) {
        const ratio = unpack ? 1 - data.length / result.length : 1 - result.length / data.length;
        ctx.stderr.write(`${f}:\t${(Math.max(ratio, 0) * 100).toFixed(1)}% -- ${flags.has('k') ? 'created' : 'replaced with'} ${shownDest}\n`);
      }
    }
    return code;
  };
}

/* ---- tar（ustar 形式） ---- */
interface Entry {
  name: string;               // ディレクトリは末尾に /
  type: 'file' | 'directory' | 'symlink';
  mode: number; uname: string; gname: string; uid: number; gid: number; mtime: number;
  data: Uint8Array; link?: string;
}

const BLOCK = 512, RECORD = 10240;
const enc = new TextEncoder(), dec = new TextDecoder();

function pack(entries: Entry[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  for (const e of entries) {
    const h = new Uint8Array(BLOCK);
    const put = (off: number, len: number, s: string) => h.set(enc.encode(s).slice(0, len), off);
    const oct = (off: number, len: number, n: number) => put(off, len, n.toString(8).padStart(len - 1, '0') + '\0');
    let name = e.name, prefix = '';
    if (enc.encode(name).length > 100) {
      const cut = name.lastIndexOf('/', name.length - 2);
      prefix = name.slice(0, cut);
      name = name.slice(cut + 1);
    }
    put(0, 100, name);
    oct(100, 8, e.mode & 0o7777);
    oct(108, 8, e.uid);
    oct(116, 8, e.gid);
    oct(124, 12, e.type === 'file' ? e.data.length : 0);
    oct(136, 12, Math.floor(e.mtime / 1000));
    put(148, 8, '        ');
    put(156, 1, e.type === 'directory' ? '5' : e.type === 'symlink' ? '2' : '0');
    if (e.link) put(157, 100, e.link);
    put(257, 6, 'ustar\0');
    put(263, 2, '00');
    put(265, 32, e.uname);
    put(297, 32, e.gname);
    put(345, 155, prefix);
    const sum = h.reduce((t, b) => t + b, 0);
    put(148, 8, sum.toString(8).padStart(6, '0') + '\0 ');
    chunks.push(h);
    if (e.type === 'file' && e.data.length) {
      const body = new Uint8Array(Math.ceil(e.data.length / BLOCK) * BLOCK);
      body.set(e.data);
      chunks.push(body);
    }
  }
  const used = chunks.reduce((t, c) => t + c.length, 0) + 2 * BLOCK;
  const total = Math.ceil(used / RECORD) * RECORD;
  const all = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.length; }
  return all;
}

function unpackTar(bytes: Uint8Array): Entry[] | null {
  const entries: Entry[] = [];
  for (let off = 0; off + BLOCK <= bytes.length;) {
    const h = bytes.subarray(off, off + BLOCK);
    if (h.every((b) => b === 0)) break;
    const str = (o: number, l: number) => dec.decode(h.subarray(o, o + l)).replace(/\0.*$/s, '');
    const num = (o: number, l: number) => parseInt(str(o, l).trim() || '0', 8);
    if (!str(257, 6).startsWith('ustar')) return entries.length ? entries : null;
    const prefix = str(345, 155);
    const name = (prefix ? prefix + '/' : '') + str(0, 100);
    const size = num(124, 12);
    const flag = str(156, 1);
    const type = flag === '5' ? 'directory' : flag === '2' ? 'symlink' : 'file';
    off += BLOCK;
    entries.push({
      name, type, mode: num(100, 8), uid: num(108, 8), gid: num(116, 8), mtime: num(136, 12) * 1000,
      uname: str(265, 32), gname: str(297, 32), link: type === 'symlink' ? str(157, 100) : undefined,
      data: bytes.slice(off, off + size),
    });
    off += Math.ceil(size / BLOCK) * BLOCK;
  }
  return entries;
}

const FATAL = 'tar: Error is not recoverable: exiting now';

async function tar(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const a = rt.adapter;
  /* オプション。先頭がハイフン無し（tar czvf）でも、-czvf でも、--create などの長い名前でもよい。
     f と C は、束ねた文字のあとに続く引数を順に取る */
  let action = '', file = '', dir = '', from = '', verbose = false, codec: Codec | null = null;
  const operands: string[] = [];
  const setAction = (c: string) => {
    if (action && action !== c) throw new Error("tar: You may not specify more than one '-Acdtrux', '--delete' or  '--test-label' option\nTry 'tar --help' or 'tar --usage' for more information.");
    action = c;
  };
  const args = [...ctx.args];
  /* 古い書き方（tar czvf 名前 …）では、f や C の値は束ねた文字のうしろではなく、次の引数から順に取る */
  const oldStyle = !!args[0] && /^[a-zA-Z]+$/.test(args[0]);
  if (oldStyle) args[0] = '-' + args[0];
  try {
    for (let i = 0; i < args.length; i++) {
      const x = args[i];
      if (x.startsWith('--')) {
        const [k, v] = x.slice(2).split(/=(.*)/s);
        const val = () => v ?? args[++i] ?? '';
        if (k === 'create') setAction('c');
        else if (k === 'extract' || k === 'get') setAction('x');
        else if (k === 'list') setAction('t');
        else if (k === 'file') file = val();
        else if (k === 'directory') dir = val();
        else if (k === 'files-from') from = val();
        else if (k === 'verbose') verbose = true;
        else if (k === 'gzip') codec = 'gzip';
        else if (k === 'bzip2') codec = 'bzip2';
        else if (k === 'xz') codec = 'xz';
        else return fail(ctx, `tar: unrecognized option '${x}'\nTry 'tar --help' or 'tar --usage' for more information.`);
      } else if (x.startsWith('-') && x.length > 1) {
        const letters = x.slice(1);
        for (let j = 0; j < letters.length; j++) {
          const c = letters[j];
          if ('cxt'.includes(c)) setAction(c);
          else if (c === 'v') verbose = true;
          else if (c === 'z') codec = 'gzip';
          else if (c === 'j') codec = 'bzip2';
          else if (c === 'J') codec = 'xz';
          else if (c === 'f' || c === 'C' || c === 'T') {
            const rest = letters.slice(j + 1);
            const inline = !(oldStyle && i === 0) && rest !== '';   // -fx.tar のように続けて書いた値
            const v = inline ? rest : args[++i] ?? '';
            if (inline) j = letters.length;
            if (c === 'f') file = v; else if (c === 'C') dir = v; else from = v;
          } else if (c !== 'p' && c !== 'a') return fail(ctx, `tar: invalid option -- '${c}'\nTry 'tar --help' or 'tar --usage' for more information.`);
        }
      } else operands.push(x);
    }
  } catch (e) {
    ctx.stderr.write(`${(e as Error).message}\n`);
    return 2;
  }
  if (!action) {
    ctx.stderr.write("tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options\nTry 'tar --help' or 'tar --usage' for more information.\n");
    return 2;
  }
  if (!file) {
    ctx.stderr.write(`tar: Refusing to ${action === 'c' ? 'write archive contents to' : 'read archive contents from'} terminal (missing -f option?)\n${FATAL}\n`);
    return 2;
  }
  const base = dir ? rt.resolvePath(dir, ctx.cwd) : ctx.cwd;
  if (dir && a.meta(base)?.type !== 'directory') {
    ctx.stderr.write(`tar: ${dir}: Cannot open: No such file or directory\n${FATAL}\n`);
    return 2;
  }
  /* -T 一覧のファイル: 1行に1つ、まとめる名前 */
  if (from) {
    const list = a.peek(rt.resolvePath(from, ctx.cwd));
    if (list === null) { ctx.stderr.write(`tar: ${from}: Cannot open: No such file or directory\n${FATAL}\n`); return 2; }
    operands.push(...list.split('\n').filter(Boolean));
  }
  const archive = file === '-' ? '' : rt.resolvePath(file, ctx.cwd);
  let failed = false;
  const warn = (msg: string) => { ctx.stderr.write(`tar: ${msg}\n`); failed = true; };
  const finish = () => {
    if (failed) ctx.stderr.write('tar: Exiting with failure status due to previous errors\n');
    return failed ? 2 : 0;
  };

  if (action === 'c') {
    if (!operands.length) {
      ctx.stderr.write("tar: Cowardly refusing to create an empty archive\nTry 'tar --help' or 'tar --usage' for more information.\n");
      return 2;
    }
    const entries: Entry[] = [];
    let stripped = false;
    const add = (name: string, abs: string) => {
      const m = a.meta(abs, false);
      if (!m) { warn(`${name}: Cannot stat: No such file or directory`); return; }
      if (abs === archive) { ctx.stderr.write(`tar: ${name}: file is the archive; not dumped\n`); return; }
      let member = name;
      if (member.startsWith('/')) {
        member = member.replace(/^\/+/, '');
        if (!stripped) ctx.stderr.write("tar: Removing leading `/' from member names\n");
        stripped = true;
      }
      const ids = { uname: m.owner, gname: m.group, uid: rt.userInfo(m.owner)?.uid ?? 0, gid: rt.groups().find((g) => g.name === m.group)?.gid ?? 0 };
      if (m.type === 'directory') {
        if (rt.access('list', abs) || rt.access('enter', abs)) { warn(`${name}: Cannot open: Permission denied`); return; }
        entries.push({ name: member.replace(/\/?$/, '/'), type: 'directory', mode: m.mode, mtime: m.mtime, data: new Uint8Array(0), ...ids });
        if (verbose) out(ctx, `${member.replace(/\/?$/, '/')}\n`);
        for (const e of a.entries(abs)) add(`${name.replace(/\/$/, '')}/${e.name}`, abs === '/' ? `/${e.name}` : `${abs}/${e.name}`);
        return;
      }
      if (m.type === 'symlink') {
        entries.push({ name: member, type: 'symlink', mode: 0o777, mtime: m.mtime, data: new Uint8Array(0), link: m.target, ...ids });
      } else {
        let data: Uint8Array;
        try { data = bytesOf(ctx.vfs.readFile(abs)); } catch { warn(`${name}: Cannot open: Permission denied`); return; }
        entries.push({ name: member, type: 'file', mode: m.mode, mtime: m.mtime, data, ...ids });
      }
      if (verbose) out(ctx, `${member}\n`);
    };
    for (const op of operands) {
      if (op) add(op, rt.resolvePath(op, base)); else warn(": Cannot stat: No such file or directory");   // "" は今いる場所ではない
    }
    let bytes = pack(entries);
    if (codec) bytes = await compress(codec, bytes);
    /* -f - は標準出力へ（パイプで ssh などに渡す） */
    if (file === '-') { ctx.stdout.write(Array.from(bytes, (b) => String.fromCharCode(b)).join('')); return finish(); }
    try { ctx.vfs.writeFile(archive, bytes); } catch {
      const why = a.meta(archive.slice(0, archive.lastIndexOf('/')) || '/') ? 'Permission denied' : 'No such file or directory';
      ctx.stderr.write(`tar: ${file}: Cannot open: ${why}\n${FATAL}\n`);
      return 2;
    }
    return finish();
  }

  /* 読む（t / x）。圧縮は中身の先頭で見分ける（GNU tar と同じく、z を付け忘れても読める） */
  let raw: Uint8Array;
  if (!a.meta(archive)) { ctx.stderr.write(`tar: ${file}: Cannot open: No such file or directory\n${FATAL}\n`); return 2; }
  try { raw = bytesOf(ctx.vfs.readFile(archive)); } catch { ctx.stderr.write(`tar: ${file}: Cannot open: Permission denied\n${FATAL}\n`); return 2; }
  let entries: Entry[] | null = null;
  try { entries = unpackTar(codecOf(raw) ? await decompress(raw) : raw); } catch { entries = null; }
  if (!entries) {
    ctx.stderr.write('tar: This does not look like a tar archive\ntar: Exiting with failure status due to previous errors\n');
    return 2;
  }
  /* 名前を書いたら、そのファイル（ディレクトリならその中身も）だけ */
  const under = (o: string, name: string) => name === o || name.startsWith(`${o.replace(/\/$/, '')}/`);
  for (const o of operands) if (!entries.some((e) => under(o, e.name))) warn(`${o}: Not found in archive`);
  const list = entries.filter((e) => !operands.length || operands.some((o) => under(o, e.name)));

  if (action === 't') {
    let ugw = 19;
    for (const e of list) {
      if (!verbose) { out(ctx, `${e.name}\n`); continue; }
      const ug = `${e.uname || e.uid}/${e.gname || e.gid}`;
      const size = String(e.type === 'file' ? e.data.length : 0);
      ugw = Math.max(ugw, ug.length + size.length + 1);
      const m = { type: e.type, mode: e.mode } as Parameters<typeof modeString>[0];
      out(ctx, `${modeString(m)} ${ug}${' '.repeat(ugw - ug.length - size.length)}${size} ${isoDate(e.mtime).slice(0, 16)} ${e.name}${e.link ? ` -> ${e.link}` : ''}\n`);
    }
    return finish();
  }

  const root = rt.identity()?.uid === 0;
  for (const e of list) {
    const rel = e.name.replace(/^\/+/, '').replace(/\/$/, '');
    if (!rel || rel.split('/').includes('..')) { warn(`${e.name}: Member name contains '..'`); continue; }
    const abs = base === '/' ? `/${rel}` : `${base}/${rel}`;
    const parent = abs.slice(0, abs.lastIndexOf('/')) || '/';
    try {
      if (!a.meta(parent)) ctx.vfs.mkdir(parent, { recursive: true });
      if (e.type === 'directory') {
        if (!a.meta(abs)) ctx.vfs.mkdir(abs);
      } else if (e.type === 'symlink') {
        if (a.meta(abs, false)) ctx.vfs.unlink(abs);
        a.symlink(e.link!, abs);
      } else {
        ctx.vfs.writeFile(abs, e.data);
      }
      /* root はパーミッションも持ち主もそのまま戻す。ふつうの人は自分のものになり、umask が効く */
      if (e.type !== 'symlink') {
        const owner = root && rt.userInfo(e.uname) ? e.uname : undefined;
        const group = root && rt.groups().some((g) => g.name === e.gname) ? e.gname : undefined;
        a.setMeta(abs, { mode: root ? e.mode : e.mode & ~rt.umask, ...(owner ? { owner } : {}), ...(group ? { group } : {}) });
      }
    } catch {
      warn(`${rel}: Cannot open: Permission denied`);
      continue;
    }
    if (verbose) out(ctx, `${e.name}\n`);
  }
  return finish();
}

/* file: Lifo の file は拡張子で決めるので、圧縮ファイルも tar も「data」になる。本物と同じく中身の先頭で見分ける */
function describe(rt: LinuxRuntime, ctx: Ctx, op: string, mime = false): string {
  const abs = rt.resolvePath(op, ctx.cwd);
  const m = rt.adapter.meta(abs, false);
  if (!m) return `cannot open \`${op}' (No such file or directory)`;
  if (m.type === 'symlink') return `symbolic link to ${m.target}`;
  if (m.type === 'directory') return 'directory';
  if (m.rdev) return `${m.rdev.kind === 'b' ? 'block' : 'character'} special (${m.rdev.major}/${m.rdev.minor})`;
  let data: Uint8Array;
  try { data = bytesOf(ctx.vfs.readFile(abs)); } catch { return `regular file, no read permission`; }
  if (!data.length) return 'empty';
  const codec = codecOf(data);
  if (codec === 'gzip') {
    const n = data.length;
    const size = (data[n - 4] | (data[n - 3] << 8) | (data[n - 2] << 16) | (data[n - 1] << 24)) >>> 0;
    return `gzip compressed data, from Unix, original size modulo 2^32 ${size}`;
  }
  if (codec === 'bzip2') return 'bzip2 compressed data, block size = 900k';
  if (codec === 'xz') return 'XZ compressed data, checksum CRC64';
  if (dec.decode(data.subarray(257, 263)) === 'ustar\0') return 'POSIX tar archive';
  if (dec.decode(data.subarray(0, 5)) === '%PDF-') return mime ? 'application/pdf; charset=binary' : `PDF document, version ${dec.decode(data.subarray(5, 8))}`;
  /* 実行ファイルと共有ライブラリ（この仮想Linuxの組み込みのコマンドも、本物と同じく ELF と答える） */
  const head = dec.decode(data.subarray(0, 200));
  if (head.startsWith('\x7fELF') || /仮想Linuxに組み込まれたコマンド|パッケージのコマンド/.test(head)) {
    if (mime) return `application/x-${head.includes('(共有ライブラリ') ? 'sharedlib' : 'pie-executable'}; charset=binary`;
    if (head.includes('(共有ライブラリ') || head.includes('(ダイナミックリンカ')) return `ELF 64-bit LSB shared object, x86-64, version 1 (SYSV), ${head.includes('(ダイナミックリンカ') ? 'static-pie linked' : 'dynamically linked'}, stripped`;
    return 'ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2, for GNU/Linux 3.2.0, stripped';
  }
  const guess = guessText(data.subarray(0, 4096));
  if (!guess) return mime ? 'application/octet-stream; charset=binary' : 'data';
  if (mime) return `text/plain; charset=${guess.mime}`;
  const text = dec.decode(data.subarray(0, 4096));
  const kind = guess.kind;
  const exec = m.mode & 0o111 ? ' executable' : '';
  if (/^#!\s*\S*\/bash\b/.test(text)) return `Bourne-Again shell script, ${kind}${exec}`;
  if (/^#!\s*\S*\/sh\b/.test(text)) return `POSIX shell script, ${kind}${exec}`;
  return kind;
}

export function registerArchive(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('tar', (ctx) => tar(rt, ctx));
  a.define('file', async (ctx) => {
    const ops = ctx.args.filter((x) => !x.startsWith('-'));
    if (!ops.length) return fail(ctx, 'Usage: file [-bchikLlNnprsSvzZ0] [--apple] [--extension] [--mime-encoding]\n            [--mime-type] [-e <testname>] [-F <separator>]  [-f <namefile>]\n            [-m <magicfiles>] [-P <parameter=value>] [--exclude-quiet]\n            <file> ...\n       file -C [-m <magicfiles>]\n       file [--help]');
    const f = new Set(ctx.args.filter((x) => /^-[a-zA-Z]+$/.test(x)).flatMap((x) => [...x.slice(1)]));
    for (const op of ops) out(ctx, `${f.has('b') ? '' : `${op}: `}${describe(rt, ctx, op, f.has('i') || ctx.args.includes('--mime'))}\n`);
    return 0;
  });
  const family: Array<[Codec, string, string, string]> = [['gzip', 'gzip', 'gunzip', 'zcat'], ['bzip2', 'bzip2', 'bunzip2', 'bzcat'], ['xz', 'xz', 'unxz', 'xzcat']];
  for (const [codec, c, d, cat] of family) {
    a.define(c, compressor(rt, c, codec, 'compress'));
    a.define(d, compressor(rt, d, codec, 'decompress'));
    a.define(cat, compressor(rt, cat, codec, 'cat'));
  }
}
