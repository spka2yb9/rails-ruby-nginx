/* GnuPG（第74回）: gpg の鍵の作成・一覧・書き出し・取り込み・署名（本人の確認）、署名と確かめ、暗号化と復号
   ------------------------------------------------------------------
   鍵の束（キーリング）はホームごとに rt.sys.gpg に持つ。~/.gnupg/pubring.kbx が消えたら、鍵の束も無いことにする。
   開けた秘密鍵のパスフレーズは gpg-agent が覚えておく（gpgconf --kill gpg-agent で忘れる）。
   ponytail: 本当には暗号化・署名しない。署名は本文のハッシュ、暗号は宛先の鍵で混ぜただけ（見た目と、確かめる流れは本物と同じ） */
import { now as clockNow } from '../clock';
import type { LinuxRuntime } from '../runtime';
import { formatDate, type GpgKey } from '../sys';
import { fail, out, parse, type Ctx } from './util';

const DAY = 86400e3;
const hash = (s: string, n: number) => {
  let h = 2166136261, o = '';
  while (o.length < n) {
    for (const c of s + o.length) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    o += h.toString(16).padStart(8, '0');
  }
  return o.slice(0, n).toUpperCase();
};
/* 鍵のパスフレーズは、そのままではなく印（ハッシュ）で覚える */
const seal = (pass: string) => hash(`gpg:${pass}`, 16);
/* 中身は = の詰め物を付けない base64（うしろのチェックサムの行 =XXXX と混ざらないように） */
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/=+$/, '');
const unb64 = (s: string) => { try { return new TextDecoder().decode(Uint8Array.from(atob(s.padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0))); } catch { return null; } };
const wrap = (s: string) => s.match(/.{1,64}/g)!.join('\n');
const armor = (kind: string, payload: string) => `-----BEGIN PGP ${kind}-----\n\n${wrap(payload)}\n=${btoa(hash(payload, 3)).slice(0, 4)}\n-----END PGP ${kind}-----\n`;
/* 本物の OpenPGP の base64 と同じ書き出し（公開鍵 mDME、署名 iHUE、暗号 hF4D）のうしろに、中身を入れる */
const KEY = 'mDMEZ', SIG = 'iHUEARYKAB0WIQ', MSG = 'hF4DA';
const payloads = (text: string, mark: string) => [...text.replace(/\n/g, '').matchAll(new RegExp(`${mark}([A-Za-z0-9+/]+)`, 'g'))].map((m) => unb64(m[1])).filter((x): x is string => x !== null);
const spaced = (fpr: string) => fpr.match(/.{4}/g)!.map((g, i) => (i === 5 ? ` ${g}` : g)).join(' ');
const id = (fpr: string) => fpr.slice(-16);

interface Ring { home: string; dir: string; keys: GpgKey[] }

function ring(rt: LinuxRuntime, ctx: Ctx): Ring {
  const user = rt.effectiveUser;
  const home = rt.userInfo(user)?.home ?? '/root';
  const dir = `${home}/.gnupg`;
  const own = { owner: user, group: rt.identity()?.group ?? user };
  if (!rt.adapter.meta(`${dir}/pubring.kbx`)) {
    delete rt.sys.gpg[home];
    if (!rt.adapter.meta(dir)) {
      rt.adapter.mkdirp(dir); rt.adapter.setMeta(dir, { ...own, mode: 0o700 });
      ctx.stderr.write(`gpg: directory '${dir}' created\n`);
    }
    rt.adapter.put(`${dir}/pubring.kbx`, ''); rt.adapter.setMeta(`${dir}/pubring.kbx`, { ...own, mode: 0o644 });
    ctx.stderr.write(`gpg: keybox '${dir}/pubring.kbx' created\n`);
  }
  if ((rt.adapter.meta(dir)?.mode ?? 0) & 0o077) ctx.stderr.write(`gpg: WARNING: unsafe permissions on homedir '${dir}'\n`);
  return { home, dir, keys: (rt.sys.gpg[home] ??= []) };
}

/* 鍵の束が変わったら、ファイルも書く（ls -l ~/.gnupg で見えるように）。trustdb が無ければ作る */
function save(rt: LinuxRuntime, ctx: Ctx, r: Ring): void {
  const own = { owner: rt.effectiveUser, group: rt.identity()?.group ?? rt.effectiveUser, mode: 0o600 };
  rt.adapter.put(`${r.dir}/pubring.kbx`, `\x00\x00\x00 \x01\x01\x00\x02KBXf${r.keys.map((k) => k.fpr).join('')}`);
  rt.adapter.setMeta(`${r.dir}/pubring.kbx`, { ...own, mode: 0o644 });
  if (!rt.adapter.meta(`${r.dir}/trustdb.gpg`)) {
    rt.adapter.put(`${r.dir}/trustdb.gpg`, '\x01gpg\x03\x03\x01\x05\x01'); rt.adapter.setMeta(`${r.dir}/trustdb.gpg`, own);
    ctx.stderr.write(`gpg: ${r.dir}/trustdb.gpg: trustdb created\n`);
  }
}

