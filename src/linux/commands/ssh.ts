/* ssh（第51・72・73回）: ssh / scp / ssh-copy-id / ssh-keygen / ssh-agent / ssh-add / sshd -t -T と、/etc/ssh・~/.ssh/config の設定
   ------------------------------------------------------------------
   入れる相手は、この仮想Linux自身（localhost・自分のホスト名・自分の IP）だけ。本物と同じ順に確かめる:
     sshd が動いているか → known_hosts（初めてなら yes/no を聞く）→ 公開鍵（authorized_keys と、StrictModes のパーミッション）
     → だめならパスワード（PasswordAuthentication yes のときだけ）。root は PermitRootLogin に従う。
   設定は sshd が起動・reload したときに読んだもの（rt.sys.sshd）を使う。
   ponytail: パスワードの中身は確かめない。ほかのサーバーへはつながらない（本物と同じエラーを出す） */
import { now as clockNow } from '../clock';
import type { LinuxRuntime } from '../runtime';
import { formatDate } from '../sys';
import { liveForwards, local, resolve } from './net';
import { readLine } from './script';
import { portOwner } from './systemd';
import { fail, out, parse, type Ctx } from './util';

/* このサーバーの鍵（ホスト鍵）。指紋は、公開鍵の先頭の決まった部分を除いた残り（ssh-keygen -l と同じ作り方） */
const FP = 'q7m2PzLabH0stK3yF1ngerpr1nt0fThisServer8AbQ';
const HOST_KEY = `AAAAC3NzaC1lZDI1NTE5AAAAI${FP}`;
const HOST_FP = `SHA256:${FP}`;
const fingerprint = (pub: string) => `SHA256:${(pub.split(/\s+/)[1] ?? '').slice(25, 68)}`;

/* 秘密鍵のファイル。パスフレーズを付けると、中身は aes256-ctr と bcrypt で暗号化される（2行目の先頭でわかる）。
   ponytail: 本当には暗号化しない。パスフレーズが合っているかを確かめる印（ハッシュ）を入れておくだけ */
const PLAIN = 'b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQ';
const LOCKED = 'b3BlbnNzaC1rZXktdjEAAAAACmFlczI1Ni1jdHIAAAAGYmNyeXB0AAAAGAAAABA';
const seal = (pass: string) => {
  let h = 2166136261;
  for (const c of pass) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  return btoa(h.toString(36)).replace(/=/g, '').padEnd(12, 'A').slice(0, 12);
};
const privateKey = (blob: string, pass: string) => `-----BEGIN OPENSSH PRIVATE KEY-----\n${pass ? LOCKED + seal(pass) : PLAIN}${blob}\n-----END OPENSSH PRIVATE KEY-----\n`;
const keyBody = (text: string) => text.split('\n')[1] ?? '';
const locked = (text: string) => keyBody(text).startsWith(LOCKED);
const opens = (text: string, pass: string) => !locked(text) || keyBody(text).startsWith(LOCKED + seal(pass));
const blobOf = (text: string) => keyBody(text).slice(locked(text) ? LOCKED.length + 12 : PLAIN.length);

/* 画面に出さずに1行読む（パスフレーズ）。パイプから来たらそれを読む（ponytail: 本物の ssh-add は端末からしか読まない） */
async function secret(rt: LinuxRuntime, ctx: Ctx, prompt: string): Promise<string | null> {
  const stdin = ctx.stdin as unknown as { read?: () => Promise<string | null> } | undefined;
  if (stdin && typeof stdin.read === 'function') return (await readLine(stdin as { read(): Promise<string | null> }))?.replace(/\n$/, '') ?? null;
  return rt.readLine(ctx, prompt, false);
}

/* パスフレーズを3回まで聞く。空で Enter したら、その鍵はあきらめる（null） */
async function unlock(rt: LinuxRuntime, ctx: Ctx, text: string, prompt: string, again = prompt): Promise<boolean | null> {
  for (let i = 0; i < 3; i++) {
    const pass = await secret(rt, ctx, i ? again : prompt);
    if (!pass) return null;
    if (opens(text, pass)) return true;
  }
  return false;
}

/* ssh-agent: 鍵を開けたまま預かっておくプロセス。どの agent に話すかは、環境変数 SSH_AUTH_SOCK で決まる */
function agentOf(rt: LinuxRuntime, ctx: Ctx) {
  const sock = ctx.env.SSH_AUTH_SOCK;
  return rt.sys.agents.find((a) => a.sock === sock && rt.sys.procs.some((p) => p.pid === a.pid));
}

const SSHD_CONFIG = `
# This is the sshd server system-wide configuration file.  See
# sshd_config(5) for more information.

# The strategy used for options in the default sshd_config shipped with
# OpenSSH is to specify options with their default value where
# possible, but leave them commented.  Uncommented options override the
# default value.

Include /etc/ssh/sshd_config.d/*.conf

#Port 22
#AddressFamily any
#ListenAddress 0.0.0.0
#ListenAddress ::

# Logging
#SyslogFacility AUTH
#LogLevel INFO

# Authentication:

#LoginGraceTime 2m
#PermitRootLogin prohibit-password
#StrictModes yes
#MaxAuthTries 6
#MaxSessions 10

#PubkeyAuthentication yes

# Expect .ssh/authorized_keys2 to be disregarded by default in future.
#AuthorizedKeysFile	.ssh/authorized_keys .ssh/authorized_keys2

# To disable tunneled clear text passwords, change to no here!
#PasswordAuthentication yes
#PermitEmptyPasswords no

# Change to yes to enable challenge-response passwords (beware issues with
# some PAM modules and threads)
KbdInteractiveAuthentication no

UsePAM yes

X11Forwarding yes
PrintMotd no

# Allow client to pass locale environment variables
AcceptEnv LANG LC_*

# override default of no subsystems
Subsystem	sftp	/usr/lib/openssh/sftp-server
`.slice(1);

const DEFAULTS: Record<string, string> = {
  port: '22', permitrootlogin: 'prohibit-password', pubkeyauthentication: 'yes', passwordauthentication: 'yes',
  permitemptypasswords: 'no', strictmodes: 'yes', maxauthtries: '6', x11forwarding: 'no', usepam: 'no',
  kbdinteractiveauthentication: 'yes', printmotd: 'yes', authorizedkeysfile: '.ssh/authorized_keys .ssh/authorized_keys2',
};
const KNOWN = new Set([...Object.keys(DEFAULTS), 'include', 'addressfamily', 'listenaddress', 'syslogfacility', 'loglevel', 'logingracetime',
  'maxsessions', 'acceptenv', 'subsystem', 'allowusers', 'denyusers', 'allowgroups', 'denygroups', 'clientaliveinterval', 'clientalivecountmax', 'banner', 'match']);