const find = (r: Ring, name: string, secret = false) => {
  const want = name.replace(/^0x/i, '').toLowerCase();
  return r.keys.find((k) => (!secret || k.secret !== undefined) && (k.uid.toLowerCase().includes(want) || [k.fpr, k.sub].some((f) => /^[0-9a-f]{8,40}$/.test(want) && f.toLowerCase().endsWith(want))));
};
const date = (rt: LinuxRuntime, t: number) => formatDate(t, rt.sys.timezone, '%F');
const validity = (k: GpgKey) => (k.trust === 'ultimate' ? 'ultimate' : k.trust === 'full' ? '  full  ' : 'unknown');

/* 見る人（gpg-agent）を起こす。ps に出る */
function agent(rt: LinuxRuntime): void {
  const cmd = '/usr/bin/gpg-agent --supervised';
  if (!rt.sys.procs.some((p) => p.command === cmd && p.user === rt.effectiveUser)) rt.sys.spawn({ user: rt.effectiveUser, command: cmd, rss: 2748, vsz: 83000 });
}

/* パスフレーズを聞く（pinentry の枠）。--pinentry-mode loopback --passphrase で渡したものがあれば、それを使う */
const box = (lines: string[]) => {
  const w = Math.max(...lines.map((l) => l.length)) + 2;
  return `┌${'─'.repeat(w)}┐\n${lines.map((l) => `│ ${l.padEnd(w - 2)} │`).join('\n')}\n└${'─'.repeat(w)}┘\n`;
};
interface Opts { passphrase?: string; batch: boolean; yes: boolean }
async function askPass(rt: LinuxRuntime, ctx: Ctx, o: Opts, lines: string[]): Promise<string | null> {
  if (o.passphrase !== undefined) return o.passphrase;
  if (!rt.isInteractive() || o.batch) return null;
  ctx.stdout.write(box(lines));
  return rt.readLine(ctx, 'Passphrase: ', false);
}

/* 秘密鍵を開ける。一度開けたら gpg-agent が覚えている。だめなら、gpg が出すエラーの理由 */
async function unlock(rt: LinuxRuntime, ctx: Ctx, o: Opts, k: GpgKey): Promise<string | null> {
  agent(rt);
  if (!k.secret || rt.sys.gpgCache.has(k.fpr)) return null;
  for (let i = 0; i < 3; i++) {
    const pass = await askPass(rt, ctx, o, [...(i ? [`Bad Passphrase (try ${i + 1} of 3)`, ''] : []), 'Please enter the passphrase to unlock the OpenPGP secret key:', `"${k.uid}"`, `255-bit EDDSA key, ID ${id(k.fpr)},`, `created ${date(rt, k.created)}.`]);
    if (pass === null) return o.passphrase === undefined && (!rt.isInteractive() || o.batch) ? 'Inappropriate ioctl for device' : 'Operation cancelled';
    if (seal(pass) === k.secret) { rt.sys.gpgCache.add(k.fpr); return null; }
    if (o.passphrase !== undefined) break;
  }
  return 'Bad passphrase';
}

function listing(rt: LinuxRuntime, r: Ring, keys: GpgKey[], secret: boolean, spacedFpr: boolean): string {
  if (!keys.length) return '';
  const exp = (k: GpgKey) => `[expires: ${date(rt, k.expires)}]`;
  return `${r.dir}/pubring.kbx\n${'-'.repeat(r.dir.length + 12)}\n` + keys.map((k) => `${secret ? 'sec' : 'pub'}   ed25519 ${date(rt, k.created)} [SC] ${exp(k)}\n      ${spacedFpr ? spaced(k.fpr) : k.fpr}\n`
    + `uid           [${validity(k)}] ${k.uid}\n${secret ? 'ssb' : 'sub'}   cv25519 ${date(rt, k.created)} [E] ${exp(k)}\n\n`).join('');
}

/* 鍵の組を作る */
async function generate(rt: LinuxRuntime, ctx: Ctx, o: Opts, uid: string, confirm: boolean): Promise<number> {
  const r = ring(rt, ctx);
  if (r.keys.some((k) => k.uid === uid && k.secret !== undefined) && !o.yes) return fail(ctx, 'gpg: key generation failed: Already exists', 2);
  if (confirm && rt.isInteractive() && !o.batch) {
    const a = await rt.readLine(ctx, `About to create a key for:\n    "${uid}"\n\nContinue? (Y/n) `, true);
    if (a === null || /^n/i.test(a)) return fail(ctx, 'gpg: Key generation canceled.', 2);
  }
  agent(rt);
  let pass = o.passphrase ?? null;
  if (pass === null && rt.isInteractive() && !o.batch) {
    pass = await askPass(rt, ctx, o, ['Please enter the passphrase to', 'protect your new key']);
    if (pass === null) return fail(ctx, 'gpg: agent_genkey failed: Operation cancelled\ngpg: key generation failed: Operation cancelled', 2);
    const again = await askPass(rt, ctx, o, ['Please re-enter this passphrase']);
    if (again !== pass) return fail(ctx, 'gpg: agent_genkey failed: Operation cancelled\ngpg: key generation failed: Operation cancelled', 2);
    if (!pass) ctx.stdout.write('\x1b[2m（パスフレーズが空です。本当は「空はおすすめしない」と言われます）\x1b[0m\n');
  }
  if (pass === null) return fail(ctx, 'gpg: agent_genkey failed: Inappropriate ioctl for device\ngpg: key generation failed: Inappropriate ioctl for device', 2);
  const now = clockNow();
  const k: GpgKey = { uid, fpr: hash(`${uid}:${now}:${Math.random()}`, 40), sub: hash(`sub:${uid}:${now}:${Math.random()}`, 40), created: now, expires: now + 1095 * DAY, secret: pass ? seal(pass) : '', trust: 'ultimate' };
  r.keys.push(k);
  rt.sys.gpgCache.add(k.fpr);
  out(ctx, 'We need to generate a lot of random bytes. It is a good idea to perform\nsome other action (type on the keyboard, move the mouse, utilize the\ndisks) during the prime generation; this gives the random number\ngenerator a better chance to gain enough entropy.\n');
  save(rt, ctx, r);
  /* 秘密鍵そのものは private-keys-v1.d に、失効証明書（なくしたときに「この鍵はもう使わない」と宣言する紙）は openpgp-revocs.d に */
  const own = { owner: rt.effectiveUser, group: rt.identity()?.group ?? rt.effectiveUser };
  for (const d of ['private-keys-v1.d', 'openpgp-revocs.d']) {
    if (rt.adapter.meta(`${r.dir}/${d}`)) continue;
    rt.adapter.mkdirp(`${r.dir}/${d}`); rt.adapter.setMeta(`${r.dir}/${d}`, { ...own, mode: 0o700 });
    ctx.stderr.write(`gpg: directory '${r.dir}/${d}' created\n`);
  }
  for (const g of [hash(`grip:${k.fpr}`, 40), hash(`grip:${k.sub}`, 40)]) {
    rt.adapter.put(`${r.dir}/private-keys-v1.d/${g}.key`, `Created: ${formatDate(now, 'UTC', '%Y%m%dT%H%M%S')}\nKey: (protected-private-key (ecc (curve Ed25519)(flags eddsa)(q #40${hash(g, 64)}#)(protected openpgp-s2k3-ocb-aes ...)))\n`);
    rt.adapter.setMeta(`${r.dir}/private-keys-v1.d/${g}.key`, { ...own, mode: 0o600 });
  }
  const rev = `${r.dir}/openpgp-revocs.d/${k.fpr}.rev`;
  rt.adapter.put(rev, `This is a revocation certificate for the OpenPGP key:\n\npub   ed25519 ${date(rt, now)} [SC] [expires: ${date(rt, k.expires)}]\n      ${k.fpr}\nuid          ${uid}\n\nA revocation certificate is a kind of "kill switch" to publicly\ndeclare that a key shall not anymore be used.  It is not possible\nto retract such a revocation certificate once it has been published.\n`);
  rt.adapter.setMeta(rev, { ...own, mode: 0o600 });
  ctx.stderr.write(`gpg: revocation certificate stored as '${rev}'\n`);
  out(ctx, `public and secret key created and signed.\n\npub   ed25519 ${date(rt, now)} [SC] [expires: ${date(rt, k.expires)}]\n      ${k.fpr}\nuid                      ${uid}\nsub   cv25519 ${date(rt, now)} [E] [expires: ${date(rt, k.expires)}]\n\n`);
  return 0;
}