const YESNO = ['passwordauthentication', 'pubkeyauthentication', 'permitemptypasswords', 'strictmodes', 'x11forwarding', 'usepam', 'kbdinteractiveauthentication', 'printmotd'];

/* sshd_config（と Include した sshd_config.d/*.conf）を読む。同じ項目は、最初に書いたものが勝つ（sshd と同じ） */
function parseSshd(rt: LinuxRuntime): { conf: Record<string, string>; errors: string[] } {
  const conf: Record<string, string> = {};
  const errors: string[] = [];
  const read = (path: string) => {
    const text = rt.adapter.peek(path);
    if (text === null) return;
    text.split('\n').forEach((raw, i) => {
      const line = raw.replace(/#.*/, '').trim();
      if (!line) return;
      const [k, ...v] = line.split(/\s+/);
      const key = k.toLowerCase();
      const val = v.join(' ');
      if (!KNOWN.has(key)) { errors.push(`${path}: line ${i + 1}: Bad configuration option: ${k}`); return; }
      if (YESNO.includes(key) && !['yes', 'no'].includes(val.toLowerCase())) { errors.push(`${path} line ${i + 1}: unsupported option "${val}".`); return; }
      if (key === 'permitrootlogin' && !['yes', 'no', 'prohibit-password', 'without-password', 'forced-commands-only'].includes(val)) { errors.push(`${path} line ${i + 1}: unsupported option "${val}".`); return; }
      if (key === 'include') {
        const dir = val.replace(/\/\*\.conf$/, '');
        for (const e of rt.adapter.entries(dir).filter((x) => x.name.endsWith('.conf')).sort((a, b) => a.name.localeCompare(b.name))) read(`${dir}/${e.name}`);
        return;
      }
      if (!(key in conf)) conf[key] = key === 'permitrootlogin' ? val : val.toLowerCase() === 'yes' || val.toLowerCase() === 'no' ? val.toLowerCase() : val;
    });
  };
  read('/etc/ssh/sshd_config');
  return { conf: { ...DEFAULTS, ...conf }, errors };
}

/* sshd が起動・reload したとき。書き間違いがあれば、読まずにエラーの文を返す（前の設定のまま動き続ける） */
export function sshdReload(rt: LinuxRuntime): string | null {
  const { conf, errors } = parseSshd(rt);
  if (errors.length) return `${errors.join('\n')}\n/etc/ssh/sshd_config: terminating, ${errors.length} bad configuration options`;
  rt.sys.sshd = conf;
  return null;
}

export function bootSsh(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.put('/etc/ssh/sshd_config', SSHD_CONFIG);
  a.mkdirp('/etc/ssh/sshd_config.d');
  a.put('/etc/ssh/ssh_config', '# This is the ssh client system-wide configuration file.  See\n# ssh_config(5) for more information.\n\nInclude /etc/ssh/ssh_config.d/*.conf\n\nHost *\n    SendEnv LANG LC_*\n    HashKnownHosts yes\n    GSSAPIAuthentication yes\n');
  a.put('/etc/ssh/ssh_host_ed25519_key', '-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW\n-----END OPENSSH PRIVATE KEY-----\n');
  a.setMeta('/etc/ssh/ssh_host_ed25519_key', { mode: 0o600 });
  a.put('/etc/ssh/ssh_host_ed25519_key.pub', `ssh-ed25519 ${HOST_KEY} root@${rt.hostname}\n`);
  /* 本物と同じく、RSA と ECDSA のホスト鍵もある（ssh が使うのは ED25519） */
  for (const [kind, pub] of [['rsa', 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABgQDLabRsaHostKey'], ['ecdsa', 'ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYLabEcdsaHostKey']]) {
    a.put(`/etc/ssh/ssh_host_${kind}_key`, `-----BEGIN OPENSSH PRIVATE KEY-----\n${PLAIN}AAAAAAAAAABAAAB${kind}\n-----END OPENSSH PRIVATE KEY-----\n`);
    a.setMeta(`/etc/ssh/ssh_host_${kind}_key`, { mode: 0o600 });
    a.put(`/etc/ssh/ssh_host_${kind}_key.pub`, `${pub} root@${rt.hostname}\n`);
  }
  sshdReload(rt);
}

/* ---- つなぐ ---- */
interface Target { user: string; host: string; ip: string }

function parseArgs(args: string[]): { opts: Record<string, string>; flags: Set<string>; rest: string[] } {
  const opts: Record<string, string> = {}, flags = new Set<string>(), rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (rest.length) { rest.push(a); continue; }
    if (a === '-o') { const [k, v] = (args[++i] ?? '').split('='); opts[k.toLowerCase()] = v ?? ''; continue; }
    if (/^-[a-zA-Z]+$/.test(a)) {
      for (let j = 1; j < a.length; j++) {
        if ('piPlFLDRE'.includes(a[j])) { opts[a[j]] = a.slice(j + 1) || (args[++i] ?? ''); break; }
        flags.add(a[j]);
      }
      continue;
    }
    rest.push(a);
  }
  return { opts, flags, rest };
}

/* つながるところまで。だめなら、ssh が出すエラーの文 */
function connect(rt: LinuxRuntime, spec: string, port: number): Target | string {
  const [u, h] = spec.includes('@') ? spec.split('@') : [rt.effectiveUser, spec];
  const ip = resolve(rt, h) ?? (h === rt.hostname ? '127.0.1.1' : null);
  if (!ip) return `ssh: Could not resolve hostname ${h}: Temporary failure in name resolution`;
  const mine = local(rt, ip) || ip === '127.0.1.1';
  if (!mine) {
    if (!rt.sys.linkUp) return `ssh: connect to host ${h} port ${port}: Network is unreachable`;
    if (ip.startsWith('192.168.1.')) return `ssh: connect to host ${h} port ${port}: ${ip === rt.sys.gateway ? 'Connection refused' : 'No route to host'}`;
    return `ssh: connect to host ${h} port ${port}: Connection timed out`;
  }
  const sshd = rt.sys.services.get(rt.sys.distro === 'rhel' ? 'sshd' : 'ssh')?.active === 'active';
  if (!sshd || String(port) !== (rt.sys.sshd.port ?? '22')) return `ssh: connect to host ${h} port ${port}: Connection refused`;
  return { user: u, host: h, ip };
}

/* known_hosts。初めての相手なら、本当に合っているか聞く */
async function knownHost(rt: LinuxRuntime, ctx: Ctx, t: Target, strict: string | undefined): Promise<boolean> {
  const me = rt.userInfo(rt.effectiveUser);
  const dir = `${me?.home ?? '/root'}/.ssh`, file = `${dir}/known_hosts`;
  const names = t.host === t.ip ? t.host : `${t.host}`;
  const lines = (rt.adapter.peek(file) ?? '').split('\n');
  const at = lines.findIndex((l) => l.split(/\s+/)[0]?.split(',').includes(names));
  if (at >= 0) {
    if (lines[at].split(/\s+/)[2] === HOST_KEY) return true;
    /* 覚えている鍵と違う。偽物（なりすまし）かもしれないので、つながない */
    ctx.stderr.write(`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n`
      + `IT IS POSSIBLE THAT SOMEONE IS DOING SOMETHING NASTY!\nSomeone could be eavesdropping on you right now (man-in-the-middle attack)!\nIt is also possible that a host key has just been changed.\n`
      + `The fingerprint for the ED25519 key sent by the remote host is\n${HOST_FP}.\nPlease contact your system administrator.\nAdd correct host key in ${file} to get rid of this message.\n`
      + `Offending ED25519 key in ${file}:${at + 1}\n  remove with:\n  ssh-keygen -f '${file}' -R '${names}'\nHost key for ${names} has changed and you have requested strict checking.\nHost key verification failed.\n`);
    return false;
  }
  let ok = strict === 'no' || strict === 'accept-new';
  if (!ok) {
    ctx.stderr.write(`The authenticity of host '${t.host} (${t.ip})' can't be established.\nED25519 key fingerprint is ${HOST_FP}.\nThis key is not known by any other names.\n`);
    const prompt = 'Are you sure you want to continue connecting (yes/no/[fingerprint])? ';
    const a = rt.isInteractive() ? await rt.readLine(ctx, prompt, true) : (ctx.stderr.write(prompt + '\n'), null);
    ok = a?.trim() === 'yes' || a?.trim() === HOST_FP;
    if (!ok) { ctx.stderr.write('Host key verification failed.\n'); return false; }
  }
  try {
    if (!rt.adapter.meta(dir)) { ctx.vfs.mkdir(dir, { recursive: true }); rt.adapter.setMeta(dir, { mode: 0o700 }); }
    ctx.vfs.appendFile(file, `${names} ssh-ed25519 ${HOST_KEY}\n`);
  } catch { /* 書けなくてもつなぐ（本物も警告だけ） */ }
  ctx.stderr.write(`Warning: Permanently added '${names}' (ED25519) to the list of known hosts.\n`);
  return true;
}

/* 公開鍵で入れるか。StrictModes: 相手のホーム・.ssh・authorized_keys が、ほかの人に書き換えられるなら使わない。
   ssh-agent が預かっている鍵は、そのまま使う。預かっていないパスフレーズ付きの鍵は、パスフレーズを聞く */
async function keyAuth(rt: LinuxRuntime, ctx: Ctx, t: Target, identity?: string): Promise<{ ok: boolean; key?: string }> {
  const conf = rt.sys.sshd;
  if (conf.pubkeyauthentication === 'no') return { ok: false };
  const me = rt.userInfo(rt.effectiveUser);
  const agent = agentOf(rt, ctx);
  const files = identity ? [rt.resolvePath(identity, ctx.cwd)] : ['id_ed25519', 'id_ecdsa', 'id_rsa'].map((n) => `${me?.home ?? '/root'}/.ssh/${n}`);
  const candidates = [...new Set([...(agent?.keys.map((k) => k.file) ?? []), ...files])];
  const target = rt.userInfo(t.user);
  if (!target) return { ok: false };
  const home = target.home, sshDir = `${home}/.ssh`, auth = `${sshDir}/authorized_keys`;
  const loose = (p: string) => { const m = rt.adapter.meta(p); return !m || m.owner !== t.user && m.owner !== 'root' || (m.mode & 0o022) !== 0; };
  const listed = (rt.adapter.peek(auth) ?? '').split('\n').map((l) => l.split(/\s+/).slice(0, 2).join(' ')).filter(Boolean);
  for (const key of candidates) {
    const held = agent?.keys.find((k) => k.file === key);
    const m = rt.adapter.meta(key);
    if (!m && !held) continue;
    if (!held && m && m.mode & 0o077) {
      ctx.stderr.write(`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions 0${m.mode.toString(8)} for '${key}' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\nLoad key "${key}": bad permissions\n`);
      continue;
    }
    const pub = (held?.pub ?? rt.adapter.peek(`${key}.pub`) ?? '').split(/\s+/).slice(0, 2).join(' ');
    if (!pub || !listed.includes(pub)) continue;
    if (conf.strictmodes !== 'no' && [home, sshDir, auth].some(loose)) {
      sshdLog(rt, `Authentication refused: bad ownership or modes for ${[home, sshDir, auth].find(loose)}`);
      continue;
    }
    const text = rt.adapter.peek(key) ?? '';
    if (!held && locked(text) && !(rt.isInteractive() && await unlock(rt, ctx, text, `Enter passphrase for key '${key}': `))) continue;
    return { ok: true, key };
  }
  return { ok: false };
}

/* sshd のログ。auth.log にも journalctl -u ssh にも出る */
function sshdLog(rt: LinuxRuntime, msg: string): void {
  const p = rt.sys.procs.find((x) => x.unit === 'ssh' || x.unit === 'sshd');
  rt.log('sshd', msg, { pid: p?.pid ?? 4, unit: `${p?.unit ?? 'ssh'}.service`, auth: true });
}

/* 入れるか確かめる。入れたら true（だめなら ssh と同じエラーを出してある） */
async function authenticate(rt: LinuxRuntime, ctx: Ctx, t: Target, opts: Record<string, string>): Promise<boolean> {
  const conf = rt.sys.sshd;
  if (!(await knownHost(rt, ctx, t, opts.stricthostkeychecking))) return false;
  const target = rt.userInfo(t.user);
  const root = t.user === 'root';
  const methods = [conf.pubkeyauthentication !== 'no' ? 'publickey' : '', conf.passwordauthentication === 'yes' && !(root && conf.permitrootlogin !== 'yes') ? 'password' : ''].filter(Boolean).join(',');
  const denied = () => { ctx.stderr.write(`${t.user}@${t.host}: Permission denied (${methods || 'publickey'}).\n`); sshdLog(rt, `Connection closed by authenticating user ${t.user} ${t.ip} port 51234 [preauth]`); return false; };
  if (root && conf.permitrootlogin === 'no') return denied();
  /* 入れたあとで、PAM が止めることがある: アカウントの期限切れ（chage -E）、/etc/nologin（root 以外は入れない） */
  const shadow = (rt.adapter.peek('/etc/shadow') ?? '').split('\n').find((l) => l.startsWith(`${t.user}:`))?.split(':') ?? [];
  const closed = (why: string) => { ctx.stderr.write(`${why}\nConnection closed by ${t.ip} port 22\n`); return false; };
  const account = () => {
    if (shadow[7] && Number(shadow[7]) <= Math.floor(clockNow() / 86400e3)) {
      sshdLog(rt, `pam_unix(sshd:account): account ${t.user} has expired (account expired)`);
      return closed('Your account has expired; please contact your system administrator.');
    }
    const nologin = rt.adapter.peek('/etc/nologin');
    if (nologin !== null && !root) {
      sshdLog(rt, `pam_nologin(sshd:account): Refused user ${t.user} (/etc/nologin exists)`);
      return closed(nologin.trimEnd());
    }
    return true;
  };
  const key = opts.pubkeyauthentication === 'no' ? { ok: false } : await keyAuth(rt, ctx, t, opts.i);
  if (key.ok && target) {
    if (!account()) return false;
    const pub = agentOf(rt, ctx)?.keys.find((k) => k.file === key.key)?.pub ?? rt.adapter.peek(`${key.key}.pub`) ?? '';
    sshdLog(rt, `Accepted publickey for ${t.user} from ${t.ip} port 51234 ssh2: ED25519 ${fingerprint(pub)}`);
    return true;
  }
  if (!target || !methods.includes('password') || opts.passwordauthentication === 'no') return denied();
  /* パスワード。本物は3回まで聞く。ここでは中身を確かめない */
  const pass = rt.isInteractive() ? await rt.readLine(ctx, `${t.user}@${t.host}'s password: `, false) : null;
  if (!pass) return denied();
  /* パスワードに鍵がかかっている（passwd -l・usermod -L）なら、何を打っても通らない */
  if (!shadow[1]?.startsWith('$')) {
    sshdLog(rt, `Failed password for ${t.user} from ${t.ip} port 51234 ssh2`);
    return denied();
  }
  if (!account()) return false;
  ctx.stderr.write('\x1b[2m[学習環境] パスワードの中身の確かめは省略しています\x1b[0m\n');
  sshdLog(rt, `Accepted password for ${t.user} from ${t.ip} port 51234 ssh2`);
  return true;
}

/* ~/.ssh/config（第73回）。Host の名前に合う段落の設定を、上から順に読む。同じ項目は、先に書いたものが勝つ。
   ほかの人が書き換えられるファイルなら、ssh は読まずに止まる */
const CLIENT_KEYS = new Set(['host', 'hostname', 'user', 'port', 'identityfile', 'identitiesonly', 'localforward', 'remoteforward', 'dynamicforward',
  'forwardx11', 'forwardx11trusted', 'forwardagent', 'serveraliveinterval', 'serveralivecountmax', 'stricthostkeychecking', 'userknownhostsfile',
  'compression', 'loglevel', 'proxyjump', 'addkeystoagent', 'connecttimeout', 'passwordauthentication', 'pubkeyauthentication', 'batchmode', 'sendenv', 'hashknownhosts']);
function userConfig(rt: LinuxRuntime, alias: string): Record<string, string> | string {
  const home = rt.userInfo(rt.effectiveUser)?.home ?? '/root';
  const file = `${home}/.ssh/config`;
  const m = rt.adapter.meta(file);
  if (!m) return {};
  if ((m.owner !== rt.effectiveUser && m.owner !== 'root') || m.mode & 0o022) return `Bad owner or permissions on ${file}`;
  const conf: Record<string, string> = {};
  let on = true;
  for (const [i, raw] of (rt.adapter.peek(file) ?? '').split('\n').entries()) {
    const [k, ...v] = raw.replace(/#.*/, '').trim().split(/\s+|=/).filter(Boolean);
    if (!k) continue;
    const key = k.toLowerCase();
    if (!CLIENT_KEYS.has(key)) return `${file}: line ${i + 1}: Bad configuration option: ${k}\n${file}: terminating, 1 bad configuration options`;
    if (key === 'host') { on = v.some((pat) => new RegExp(`^${pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`).test(alias)); continue; }
    if (on && !(key in conf)) conf[key] = v.join(' ').replace(/^~(?=\/)/, home);
  }
  return conf;
}

async function ssh(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const { opts, flags, rest } = parseArgs(ctx.args);
  if (flags.has('V')) return fail(ctx, `OpenSSH_${rt.sys.distro === 'rhel' ? '8.7p1, OpenSSL 3.0.7 1 Nov 2022' : '9.6p1 Ubuntu-3ubuntu13.5, OpenSSL 3.0.13 30 Jan 2024'}`, 0);
  const [spec, ...command] = rest;
  if (!spec) return fail(ctx, 'usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]\n           [-J destination] [-L address] [-l login_name] [-m mac_spec]\n           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]\n           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]\n           destination [command [argument ...]]', 255);
  /* ssh lab のように、~/.ssh/config に書いた名前で呼べる。コマンドに書いたものが、config より勝つ */
  const alias = spec.split('@').pop()!;
  const conf = userConfig(rt, alias);
  if (typeof conf === 'string') return fail(ctx, conf, 255);
  const user = opts.l ?? (spec.includes('@') ? spec.split('@')[0] : conf.user);
  const all = { ...conf, ...opts, i: opts.i ?? conf.identityfile };
  if (flags.has('f') && !command.length && !flags.has('N')) return fail(ctx, 'Cannot fork into background without a command to execute.', 255);
  /* -L 8080:localhost:80: こちらの 8080 番に来たものを、ssh の中を通して、相手から見た localhost:80 へ届ける */
  const spec2 = opts.L ?? conf.localforward?.replace(/\s+/, ':');
  let fwd: { port: number; host: string; hostport: number } | undefined;
  if (spec2) {
    const parts = spec2.split(':');
    if (parts.length < 3 || parts.slice(-3).some((x, k) => k !== 1 && !/^\d+$/.test(x))) return fail(ctx, `Bad local forwarding specification '${spec2}'`, 255);
    fwd = { port: Number(parts.at(-3)), host: parts.at(-2)!, hostport: Number(parts.at(-1)) };
  }
  const t = connect(rt, `${user ? `${user}@` : ''}${conf.hostname ?? alias}`, Number(opts.p ?? conf.port ?? 22));
  if (typeof t === 'string') return fail(ctx, t, 255);
  if (!(await authenticate(rt, ctx, t, all))) return 255;
  if (fwd) {
    const why = fwd.port < 1024 && rt.identity()?.uid !== 0 ? 'Permission denied' : portOwner(rt, fwd.port) || liveForwards(rt).some((f) => f.port === fwd!.port) ? 'Address already in use' : '';
    if (why) { ctx.stderr.write(`bind [127.0.0.1]:${fwd.port}: ${why}\nchannel_setup_fwd_listener_tcpip: cannot listen to port: ${fwd.port}\nCould not request local forwarding.\n`); fwd = undefined; }
  }
  const tunnel = () => {
    const p = rt.sys.spawn({ user: rt.effectiveUser, command: `ssh ${ctx.args.join(' ')}`, tty: flags.has('f') ? '?' : 'pts/0', ppid: flags.has('f') ? 1 : rt.sys.shellPid, rss: 6120, vsz: 17720 });
    rt.sys.forwards.push({ ...fwd!, pid: p.pid });
    return p.pid;
  };
  /* -N: コマンドを動かさない（トンネルだけ）。-f: 入れたら裏へ回って、プロンプトを返す */
  if (flags.has('N')) {
    if (!flags.has('f')) return fail(ctx, '\x1b[2m[学習環境] -N だけだと、Ctrl+C を押すまで何もせずに待ち続けます。-f も付けて、裏で動かしてください\x1b[0m', 0);
    if (fwd) tunnel();
    return 0;
  }
  /* ssh localhost ls のようにコマンドを付けたら、それだけ動かして帰ってくる */
  if (command.length) return rt.withUser(t.user, () => rt.invoke(ctx, ['bash', '-c', command.join(' ')]));
  const info = rt.userInfo(t.user)!;
  /* Last login は、そのユーザーがひとつ前に入ったとき（いま入った分の、1つ前の Accepted）。初めてなら出ない */
  const prev = rt.sys.journal.filter((e) => e.ident === 'sshd' && new RegExp(`^Accepted \\S+ for ${t.user} from `).test(e.msg)).at(-2);
  const last = prev ? `Last login: ${formatDate(prev.t, rt.sys.timezone, '%a %b %e %H:%M:%S %Y')} from ${prev.msg.split(' ')[5]}\n` : '';
  out(ctx, `${rt.sys.distro === 'rhel' ? '' : `Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-45-generic x86_64)\n\n * Documentation:  https://help.ubuntu.com\n * Management:     https://landscape.canonical.com\n * Support:        https://ubuntu.com/pro\n\n`}${last}`);
  /* -X: 画面の行き先を、ssh の中を通してこちらの DISPLAY へつなぐ（相手の sshd が X11Forwarding yes のときだけ） */
  const x11 = (flags.has('X') || flags.has('Y') || conf.forwardx11 === 'yes') && ctx.env.DISPLAY;
  if (x11 && rt.sys.sshd.x11forwarding !== 'yes') ctx.stderr.write('X11 forwarding request failed on channel 0\n');
  /* -A（ForwardAgent）でなければ、入った先からはこちらの ssh-agent は見えない */
  const agentFwd = flags.has('A') || conf.forwardagent === 'yes';
  const pid = fwd ? tunnel() : undefined;
  rt.pushUser(t.user, true, t.host);
  rt.adapter.setCwd(info.home);
  if (pid !== undefined) rt.sessions.at(-1)!.forwards = [fwd!.port];
  if (!agentFwd) { rt.adapter.setEnv('SSH_AUTH_SOCK', undefined); rt.adapter.setEnv('SSH_AGENT_PID', undefined); }
  if (x11 && rt.sys.sshd.x11forwarding === 'yes') {
    const n = 10 + Number(/^localhost:1(\d)\.0$/.exec(ctx.env.DISPLAY!)?.[1] ?? -1) + 1;
    rt.adapter.setEnv('DISPLAY', `localhost:${n}.0`, true);
    const xa = `${info.home}/.Xauthority`;
    if (!rt.adapter.meta(xa)) {
      ctx.stderr.write(`/usr/bin/xauth:  file ${xa} does not exist\n`);
      rt.adapter.put(xa, ''); rt.adapter.setMeta(xa, { owner: t.user, group: t.user, mode: 0o600 });
    }
  } else rt.adapter.setEnv('DISPLAY', undefined);
  if (ctx.execShell) await rt.startShell(ctx.execShell, true);
  return 0;
}

/* scp ファイル localhost:場所（相手が自分自身のときだけ） */
async function scp(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  /* scp のポートは大文字の -P。小文字の -p は「時刻とモードを保つ」、-r はディレクトリごと */
  const keepTime = ctx.args.includes('-p');
  const { opts, flags, rest } = parseArgs(ctx.args.filter((a) => a !== '-p').map((a) => (a === '-P' ? '-p' : a)));
  if (rest.length < 2) return fail(ctx, 'usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]\n           [-i identity_file] [-J destination] [-l limit] [-o ssh_option]\n           [-P port] [-S program] [-X sftp_option] source ... target', 1);
  const dest = rest.at(-1)!, sources = rest.slice(0, -1);
  const remote = (s: string) => /^[^/]*:/.test(s);
  const side = remote(dest) ? dest : sources.find(remote);
  if (!side) return fail(ctx, '\x1b[2m[学習環境] scp のどちらかは「ホスト名:場所」にしてください（例: scp memo.txt localhost:/tmp/）\x1b[0m');
  const [spec] = side.split(':');
  /* ~/.ssh/config に書いた名前も使える */
  const conf = userConfig(rt, spec.split('@').pop()!);
  if (typeof conf === 'string') return fail(ctx, `${conf}\nscp: Connection closed`, 255);
  const t = connect(rt, `${spec.includes('@') ? spec.split('@')[0] + '@' : conf.user ? `${conf.user}@` : ''}${conf.hostname ?? spec.split('@').pop()}`, Number(opts.p ?? conf.port ?? 22));
  if (typeof t === 'string') return fail(ctx, `${t}\nscp: Connection closed`, 255);
  if (!(await authenticate(rt, ctx, t, opts))) return fail(ctx, 'scp: Connection closed', 255);
  const path = (s: string) => (remote(s) ? s.slice(s.indexOf(':') + 1) || rt.userInfo(t.user)!.home : s);
  const home = rt.userInfo(t.user)!.home;
  let code = 0;
  const copy = async (from: string, to: string): Promise<void> => {
    const m = rt.adapter.meta(from);
    if (m?.type === 'directory') {
      if (!flags.has('r')) { code = fail(ctx, `scp: ${from}: not a regular file`, 1); return; }
      const mk = () => { if (!rt.adapter.meta(to)) ctx.vfs.mkdir(to); };
      try { if (remote(dest)) await rt.withUser(t.user, async () => mk()); else mk(); } catch { code = fail(ctx, `scp: ${to}: Permission denied`, 1); return; }
      for (const e of rt.adapter.entries(from)) await copy(`${from}/${e.name}`, `${to}/${e.name}`);
      return;
    }
    const text = rt.adapter.peek(from);
    if (text === null) { code = fail(ctx, `scp: ${from}: No such file or directory`, 1); return; }
    const write = () => { ctx.vfs.writeFile(to, text); if (keepTime && m) rt.adapter.setMeta(to, { mtime: m.mtime, mode: m.mode }); };
    try { if (remote(dest)) await rt.withUser(t.user, async () => { write(); }); else write(); } catch { code = fail(ctx, `scp: ${to}: Permission denied`, 1); return; }
    out(ctx, `${from.split('/').pop()!.padEnd(38)} 100% ${String(text.length).padStart(5)}     ${(text.length / 1024 + 0.1).toFixed(1)}KB/s   00:00    \n`);
  };
  for (const src of sources) {
    const from = remote(src) ? rt.resolvePath(path(src), home) : rt.resolvePath(src, ctx.cwd);
    if (!rt.adapter.meta(from)) { code = fail(ctx, `scp: ${path(src)}: No such file or directory`, 1); continue; }
    let to = remote(dest) ? rt.resolvePath(path(dest), home) : rt.resolvePath(dest, ctx.cwd);
    if (rt.adapter.meta(to)?.type === 'directory') to = `${to.replace(/\/$/, '')}/${from.split('/').pop()}`;
    await copy(from, to);
  }
  return code;
}

/* ssh-copy-id: 自分の公開鍵を、相手の authorized_keys に足す（最初の1回は、パスワードで入る） */
async function sshCopyId(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const { opts, rest } = parseArgs(ctx.args);
  const spec = rest[0];
  const me = rt.userInfo(rt.effectiveUser);
  const pubPath = opts.i ? rt.resolvePath(opts.i.endsWith('.pub') ? opts.i : `${opts.i}.pub`, ctx.cwd) : ['id_ed25519', 'id_ecdsa', 'id_rsa'].map((n) => `${me?.home}/.ssh/${n}.pub`).find((f) => rt.adapter.meta(f));
  const tag = '/usr/bin/ssh-copy-id';
  if (!spec) return fail(ctx, `Usage: ${tag} [-h|-?|-f|-n|-s|-x] [-i [identity_file]] [-p port] [-F alternative ssh_config file] [-t target_path] [[-o <ssh -o options>] ...] [user@]hostname`, 1);
  if (!pubPath || !rt.adapter.meta(pubPath)) return fail(ctx, `${tag}: ERROR: No identities found`, 1);
  const pub = (rt.adapter.peek(pubPath) ?? '').trim();
  ctx.stderr.write(`${tag}: INFO: Source of key(s) to be installed: "${pubPath}"\n`);
  const t = connect(rt, spec, Number(opts.p ?? 22));
  if (typeof t === 'string') return fail(ctx, t, 1);
  if (!(await knownHost(rt, ctx, t, opts.stricthostkeychecking))) return 1;
  ctx.stderr.write(`${tag}: INFO: attempting to log in with the new key(s), to filter out any that are already installed\n`);
  const target = rt.userInfo(t.user);
  const auth = `${target?.home}/.ssh/authorized_keys`;
  if ((rt.adapter.peek(auth) ?? '').split('\n').some((l) => l.split(/\s+/).slice(0, 2).join(' ') === pub.split(/\s+/).slice(0, 2).join(' '))) {
    return fail(ctx, `\n${tag}: WARNING: All keys were skipped because they already exist on the remote system.\n\t\t(if you think this is a mistake, you may want to use -f option)\n`, 0);
  }
  ctx.stderr.write(`${tag}: INFO: 1 key(s) remain to be installed -- if you are prompted now it is to install the new keys\n`);
  if (!(await authenticate(rt, ctx, t, { ...opts, pubkeyauthentication: 'no', stricthostkeychecking: 'accept-new' }))) return 1;
  /* 相手のユーザーとして書く（.ssh は 700、authorized_keys は 600） */
  await rt.withUser(t.user, async () => {
    const dir = `${target!.home}/.ssh`;
    if (!rt.adapter.meta(dir)) { ctx.vfs.mkdir(dir, { recursive: true }); rt.adapter.setMeta(dir, { mode: 0o700 }); }
    ctx.vfs.appendFile(auth, pub + '\n');
    rt.adapter.setMeta(auth, { mode: 0o600 });
  });
  return out(ctx, `\nNumber of key(s) added: 1\n\nNow try logging into the machine, with:   "ssh '${t.user}@${t.host}'"\nand check to make sure that only the key(s) you wanted were added.\n\n`), 0;
}

/* sshd -t（設定の書き間違いを探す）/ -T（効いている設定を全部出す） */
function sshd(rt: LinuxRuntime, ctx: Ctx): number {
  if (rt.identity()?.uid !== 0) return fail(ctx, 'sshd: no hostkeys available -- exiting.', 1);
  const { conf, errors } = parseSshd(rt);
  if (ctx.args.includes('-t') || ctx.args.includes('-T')) {
    if (errors.length) return fail(ctx, `${errors.join('\n')}\n/etc/ssh/sshd_config: terminating, ${errors.length} bad configuration options`, 255);
    if (ctx.args.includes('-T')) out(ctx, Object.entries(conf).sort().map(([k, v]) => `${k} ${v}`).join('\n') + '\n');
    return 0;
  }
  return fail(ctx, '\x1b[2m[学習環境] sshd は systemctl で起動・停止してください（sshd -t と -T は使えます）\x1b[0m');
}

async function sshKeygen(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['t', 'f', 'N', 'P', 'C', 'b', 'R']);
  const home = rt.userInfo(rt.effectiveUser)?.home ?? '/root';
  /* -l -f 鍵: 指紋（fingerprint）を出す */
  if (p.flags.has('l')) {
    const f = p.values.get('f');
    const text = f ? rt.adapter.peek(rt.resolvePath(f.endsWith('.pub') || !rt.adapter.meta(rt.resolvePath(f + '.pub', ctx.cwd)) ? f : f + '.pub', ctx.cwd)) : null;
    if (!f || text === null) return fail(ctx, `${f ?? ''} is not a key file.`);
    const [kind, blob = '', ...comment] = text.trim().split(/\s+/);
    /* 作ったときに見せた指紋と同じもの（公開鍵の先頭の決まった部分を除いた残り） */
    return out(ctx, `256 ${fingerprint(`${kind} ${blob}`)} ${comment.join(' ') || 'no comment'} (${kind === 'ssh-rsa' ? 'RSA' : kind.startsWith('ecdsa') ? 'ECDSA' : 'ED25519'})\n`), 0;
  }
  /* -R ホスト: known_hosts から消す（相手のサーバーを作り直して、鍵が変わったとき） */
  if (p.values.has('R')) {
    const hostName = p.values.get('R')!;
    const file = p.values.has('f') ? rt.resolvePath(p.values.get('f')!, ctx.cwd) : `${home}/.ssh/known_hosts`;
    const lines = (rt.adapter.peek(file) ?? '').split('\n').filter(Boolean);
    const keep = lines.filter((l) => !l.split(/\s+/)[0].split(',').includes(hostName));
    if (keep.length === lines.length) return fail(ctx, `Host ${hostName} not found in ${file}`, 0);
    ctx.vfs.writeFile(`${file}.old`, lines.map((l) => l + '\n').join(''));
    ctx.vfs.writeFile(file, keep.map((l) => l + '\n').join(''));
    return out(ctx, `# Host ${hostName} found: line ${lines.findIndex((l) => l.split(/\s+/)[0].split(',').includes(hostName)) + 1}\n${file} updated.\nOriginal contents retained as ${file}.old\n`), 0;
  }
  /* -p: 今ある鍵のパスフレーズを付ける・変える・外す（鍵そのものは変わらない） */
  if (p.flags.has('p')) {
    const f = p.values.get('f') ?? ((await rt.readLine(ctx, `Enter file in which the key is (${home}/.ssh/id_ed25519): `, true)) || `${home}/.ssh/id_ed25519`);
    const abs = rt.resolvePath(f, ctx.cwd);
    const text = rt.adapter.peek(abs);
    if (text === null || !text.includes('PRIVATE KEY')) return fail(ctx, `Failed to load key ${abs}: ${text === null ? 'No such file or directory' : 'invalid format'}`, 255);
    if (locked(text)) {
      const old = p.values.get('P') ?? await secret(rt, ctx, 'Enter old passphrase: ');
      if (!old || !opens(text, old)) return fail(ctx, `Failed to load key ${abs}: incorrect passphrase supplied to decrypt private key`, 255);
    }
    out(ctx, `Key has comment '${(rt.adapter.peek(`${abs}.pub`) ?? '').trim().split(/\s+/).slice(2).join(' ')}'\n`);
    let pass = p.values.get('N');
    if (pass === undefined) {
      pass = (await secret(rt, ctx, 'Enter new passphrase (empty for no passphrase): ')) ?? '';
      if (((await secret(rt, ctx, 'Enter same passphrase again: ')) ?? '') !== pass) return fail(ctx, 'Pass phrases do not match.  Try again.', 255);
    }
    try { ctx.vfs.writeFile(abs, privateKey(blobOf(text), pass)); } catch { return fail(ctx, `Saving key "${abs}" failed: Permission denied`, 255); }
    return out(ctx, 'Your identification has been saved with the new passphrase.\n'), 0;
  }
  const type = p.values.get('t') ?? 'ed25519';
  if (!['ed25519', 'rsa', 'ecdsa'].includes(type)) return fail(ctx, `unknown key type ${type}`);
  const me = rt.identity()!;
  const quiet = p.flags.has('q');
  const say = (s: string) => { if (!quiet) out(ctx, s); };
  say(`Generating public/private ${type} key pair.\n`);
  let file = p.values.get('f');
  if (file === undefined) {
    file = (await rt.readLine(ctx, `Enter file in which to save the key (${home}/.ssh/id_${type}): `, true)) || `${home}/.ssh/id_${type}`;
  }
  const abs = rt.resolvePath(file, ctx.cwd);
  const dir = abs.slice(0, abs.lastIndexOf('/'));
  if (rt.adapter.meta(abs)) {
    const ans = await rt.readLine(ctx, `${file} already exists.\nOverwrite (y/n)? `, true);
    if (ans !== 'y') return 1;
  }
  if (!rt.adapter.meta(dir)) {
    try { ctx.vfs.mkdir(dir, { recursive: true }); rt.adapter.setMeta(dir, { mode: 0o700 }); } catch { return fail(ctx, `mkdir ${dir}: Permission denied`); }
    say(`Created directory '${dir}'.\n`);
  }
  let pass = p.values.get('N');
  if (pass === undefined) {
    pass = (await secret(rt, ctx, 'Enter passphrase (empty for no passphrase): ')) ?? '';
    const again = (await secret(rt, ctx, 'Enter same passphrase again: ')) ?? '';
    if (again !== pass) return fail(ctx, 'Passphrases do not match.  Try again.');
  }
  const comment = p.values.get('C') ?? `${me.name}@${rt.hostname}`;
  /* 鍵の中身（でたらめな文字の並び。作るたびに違う） */
  let h = 2166136261, blob = '';
  const seed = `${type}:${abs}:${comment}:${clockNow()}:${Math.random()}`;
  while (blob.length < 43) {
    for (const c of seed + blob.length) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    blob += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[h % 64];
  }
  const pubType = type === 'rsa' ? 'ssh-rsa' : type === 'ecdsa' ? 'ecdsa-sha2-nistp256' : 'ssh-ed25519';
  try {
    ctx.vfs.writeFile(abs, privateKey(blob, pass));
    rt.adapter.setMeta(abs, { mode: 0o600 });
    /* 公開鍵の base64 の頭は、鍵の種類の名前を書いたもの（ssh-rsa なら AAAAB3NzaC1yc2E） */
    const head = type === 'rsa' ? 'AAAAB3NzaC1yc2EAAAADAQABAAABgQ' : type === 'ecdsa' ? 'AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBB' : 'AAAAC3NzaC1lZDI1NTE5AAAAI';
    ctx.vfs.writeFile(`${abs}.pub`, `${pubType} ${head}${blob} ${comment}\n`);
    rt.adapter.setMeta(`${abs}.pub`, { mode: 0o644 });
  } catch {
    return fail(ctx, `Saving key "${abs}" failed: Permission denied`);
  }
  say(`Your identification has been saved in ${abs}\nYour public key has been saved in ${abs}.pub\nThe key fingerprint is:\nSHA256:${blob.slice(0, 43)} ${comment}\n`
    + `The key's randomart image is:\n+--[${type.toUpperCase()} 256]--+\n|      .o+=o.     |\n|     . .o=+.     |\n|      . o+=.     |\n|       o.=o.     |\n|      . S.+      |\n|       o =       |\n|        + .      |\n|       . .       |\n|        .        |\n+----[SHA256]-----+\n`);
  return 0;
}


/* ssh-agent: 開けた鍵を預かるプロセスを動かし、つなぎ方（環境変数）を出す。eval "$(ssh-agent -s)" で、今のシェルに入れて使う */
async function sshAgent(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const csh = ctx.args.includes('-c');
  if (ctx.args.includes('-k')) {
    const pid = Number(ctx.env.SSH_AGENT_PID);
    if (!ctx.env.SSH_AGENT_PID) return fail(ctx, 'SSH_AGENT_PID not set, cannot kill agent', 1);
    if (!rt.sys.procs.some((p) => p.pid === pid)) return fail(ctx, `kill: No such process`, 1);
    rt.sys.remove(pid);
    rt.sys.agents = rt.sys.agents.filter((a) => a.pid !== pid);
    return out(ctx, csh ? `unsetenv SSH_AUTH_SOCK;\nunsetenv SSH_AGENT_PID;\necho Agent pid ${pid} killed;\n` : `unset SSH_AUTH_SOCK;\nunset SSH_AGENT_PID;\necho Agent pid ${pid} killed;\n`), 0;
  }
  const proc = rt.sys.spawn({ user: rt.effectiveUser, command: `ssh-agent${ctx.args.length ? ' ' + ctx.args.join(' ') : ''}`, rss: 1540, vsz: 7968 });
  const dir = `/tmp/ssh-${btoa(String(proc.pid * 7919)).replace(/[^A-Za-z0-9]/g, '').slice(0, 12).padEnd(12, 'X')}`;
  const sock = `${dir}/agent.${proc.pid - 1}`;
  rt.adapter.mkdirp(dir);
  rt.adapter.setMeta(dir, { owner: rt.effectiveUser, group: rt.effectiveUser, mode: 0o700 });
  rt.sys.agents.push({ pid: proc.pid, sock, keys: [] });
  return out(ctx, csh
    ? `setenv SSH_AUTH_SOCK ${sock};\nsetenv SSH_AGENT_PID ${proc.pid};\necho Agent pid ${proc.pid};\n`
    : `SSH_AUTH_SOCK=${sock}; export SSH_AUTH_SOCK;\nSSH_AGENT_PID=${proc.pid}; export SSH_AGENT_PID;\necho Agent pid ${proc.pid};\n`), 0;
}

/* ssh-add: 鍵を開けて（パスフレーズを1回だけ聞いて）agent に預ける。-l 預けた鍵の一覧、-D 全部忘れさせる、-d 1つ忘れさせる */
async function sshAdd(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['t']);
  const agent = agentOf(rt, ctx);
  if (!agent) return fail(ctx, 'Could not open a connection to your authentication agent.', 2);
  const kind = (pub: string) => (pub.startsWith('ssh-rsa') ? 'RSA' : pub.startsWith('ecdsa') ? 'ECDSA' : 'ED25519');
  const comment = (pub: string) => pub.trim().split(/\s+/).slice(2).join(' ');
  if (p.flags.has('l') || p.flags.has('L')) {
    if (!agent.keys.length) return fail(ctx, 'The agent has no identities.', 1);
    return out(ctx, agent.keys.map((k) => (p.flags.has('L') ? k.pub.trim() : `256 ${fingerprint(k.pub)} ${comment(k.pub)} (${kind(k.pub)})`)).join('\n') + '\n'), 0;
  }
  if (p.flags.has('D')) { agent.keys = []; return fail(ctx, 'All identities removed.', 0); }
  const home = rt.userInfo(rt.effectiveUser)?.home ?? '/root';
  const files = p.operands.length ? p.operands.map((f) => rt.resolvePath(f, ctx.cwd)) : ['id_rsa', 'id_ecdsa', 'id_ed25519'].map((n) => `${home}/.ssh/${n}`).filter((f) => rt.adapter.meta(f));
  let code = 0;
  for (const file of files) {
    const pub = rt.adapter.peek(`${file}.pub`) ?? '';
    if (p.flags.has('d')) {
      if (!agent.keys.some((k) => k.file === file)) { code = fail(ctx, `Could not remove identity "${file}": agent refused operation`, 1); continue; }
      agent.keys = agent.keys.filter((k) => k.file !== file);
      ctx.stderr.write(`Identity removed: ${file} ${comment(pub) ? `(${comment(pub)})` : ''}\n`);
      continue;
    }
    const text = rt.access('read', file) ? null : rt.adapter.peek(file);
    if (text === null) { code = fail(ctx, `${file}: ${rt.adapter.meta(file) ? 'Permission denied' : 'No such file or directory'}`, 1); continue; }
    const m = rt.adapter.meta(file)!;
    if (m.mode & 0o077) { ctx.stderr.write(`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions 0${m.mode.toString(8)} for '${file}' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\n`); code = 1; continue; }
    if (locked(text)) {
      const ok = await unlock(rt, ctx, text, `Enter passphrase for ${file}: `, `Bad passphrase, try again for ${file}: `);
      if (!ok) { code = 1; continue; }
    }
    agent.keys = [...agent.keys.filter((k) => k.file !== file), { file, pub }];
    ctx.stderr.write(`Identity added: ${file} (${comment(pub)})\n`);
    if (p.values.has('t')) ctx.stderr.write(`Lifetime set to ${p.values.get('t')} seconds\n`);
  }
  return code;
}

export function registerSsh(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('ssh', (ctx) => ssh(rt, ctx));
  a.define('scp', (ctx) => scp(rt, ctx));
  a.define('ssh-copy-id', (ctx) => sshCopyId(rt, ctx));
  a.define('sshd', async (ctx) => sshd(rt, ctx));
  a.define('ssh-keygen', (ctx) => sshKeygen(rt, ctx));
  a.define('ssh-agent', (ctx) => sshAgent(rt, ctx));
  a.define('ssh-add', (ctx) => sshAdd(rt, ctx));
}