/* 読む。無ければ gpg と同じ言い方で null */
function read(rt: LinuxRuntime, ctx: Ctx, file: string): Uint8Array | null {
  const abs = rt.resolvePath(file, ctx.cwd);
  try { return ctx.vfs.readFile(abs); } catch {
    ctx.stderr.write(`gpg: can't open '${file}': ${rt.adapter.meta(abs) ? 'Permission denied' : 'No such file or directory'}\n`);
    return null;
  }
}
const latin1 = (b: Uint8Array) => String.fromCharCode(...b);
const utf8 = (b: Uint8Array) => new TextDecoder().decode(b);

/* 書き出す。ファイルがあれば、上書きしてよいか聞く */
async function write(rt: LinuxRuntime, ctx: Ctx, o: Opts, dest: string | undefined, data: string | Uint8Array): Promise<string | null> {
  if (!dest || dest === '-') { ctx.stdout.write(typeof data === 'string' ? data : latin1(data)); return null; }
  const abs = rt.resolvePath(dest, ctx.cwd);
  if (rt.adapter.meta(abs) && !o.yes) {
    if (o.batch || !rt.isInteractive()) return `Sorry, we are in batchmode - can't get input`;
    const a = await rt.readLine(ctx, `File '${dest}' exists. Overwrite? (y/N) `, true);
    if (!/^y/i.test(a ?? '')) return 'canceled';
  }
  try { ctx.vfs.writeFile(abs, data); } catch { return `can't create '${dest}': Permission denied`; }
  return null;
}

/* 署名の中身: どの鍵で、いつ、どの本文に */
interface Sig { k: string; t: number; h: string }
const signBody = (text: string) => hash(`body:${text}`, 32);

async function sign(rt: LinuxRuntime, ctx: Ctx, o: Opts, p: ReturnType<typeof parse>, detach: boolean): Promise<number> {
  const r = ring(rt, ctx);
  const who = p.values.get('u') ?? p.values.get('local-user');
  const k = who ? find(r, who, true) : r.keys.find((x) => x.secret !== undefined);
  if (!k) return fail(ctx, who ? `gpg: skipped "${who}": No secret key\ngpg: signing failed: No secret key` : 'gpg: no default secret key: No secret key\ngpg: signing failed: No secret key', 2);
  const file = p.operands[0];
  const data = file ? read(rt, ctx, file) : new TextEncoder().encode((await ctx.stdin?.readAll()) ?? '');
  if (!data) return 2;
  const why = await unlock(rt, ctx, o, k);
  if (why) return fail(ctx, `gpg: signing failed: ${why}`, 2);
  const text = utf8(data);
  const body = text.endsWith('\n') || !text ? text : `${text}\n`;
  const sig: Sig = { k: k.fpr, t: clockNow(), h: signBody(body) };
  const armored = p.flags.has('a') || p.flags.has('armor');
  const dest = p.values.get('o') ?? p.values.get('output') ?? (file ? `${file}${detach && !armored ? '.sig' : '.asc'}` : undefined);
  const payload = SIG + b64(JSON.stringify(sig));
  const result = detach
    ? (armored ? armor('SIGNATURE', payload) : new Uint8Array([0x88, 0x75, 0x04, ...new TextEncoder().encode(payload)]))
    : `-----BEGIN PGP SIGNED MESSAGE-----\nHash: SHA512\n\n${body.replace(/^-/gm, '- -')}${armor('SIGNATURE', payload)}`;
  const err = await write(rt, ctx, o, dest, result);
  return err ? fail(ctx, `gpg: ${err}`, 2) : 0;
}

async function verify(rt: LinuxRuntime, ctx: Ctx, p: ReturnType<typeof parse>): Promise<number> {
  const r = ring(rt, ctx);
  const [sigFile, dataFile] = p.operands;
  const bad = 'gpg: no valid OpenPGP data found.\ngpg: the signature could not be verified.\nPlease remember that the signature file (.sig or .asc)\nshould be the first file given on the command line.';
  const raw = sigFile ? read(rt, ctx, sigFile) : new TextEncoder().encode((await ctx.stdin?.readAll()) ?? '');
  if (!raw) return 2;
  const text = raw[0] === 0x88 ? latin1(raw.subarray(3)) : utf8(raw);
  const sig = payloads(text, SIG).map((s) => { try { return JSON.parse(s) as Sig; } catch { return null; } })[0];
  if (!sig) return fail(ctx, bad, 2);
  let body: string;
  const clear = /^-----BEGIN PGP SIGNED MESSAGE-----\n(?:[^\n]+\n)*\n([\s\S]*?)^-----BEGIN PGP SIGNATURE-----/m.exec(text);
  if (clear) body = clear[1].replace(/^- /gm, '');
  else {
    /* 切り離した署名（.sig・.asc）。本文のファイルは、うしろに書くか、署名の名前から .sig を取ったもの */
    const df = dataFile ?? sigFile?.replace(/\.(sig|asc)$/, '');
    if (!df || df === sigFile) return fail(ctx, 'gpg: no signed data\ngpg: can\'t hash datafile: No data', 2);
    const d = read(rt, ctx, df);
    if (!d) return fail(ctx, 'gpg: can\'t hash datafile: No such file or directory', 2);
    const t = utf8(d);
    body = t.endsWith('\n') || !t ? t : `${t}\n`;
  }
  const k = r.keys.find((x) => x.fpr === sig.k);
  ctx.stderr.write(`gpg: Signature made ${formatDate(sig.t, rt.sys.timezone, '%a %b %e %H:%M:%S %Y %Z').replace(/  /, ' ')}\ngpg:                using EDDSA key ${sig.k}\n`);
  if (!k) return fail(ctx, `gpg: Can't check signature: No public key`, 2);
  if (signBody(body) !== sig.h) return fail(ctx, `gpg: BAD signature from "${k.uid}" [${validity(k).trim()}]`, 1);
  ctx.stderr.write(`gpg: Good signature from "${k.uid}" [${validity(k).trim()}]\n`);
  if (k.trust === 'unknown') ctx.stderr.write(`gpg: WARNING: This key is not certified with a trusted signature!\ngpg:          There is no indication that the signature belongs to the owner.\nPrimary key fingerprint: ${spaced(k.fpr)}\n`);
  return 0;
}

async function encrypt(rt: LinuxRuntime, ctx: Ctx, o: Opts, p: ReturnType<typeof parse>, always: boolean): Promise<number> {
  const r = ring(rt, ctx);
  const file = p.operands[0];
  const where = file ?? '[stdin]';
  const names = ctx.args.flatMap((a, i) => (a === '-r' || a === '--recipient' ? [ctx.args[i + 1]] : /^-[a-z]*r$/.test(a) && !a.startsWith('--') ? [ctx.args[i + 1]] : a.startsWith('--recipient=') ? [a.slice(12)] : [])).filter(Boolean);
  if (!names.length) return fail(ctx, `gpg: no valid addressees\ngpg: ${where}: encryption failed: No user ID`, 2);
  const to: GpgKey[] = [];
  for (const n of names) {
    const k = find(r, n);
    if (!k) return fail(ctx, `gpg: ${n}: skipped: No public key\ngpg: ${where}: encryption failed: No public key`, 2);
    /* 本人のものか確かめていない鍵（自分で署名していない、取り込んだだけの鍵）は、使ってよいか聞く */
    if (k.trust === 'unknown' && !always) {
      ctx.stderr.write(`gpg: ${id(k.fpr)}: There is no assurance this key belongs to the named user\n`);
      if (o.batch || !rt.isInteractive()) return fail(ctx, `gpg: ${where}: encryption failed: Unusable public key`, 2);
      const a = await rt.readLine(ctx, `\nsub  cv25519/${id(k.sub)} ${date(rt, k.created)} ${k.uid}\n Primary key fingerprint: ${spaced(k.fpr)}\n      Subkey fingerprint: ${spaced(k.sub)}\n\nIt is NOT certain that the key belongs to the person named\nin the user ID.  If you *really* know what you are doing,\nyou may answer the next question with yes.\n\nUse this key anyway? (y/N) `, true);
      if (!/^y/i.test(a ?? '')) return fail(ctx, `gpg: ${where}: encryption failed: Unusable public key`, 2);
    }
    to.push(k);
  }
  const data = file ? read(rt, ctx, file) : new TextEncoder().encode((await ctx.stdin?.readAll()) ?? '');
  if (!data) return 2;
  /* 宛先の鍵で混ぜる（その鍵の秘密鍵を持っている人しか戻せない、ことにする） */
  const mix = latin1(data.map((b, i) => b ^ parseInt(to[0].sub.slice((i % 20) * 2, (i % 20) * 2 + 2), 16)));
  const payload = MSG + b64(JSON.stringify({ k: to.map((k) => id(k.sub)), d: btoa(mix) }));
  const armored = p.flags.has('a') || p.flags.has('armor');
  const dest = p.values.get('o') ?? p.values.get('output') ?? (file ? `${file}${armored ? '.asc' : '.gpg'}` : undefined);
  const err = await write(rt, ctx, o, dest, armored ? armor('MESSAGE', payload) : new Uint8Array([0x84, 0x5e, 0x03, ...new TextEncoder().encode(payload)]));
  return err ? fail(ctx, `gpg: ${err}`, 2) : 0;
}

async function decrypt(rt: LinuxRuntime, ctx: Ctx, o: Opts, p: ReturnType<typeof parse>): Promise<number> {
  const r = ring(rt, ctx);
  const file = p.operands[0];
  const raw = file ? read(rt, ctx, file) : new TextEncoder().encode((await ctx.stdin?.readAll()) ?? '');
  if (!raw) return 2;
  const text = raw[0] === 0x84 ? latin1(raw.subarray(3)) : utf8(raw);
  const msg = payloads(text, MSG).map((s) => { try { return JSON.parse(s) as { k: string[]; d: string }; } catch { return null; } })[0];
  if (!msg) return fail(ctx, 'gpg: no valid OpenPGP data found.\ngpg: decrypt_message failed: Unknown system error', 2);
  const k = r.keys.find((x) => x.secret !== undefined && msg.k.includes(id(x.sub)));
  if (!k) return fail(ctx, `${msg.k.map((x) => `gpg: encrypted with cv25519 key, ID ${x}`).join('\n')}\ngpg: decryption failed: No secret key`, 2);
  const why = await unlock(rt, ctx, o, k);
  if (why) return fail(ctx, `gpg: public key decryption failed: ${why}\ngpg: decryption failed: No secret key`, 2);
  ctx.stderr.write(`gpg: encrypted with cv25519 key, ID ${id(k.sub)}, created ${date(rt, k.created)}\n      "${k.uid}"\n`);
  const mixed = Uint8Array.from(atob(msg.d), (c) => c.charCodeAt(0));
  const plain = mixed.map((b, i) => b ^ parseInt(k.sub.slice((i % 20) * 2, (i % 20) * 2 + 2), 16));
  const dest = p.values.get('o') ?? p.values.get('output');
  const err = await write(rt, ctx, o, dest, dest ? plain : utf8(plain));
  return err ? fail(ctx, `gpg: ${err}`, 2) : 0;
}

function exportKeys(rt: LinuxRuntime, ctx: Ctx, p: ReturnType<typeof parse>): number {
  const r = ring(rt, ctx);
  const keys = p.operands.length ? p.operands.map((n) => find(r, n)).filter((k): k is GpgKey => !!k) : r.keys;
  if (!keys.length) return fail(ctx, 'gpg: WARNING: nothing exported', 0);
  /* 書き出すのは公開鍵だけ（秘密鍵の印と信用の度合いは入れない） */
  const payload = KEY + b64(JSON.stringify(keys.map((k) => ({ uid: k.uid, fpr: k.fpr, sub: k.sub, created: k.created, expires: k.expires }))));
  if (p.flags.has('a') || p.flags.has('armor')) return out(ctx, armor('PUBLIC KEY BLOCK', payload)), 0;
  return out(ctx, `\x98\x33\x04${payload}`), 0;
}

function importKeys(rt: LinuxRuntime, ctx: Ctx, p: ReturnType<typeof parse>, stdin: string | null): number {
  const r = ring(rt, ctx);
  const texts = p.operands.length ? p.operands.map((f) => read(rt, ctx, f)).filter((b): b is Uint8Array => !!b).map(latin1) : [stdin ?? ''];
  const found = texts.flatMap((t) => payloads(t, KEY)).flatMap((s) => { try { return JSON.parse(s) as GpgKey[]; } catch { return []; } }).filter((k): k is GpgKey => !!k && typeof k.fpr === 'string');
  if (!found.length) return fail(ctx, 'gpg: no valid OpenPGP data found.\ngpg: Total number processed: 0', 2);
  let imported = 0, unchanged = 0;
  for (const k of found) {
    if (r.keys.some((x) => x.fpr === k.fpr)) { unchanged++; ctx.stderr.write(`gpg: key ${id(k.fpr)}: "${k.uid}" not changed\n`); continue; }
    r.keys.push({ uid: k.uid, fpr: k.fpr, sub: k.sub, created: k.created, expires: k.expires, trust: 'unknown' });
    imported++;
    ctx.stderr.write(`gpg: key ${id(k.fpr)}: public key "${k.uid}" imported\n`);
  }
  save(rt, ctx, r);
  ctx.stderr.write(`gpg: Total number processed: ${found.length}\n${imported ? `gpg:               imported: ${imported}\n` : ''}${unchanged ? `gpg:              unchanged: ${unchanged}\n` : ''}`);
  return 0;
}

/* --lsign-key / --sign-key: 相手の鍵が本人のものだと確かめたので、自分の鍵で署名する（信用できる鍵になる） */
async function certify(rt: LinuxRuntime, ctx: Ctx, o: Opts, name: string | undefined): Promise<number> {
  const r = ring(rt, ctx);
  const k = name ? find(r, name) : undefined;
  if (!k) return fail(ctx, `gpg: key "${name ?? ''}" not found: No public key`, 2);
  const me = r.keys.find((x) => x.secret !== undefined);
  if (!me) return fail(ctx, 'gpg: no default secret key: No secret key\ngpg: signing failed: No secret key', 2);
  if (k.trust !== 'unknown') return fail(ctx, `"${k.uid}" was already signed by key ${id(me.fpr)}\nNothing to sign with key ${id(me.fpr)}\n\nKey not changed so no update needed.`, 0);
  out(ctx, `\npub  ed25519/${id(k.fpr)}\n     created: ${date(rt, k.created)}  expires: ${date(rt, k.expires)}  usage: SC\n     trust: unknown       validity: unknown\n Primary key fingerprint: ${spaced(k.fpr)}\n\n     ${k.uid}\n\n`);
  if (!o.yes) {
    if (o.batch || !rt.isInteractive()) return fail(ctx, 'gpg: Sorry, we are in batchmode - can\'t get input', 2);
    const a = await rt.readLine(ctx, 'Really sign? (y/N) ', true);
    if (!/^y/i.test(a ?? '')) return 0;
  }
  const why = await unlock(rt, ctx, o, me);
  if (why) return fail(ctx, `gpg: signing failed: ${why}`, 2);
  k.trust = 'full';
  save(rt, ctx, r);
  return 0;
}

async function gpg(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['r', 'recipient', 'o', 'output', 'u', 'local-user', 'passphrase', 'pinentry-mode', 'trust-model', 'default-key']);
  const has = (...names: string[]) => names.some((n) => p.flags.has(n));
  const o: Opts = {
    passphrase: p.values.get('pinentry-mode') === 'loopback' ? p.values.get('passphrase') : undefined,
    batch: has('batch'), yes: has('yes'),
  };
  if (has('version')) return out(ctx, `gpg (GnuPG) 2.4.4\nlibgcrypt 1.10.3\nCopyright (C) 2024 g10 Code GmbH\nLicense GNU GPL-3.0-or-later <https://gnu.org/licenses/gpl.html>\n\nHome: ${rt.userInfo(rt.effectiveUser)?.home ?? '/root'}/.gnupg\nSupported algorithms:\nPubkey: RSA, ELG, DSA, ECDH, ECDSA, EDDSA\nCipher: IDEA, 3DES, CAST5, BLOWFISH, AES, AES192, AES256, TWOFISH,\n        CAMELLIA128, CAMELLIA192, CAMELLIA256\nHash: SHA1, RIPEMD160, SHA256, SHA384, SHA512, SHA224\nCompression: Uncompressed, ZIP, ZLIB, BZIP2\n`), 0;
  if (has('quick-generate-key', 'quick-gen-key')) {
    const uid = p.operands[0];
    if (!uid) return fail(ctx, 'usage: gpg [options] --quick-generate-key USER-ID [ALGO [USAGE [EXPIRE]]]', 2);
    return generate(rt, ctx, o, uid, true);
  }
  if (has('gen-key', 'generate-key', 'full-generate-key', 'full-gen-key')) {
    if (o.batch || !rt.isInteractive()) return fail(ctx, 'gpg: Sorry, we are in batchmode - can\'t get input', 2);
    if (has('full-generate-key', 'full-gen-key')) ctx.stdout.write('\x1b[2m[学習環境] 鍵の種類・長さ・有効期限の質問は省略して、決まりの ed25519・3年で作ります\x1b[0m\n');
    out(ctx, 'gpg (GnuPG) 2.4.4; Copyright (C) 2024 g10 Code GmbH\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\n'
      + `${has('gen-key', 'generate-key') ? 'Note: Use "gpg --full-generate-key" for a full featured key generation dialog.\n\n' : ''}GnuPG needs to construct a user ID to identify your key.\n\n`);
    let name = '', mail = '';
    for (;;) {
      name = (await rt.readLine(ctx, 'Real name: ', true))?.trim() ?? '';
      if (name.length >= 5 || !name) break;
      out(ctx, 'Name must be at least 5 characters long\n');
    }
    mail = (await rt.readLine(ctx, 'Email address: ', true))?.trim() ?? '';
    const uid = [name, mail && `<${mail}>`].filter(Boolean).join(' ');
    if (!uid) return fail(ctx, 'gpg: Key generation canceled.', 2);
    const a = await rt.readLine(ctx, `You selected this USER-ID:\n    "${uid}"\n\nChange (N)ame, (E)mail, or (O)kay/(Q)uit? `, true);
    if (!/^o/i.test(a ?? '')) return fail(ctx, 'gpg: Key generation canceled.', 2);
    return generate(rt, ctx, o, uid, false);
  }
  if (has('k', 'list-keys', 'list-public-keys', 'fingerprint', 'K', 'list-secret-keys')) {
    const r = ring(rt, ctx);
    const secret = has('K', 'list-secret-keys');
    const keys = (p.operands.length ? p.operands.map((n) => find(r, n, secret)).filter((k): k is GpgKey => !!k) : r.keys.filter((k) => !secret || k.secret !== undefined));
    if (p.operands.length && !keys.length) return fail(ctx, `gpg: error reading key: No ${secret ? 'secret' : 'public'} key`, 2);
    /* 鍵を作った・取り込んだあと、はじめて見るときは、信用の表（trustdb）を点検する */
    if (!rt.sys.gpgChecked.has(r.home) && r.keys.some((k) => k.trust === 'ultimate')) {
      rt.sys.gpgChecked.add(r.home);
      const u = r.keys.filter((k) => k.trust === 'ultimate').length, f = r.keys.filter((k) => k.trust === 'full').length;
      ctx.stderr.write(`gpg: checking the trustdb\ngpg: marginals needed: 3  completes needed: 1  trust model: pgp\ngpg: depth: 0  valid:   ${u}  signed:   ${f}  trust: 0-, 0q, 0n, 0m, 0f, ${u}u\ngpg: next trustdb check due at ${date(rt, Math.min(...r.keys.filter((k) => k.trust === 'ultimate').map((k) => k.expires)))}\n`);
    }
    return out(ctx, listing(rt, r, keys, secret, has('fingerprint'))), 0;
  }
  if (has('export')) return exportKeys(rt, ctx, p);
  if (has('import')) return importKeys(rt, ctx, p, p.operands.length ? null : (await ctx.stdin?.readAll()) ?? '');
  if (has('lsign-key', 'sign-key')) return certify(rt, ctx, o, p.operands[0]);
  if (has('verify')) return verify(rt, ctx, p);
  if (has('clearsign', 'clear-sign')) return sign(rt, ctx, o, p, false);
  if (has('b', 'detach-sign')) return sign(rt, ctx, o, p, true);
  if (has('e', 'encrypt')) return encrypt(rt, ctx, o, p, p.values.get('trust-model') === 'always');
  if (has('d', 'decrypt')) return decrypt(rt, ctx, o, p);
  if (has('s', 'sign', 'c', 'symmetric', 'edit-key', 'delete-keys', 'delete-key', 'delete-secret-keys', 'gen-revoke', 'generate-revocation', 'send-keys', 'recv-keys', 'search-keys')) {
    return fail(ctx, '\x1b[2m[学習環境] この gpg で使えるのは --gen-key・--quick-generate-key・-k・-K・--fingerprint・--export・--import・--lsign-key・--clearsign・-b・--verify・-e・-d です\x1b[0m', 2);
  }
  /* 何も指定しなければ、ファイルの中身を見て、署名なら確かめ、暗号なら戻す */
  if (p.operands[0]) {
    const raw = read(rt, ctx, p.operands[0]);
    if (!raw) return 2;
    const t = raw[0] === 0x84 ? 'MSG' : utf8(raw);
    return t === 'MSG' || t.includes('BEGIN PGP MESSAGE') ? decrypt(rt, ctx, o, p) : verify(rt, ctx, p);
  }
  return fail(ctx, 'gpg: WARNING: no command supplied.  Trying to guess what you mean ...\ngpg: Go ahead and type your message ...', 2);
}

export function registerGpg(rt: LinuxRuntime): void {
  rt.adapter.define('gpg', (ctx) => gpg(rt, ctx));
  /* gpgconf --kill gpg-agent: gpg-agent を止める（覚えていたパスフレーズも忘れる） */
  rt.adapter.define('gpgconf', async (ctx) => {
    if (ctx.args[0] !== '--kill') return fail(ctx, '\x1b[2m[学習環境] gpgconf は --kill gpg-agent だけ使えます\x1b[0m');
    rt.sys.gpgCache.clear();
    for (const pr of rt.sys.procs.filter((x) => x.command.startsWith('/usr/bin/gpg-agent') && x.user === rt.effectiveUser)) rt.sys.remove(pr.pid);
    return 0;
  });
}
