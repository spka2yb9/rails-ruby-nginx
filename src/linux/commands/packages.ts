/* パッケージ管理: apt / apt-get / dpkg（Ubuntu）と dnf / yum / rpm（RHEL 系）
   ------------------------------------------------------------------
   入っているかどうかは SystemState.installed。入れると、カタログのファイル・コマンド・
   ユニットファイルが置かれる。入っていないパッケージのコマンドは command not found になる。
   ponytail: 依存関係は解決しない（カタログのパッケージは単体で入る）。 */
import { now as clockNow } from '../clock';
import { CATALOG, checkNginx, type Pkg } from '../catalog';
import type { Command } from '../lifoAdapter';
import type { LinuxRuntime } from '../runtime';
import { formatDate } from '../sys';
import { bootCups, cupsCommands } from './cups';
import { packNewc } from './copying';
import { mailCommands } from './mail';
import { topText } from './procs';
import { startService, stopService, unitFile } from './systemd';
import { ntpServers } from './misc';
import { fail, out, parse, type Ctx } from './util';

const VENDOR = '/usr/lib/systemd/system';
const WANTS = '/etc/systemd/system/multi-user.target.wants';

const catalog = (rt: LinuxRuntime) => CATALOG[rt.sys.distro];
export const findPkg = (rt: LinuxRuntime, name: string) => [...catalog(rt).base, ...catalog(rt).extra].find((p) => p.name === name);
const kB = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} kB`);
const bin = (cmd: string) => (['nginx', 'httpd', 'apache2ctl', 'apachectl', 'updatedb', 'sendmail', 'newaliases', 'postalias', 'postqueue', 'postsuper', 'postconf', 'lpadmin', 'cupsenable', 'cupsdisable', 'cupsaccept', 'cupsreject', 'lpinfo'].includes(cmd) ? `/usr/sbin/${cmd}` : `/usr/bin/${cmd}`);

/* updatedb: ファイルの名前を全部集めて索引にする（/etc/updatedb.conf の PRUNEPATHS と、/proc などの仮想のものは入れない） */
function updatedb(rt: LinuxRuntime): string[] {
  const conf = rt.adapter.peek('/etc/updatedb.conf') ?? '';
  const prune = new Set([...(/^PRUNEPATHS="([^"]*)"/m.exec(conf)?.[1] ?? '').split(/\s+/).filter(Boolean), '/proc', '/sys', '/dev', '/run']);
  const list: string[] = [];
  const walk = (dir: string) => {
    for (const e of rt.adapter.entries(dir)) {
      const p = dir === '/' ? `/${e.name}` : `${dir}/${e.name}`;
      if (prune.has(p)) continue;
      list.push(p);
      if (e.meta.type === 'directory') walk(p);
    }
  };
  rt.adapter.privileged(() => walk('/'));
  return list.sort();
}

/* locate: 索引から探す。名前の一部でよい（* や ? を使うと、パス全体と比べる）。見る権限の無い場所のものは出さない */
async function locate(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['n', 'l', 'd']);
  if (!p.operands.length) return fail(ctx, 'plocate: no pattern to search for specified', 1);
  if (!rt.sys.locateDb) return fail(ctx, '/var/lib/plocate/plocate.db: No such file or directory', 1);
  const limit = Number(p.values.get('n') ?? p.values.get('l') ?? Infinity);
  const ic = p.flags.has('i');
  const test = p.operands.map((pat) => {
    const glob = /[*?[]/.test(pat);
    const re = new RegExp(`${glob ? '^' : ''}${pat.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}${glob ? '$' : ''}`, ic ? 'i' : '');
    return (x: string) => re.test(p.flags.has('b') ? x.split('/').pop()! : x);
  });
  const seen = (x: string) => {
    const parts = x.split('/');
    for (let k = 1; k < parts.length - 1; k++) if (rt.access('enter', parts.slice(0, k + 1).join('/'))) return false;
    return true;
  };
  const hits = rt.sys.locateDb.filter((x) => test.some((t) => t(x)) && seen(x) && (!p.flags.has('e') || rt.adapter.meta(x, false))).slice(0, limit);
  if (p.flags.has('c')) return out(ctx, `${hits.length}\n`), 0;
  out(ctx, hits.map((x) => x + '\n').join(''));
  return hits.length ? 0 : 1;
}

/* パッケージが入れるコマンドの中身。Lifo に最初からある tree / sl は起動時に取っておく */
const impls = new WeakMap<LinuxRuntime, Map<string, Command>>();

function ownCommands(rt: LinuxRuntime): Record<string, Command> {
  const ver = (name: string) => findPkg(rt, name)?.version.replace(/^\d+:/, '').split('-')[0] ?? '';
  /* nginx が読む設定ファイル: file と、その中の include の先（* はディレクトリの中を名前順に） */
  const nginxFiles = (file: string, seen: string[] = []): string[] => {
    if (seen.includes(file)) return seen;
    seen.push(file);
    for (const m of (rt.adapter.peek(file) ?? '').replace(/#.*/g, '').matchAll(/(?:^|[\s;{}])include\s+["']?([^\s;"']+)["']?\s*;/g)) {
      const abs = m[1].startsWith('/') ? m[1] : `/etc/nginx/${m[1]}`;
      const dir = abs.slice(0, abs.lastIndexOf('/')), base = abs.slice(dir.length + 1);
      const re = new RegExp('^' + base.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$');
      const hits = base.includes('*') ? rt.adapter.entries(dir).map((e) => e.name).filter((n) => re.test(n)).sort().map((n) => `${dir}/${n}`) : [abs];
      for (const f of hits) if (rt.adapter.peek(f) !== null) nginxFiles(f, seen);
    }
    return seen;
  };
  return {
    cowsay: async (ctx) => {
      const text = ctx.args.join(' ') || (await ctx.stdin?.readAll())?.trim() || 'moo';
      const bar = '-'.repeat(text.length + 2);
      return out(ctx, ` ${bar.replace(/-/g, '_')}\n< ${text} >\n ${bar}\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||\n`), 0;
    },
    git: async (ctx) => (ctx.args[0] === '--version' || ctx.args[0] === 'version'
      ? (out(ctx, `git version ${ver('git')}\n`), 0)
      : fail(ctx, '\x1b[2m[学習環境] git は --version だけ使えます\x1b[0m')),
    nginx: async (ctx) => {
      const p = parse(ctx.args, ['s']);
      if (p.flags.has('v') || p.flags.has('V')) return fail(ctx, `nginx version: nginx/${ver('nginx')} (${rt.sys.distro === 'rhel' ? 'Rocky Linux' : 'Ubuntu'})`, 0);
      if (p.flags.has('t') || p.flags.has('T')) {
        const conf = '/etc/nginx/nginx.conf';
        const text = rt.adapter.peek(conf);
        const err = text === null ? `nginx: [emerg] open() "${conf}" failed (2: No such file or directory)` : checkNginx(text, conf)
          ?? rt.adapter.entries('/etc/nginx/sites-enabled').map((e) => checkNginx(rt.adapter.peek(`/etc/nginx/sites-enabled/${e.name}`) ?? '', `/etc/nginx/sites-enabled/${e.name}`)).find(Boolean) ?? null;
        if (err) return fail(ctx, `${err}\nnginx: configuration file ${conf} test failed`);
        ctx.stderr.write(`nginx: the configuration file ${conf} syntax is ok\nnginx: configuration file ${conf} test is successful\n`);
        /* -T: 読んだ設定ファイル（include の先も、読んだ順に）を、そのまま出す */
        if (p.flags.has('T')) out(ctx, nginxFiles(conf).map((f) => `# configuration file ${f}:\n${rt.adapter.peek(f)}\n`).join(''));
        return 0;
      }
      if (p.values.get('s') === 'reload') {
        if (rt.identity()?.uid !== 0) return fail(ctx, 'nginx: [alert] kill(1402, 1) failed (1: Operation not permitted)');
        return rt.invoke(ctx, ['systemctl', 'reload', 'nginx']);
      }
      return fail(ctx, '\x1b[2m[学習環境] nginx は systemctl で起動・停止してください（nginx -t / -T / -v / -s reload は使えます）\x1b[0m');
    },
    apache2ctl: async (ctx) => (ctx.args[0] === 'configtest' || ctx.args[0] === '-t' ? fail(ctx, 'Syntax OK', 0) : (out(ctx, `Server version: Apache/${ver('apache2')} (Ubuntu)\n`), 0)),
    httpd: async (ctx) => (out(ctx, `Server version: Apache/${ver('httpd')} (Rocky Linux)\n`), 0),
    htop: async (ctx) => (out(ctx, topText(rt, Math.max(10, rt.viewport().rows - 8))), 0),
    /* 時刻合わせの相手（RHEL 系の chrony） */
    chronyc: async (ctx) => {
      if (rt.sys.services.get('chronyd')?.active !== 'active') return fail(ctx, '506 Cannot talk to daemon');
      /* 相手は /etc/chrony.conf の server・pool。この台の時計のずれ（skew）が System time に出る */
      const srvs = ntpServers(rt);
      const hex = srvs[0].ip.split('.').map((x) => Number(x).toString(16).padStart(2, '0')).join('').toUpperCase();
      const off = rt.sys.skew / 1000 + 0.000312045;
      if (ctx.args[0] === 'tracking') return out(ctx, `Reference ID    : ${hex} (${srvs[0].name})\nStratum         : 3\nRef time (UTC)  : ${formatDate(clockNow() - 34e3, 'UTC', '%a %b %d %H:%M:%S %Y')}\nSystem time     : ${Math.abs(off).toFixed(9)} seconds ${off >= 0 ? 'fast' : 'slow'} of NTP time\nLast offset     : -0.000104931 seconds\nRMS offset      : 0.000211498 seconds\nFrequency       : 4.561 ppm slow\nResidual freq   : -0.001 ppm\nSkew            : 0.032 ppm\nRoot delay      : 0.012345678 seconds\nRoot dispersion : 0.000456789 seconds\nUpdate interval : 64.2 seconds\nLeap status     : Normal\n`), 0;
      return out(ctx, 'MS Name/IP address         Stratum Poll Reach LastRx Last sample\n===============================================================================\n'
        + srvs.map((x, i) => `${i ? '^-' : '^*'} ${x.name.padEnd(27).slice(0, 27)}   ${i ? 3 : 2}   6   377    ${34 + i}   ${i ? '+1245us[+1152us] +/-   42ms' : '-312us[ -405us] +/-   14ms'}`).join('\n') + '\n'), 0;
    },
    /* X のアプリ（第66回）。画面の行き先（DISPLAY）が無ければ開けない。行き先は ssh -X で入ってきたノートPC（localhost:10.0 など） */
    ...Object.fromEntries(['xeyes', 'xclock', 'xlogo'].map((name): [string, Command] => [name, async (ctx) => {
      const display = ctx.env.DISPLAY ?? '';
      if (!/^localhost:1\d\.0$/.test(display)) return fail(ctx, `Error: Can't open display: ${display}`);
      return fail(ctx, `\x1b[2m[学習環境] ノートPC（${(ctx.env.SSH_CONNECTION ?? '192.168.1.5').split(' ')[0]}）の画面に、${name} のウィンドウが開きました。閉じたことにして戻ります\x1b[0m`, 0);
    }])),
    ...mailCommands(rt),
    ...cupsCommands(rt),
    locate: (ctx) => locate(rt, ctx),
    plocate: (ctx) => locate(rt, ctx),
    updatedb: async (ctx) => {
      if (rt.identity()?.uid !== 0) return fail(ctx, 'updatedb: can not open a temporary file for `/var/lib/plocate/plocate.db\'', 1);
      rt.sys.locateDb = updatedb(rt);
      rt.adapter.mkdirp('/var/lib/plocate');
      rt.adapter.put('/var/lib/plocate/plocate.db', `plocate db: ${rt.sys.locateDb.length} entries\n`);
      rt.adapter.setMeta('/var/lib/plocate/plocate.db', { group: 'plocate', mode: 0o640 });
      return 0;
    },
    apachectl: async (ctx) => (ctx.args[0] === 'configtest' ? fail(ctx, 'Syntax OK', 0) : (out(ctx, `Server version: Apache/${ver('httpd')} (Rocky Linux)\n`), 0)),
  };
}

function setCommands(rt: LinuxRuntime, pkg: Pkg, on: boolean): void {
  const map = impls.get(rt)!;
  for (const cmd of pkg.commands ?? []) {
    if (on && map.has(cmd)) {
      rt.adapter.define(cmd, map.get(cmd)!);
      if (!rt.adapter.meta(bin(cmd))) { rt.adapter.put(bin(cmd), `\x7fELF\nCOMMAND ${cmd}\n# ${pkg.name} パッケージのコマンド\n`); rt.adapter.setMeta(bin(cmd), { mode: 0o755 }); }
    } else if (!on) {
      rt.adapter.unregister(cmd);
      rt.adapter.privileged(() => { try { rt.adapter.removeFile(bin(cmd)); } catch { /* 無ければそのまま */ } });
    }
  }
}

/* ファイルを置き、コマンドを使えるようにし、サービスのユニットを置く */
export function install(rt: LinuxRuntime, pkg: Pkg, enableServices: boolean): void {
  rt.sys.installed.add(pkg.name);
  if (pkg.name === 'cups' && !rt.sys.cups) bootCups(rt);
  for (const [path, body] of Object.entries(pkg.files ?? {})) {
    if (rt.adapter.meta(path)) continue;   // 設定ファイルは上書きしない（remove で残っていた場合）
    rt.adapter.mkdirp(path.slice(0, path.lastIndexOf('/')));
    rt.adapter.put(path, body);
    if (path.startsWith('/var/log/')) rt.adapter.setMeta(path, { owner: rt.sys.distro === 'rhel' ? 'root' : 'www-data', group: rt.sys.distro === 'rhel' ? 'root' : 'adm', mode: 0o640 });
  }
  for (const [link, to] of Object.entries(pkg.links ?? {})) {
    if (rt.adapter.meta(link, false)) continue;
    rt.adapter.mkdirp(link.slice(0, link.lastIndexOf('/')));
    rt.adapter.symlink(to, link);
  }
  setCommands(rt, pkg, true);
  for (const s of pkg.services ?? []) {
    rt.adapter.mkdirp(VENDOR);
    rt.adapter.put(`${VENDOR}/${s.unit}.service`, unitFile(s));
    if (enableServices) {
      rt.adapter.mkdirp(WANTS);
      if (!rt.adapter.meta(`${WANTS}/${s.unit}.service`, false)) rt.adapter.symlink(`${VENDOR}/${s.unit}.service`, `${WANTS}/${s.unit}.service`);
    }
  }
}

export function uninstall(rt: LinuxRuntime, pkg: Pkg, purge: boolean): void {
  for (const s of pkg.services ?? []) {
    stopService(rt, s.unit);
    rt.adapter.privileged(() => {
      for (const p of [`${WANTS}/${s.unit}.service`, `${VENDOR}/${s.unit}.service`]) { try { rt.adapter.removeFile(p); } catch { /* 無ければそのまま */ } }
    });
  }
  setCommands(rt, pkg, false);
  const keep = (path: string) => !purge && (pkg.config ?? []).some((c) => path.startsWith(c + '/'));
  rt.adapter.privileged(() => {
    for (const path of [...Object.keys(pkg.files ?? {}), ...Object.keys(pkg.links ?? {})]) {
      if (!keep(path)) { try { rt.adapter.removeFile(path); } catch { /* 無ければそのまま */ } }
    }
  });
  rt.sys.installed.delete(pkg.name);
}

/* tree: Lifo のものは -a が無くても隠しファイルを出し、「1 files」と数える。GNU の tree と同じにする */
const tree = (orig: Command): Command => (ctx) => {
  const sub: Ctx = Object.create(ctx);
  if (!ctx.args.includes('-a')) {
    const vfs = ctx.vfs;
    sub.vfs = Object.create(vfs, { readdir: { value: (p: string) => vfs.readdir(p).filter((e) => !e.name.startsWith('.')) } });
  }
  const plural = (n: string, one: string, many: string) => `${n} ${n === '1' ? one : many}`;
  sub.stdout = { write: (t: string) => ctx.stdout.write(t.replace(/^\n(\d+) directories(?:, (\d+) files)?\n$/,
    (_, d: string, f?: string) => `\n${plural(d, 'directory', 'directories')}${f === undefined ? '' : `, ${plural(f, 'file', 'files')}`}\n`)) };
  return orig(sub);
};

/* 起動時: 基本のパッケージと、教材が指定したパッケージを入れる。入っていないもののコマンドは隠す */
export async function bootPackages(rt: LinuxRuntime, extra: string[], more: Record<string, Command>): Promise<void> {
  const map = new Map<string, Command>(Object.entries({ ...ownCommands(rt), ...more }));
  for (const name of ['tree', 'sl']) {
    const orig = await rt.adapter.original(name);
    if (orig) map.set(name, name === 'tree' ? tree(orig) : orig);
  }
  impls.set(rt, map);
  /* パッケージを取りに行く場所（リポジトリ）の設定 */
  const repos: Record<string, string> = rt.sys.distro === 'ubuntu' ? {
    '/etc/apt/sources.list': '# Ubuntu sources have moved to /etc/apt/sources.list.d/ubuntu.sources\n',
    '/etc/apt/sources.list.d/ubuntu.sources': ['noble noble-updates noble-backports', 'noble-security'].map((suites, i) =>
      `Types: deb\nURIs: http://${i ? 'security' : 'archive'}.ubuntu.com/ubuntu/\nSuites: ${suites}\nComponents: main restricted universe multiverse\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n`).join('\n'),
  } : {
    '/etc/yum.repos.d/rocky.repo': ['baseos', 'appstream'].map((r) =>
      `[${r}]\nname=Rocky Linux $releasever - ${r === 'baseos' ? 'BaseOS' : 'AppStream'}\nmirrorlist=https://mirrors.rockylinux.org/mirrorlist?arch=$basearch&repo=${r === 'baseos' ? 'BaseOS' : 'AppStream'}-$releasever\ngpgcheck=1\nenabled=1\ngpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-Rocky-9\n`).join('\n'),
  };
  for (const [path, body] of Object.entries(repos)) rt.adapter.put(path, body);
  const cat = catalog(rt);
  for (const pkg of cat.base) install(rt, pkg, true);
  for (const pkg of cat.extra) {
    if (extra.includes(pkg.name)) install(rt, pkg, true);
    else setCommands(rt, pkg, false);
  }
}

/* ---------------- apt / apt-get ---------------- */

const NEED_ROOT_APT = 'E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\n'
  + 'E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?';
const READING = 'Reading package lists... Done\nBuilding dependency tree... Done\nReading state information... Done\n';
const DB = '(Reading database ... 71234 files and directories currently installed.)\n';
const ARCHIVE = 'http://archive.ubuntu.com/ubuntu';

/* 今入っている版（apt upgrade / dnf upgrade で上がる） */
export const version = (rt: LinuxRuntime, x: Pkg) => rt.sys.versions.get(x.name) ?? x.version;
const all = (rt: LinuxRuntime) => [...catalog(rt).base, ...catalog(rt).extra];
/* 上げられるもの。apt update（dnf は check-update など）でリストを取り直すまでは、見つからない */
export const upgradable = (rt: LinuxRuntime) =>
  rt.sys.listsFresh || rt.sys.distro === 'rhel' ? all(rt).filter((x) => rt.sys.installed.has(x.name) && x.upgrade && version(rt, x) !== x.upgrade) : [];
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/* 設定だけ残っているパッケージ（apt remove のあと）の設定を消す */
function purgeConfig(rt: LinuxRuntime, pkg: Pkg): void {
  for (const dir of pkg.config ?? []) rt.adapter.removeTree(dir);
  rt.sys.leftover.delete(pkg.name);
}

async function apt(rt: LinuxRuntime, ctx: Ctx, name: string): Promise<number> {
  const p = parse(ctx.args);
  const [sub, ...names] = p.operands;
  const root = rt.identity()?.uid === 0;
  const yes = p.flags.has('y') || p.flags.has('yes') || p.flags.has('assume-yes');
  /* 大きな変更の前に聞く。-y なら聞かない。画面が無い（再生・テスト）ときは、本物と同じく中止する */
  const confirm = async () => {
    if (yes) return true;
    const prompt = 'Do you want to continue? [Y/n] ';
    const a = rt.isInteractive() ? await rt.readLine(ctx, prompt, true) : (ctx.stdout.write(prompt), null);
    if (a !== null && ['', 'y', 'yes'].includes(a.trim().toLowerCase())) return true;
    ctx.stdout.write('Abort.\n');
    return false;
  };
  switch (sub) {
    case 'update': {
      if (!root) return fail(ctx, `Reading package lists... Done\n${NEED_ROOT_APT.replace('lock-frontend', 'lists/lock').split('\n')[0]}\nE: Unable to lock directory /var/lib/apt/lists/`, 100);
      rt.sys.listsFresh = true;
      const n = upgradable(rt).length;
      return out(ctx, `Hit:1 ${ARCHIVE} noble InRelease\nGet:2 http://security.ubuntu.com/ubuntu noble-security InRelease [126 kB]\nGet:3 ${ARCHIVE} noble-updates InRelease [126 kB]\n`
        + `Get:4 ${ARCHIVE} noble-updates/main amd64 Packages [512 kB]\nFetched 764 kB in 1s (612 kB/s)\n` + READING
        + (name !== 'apt' ? '' : n ? `${plural(n, 'package', 'packages')} can be upgraded. Run 'apt list --upgradable' to see ${n === 1 ? 'it' : 'them'}.\n` : 'All packages are up to date.\n')), 0;
    }
    case 'upgrade': case 'full-upgrade': case 'dist-upgrade': {
      if (!root) return fail(ctx, NEED_ROOT_APT, 100);
      const ups = upgradable(rt);
      out(ctx, `${READING}Calculating upgrade... Done\n`);
      if (!ups.length) return out(ctx, '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n'), 0;
      const size = ups.reduce((t, x) => t + Math.round(x.kb / 2.4), 0);
      out(ctx, `The following packages will be upgraded:\n  ${ups.map((x) => x.name).join(' ')}\n${ups.length} upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n`
        + `Need to get ${kB(size)} of archives.\nAfter this operation, 12.3 kB of additional disk space will be used.\n`);
      if (!(await confirm())) return 1;
      let text = ups.map((x, i) => `Get:${i + 1} ${ARCHIVE} noble-updates/main amd64 ${x.name} amd64 ${x.upgrade} [${kB(Math.round(x.kb / 2.4))}]`).join('\n') + `\nFetched ${kB(size)} in 1s (1234 kB/s)\n${DB}`;
      for (const x of ups) text += `Preparing to unpack .../${x.name}_${x.upgrade!.replace(/^\d+:/, '')}_amd64.deb ...\nUnpacking ${x.name} (${x.upgrade}) over (${version(rt, x)}) ...\n`;
      for (const x of ups) { text += `Setting up ${x.name} (${x.upgrade}) ...\n`; rt.sys.versions.set(x.name, x.upgrade!); }
      return out(ctx, text + 'Processing triggers for man-db (2.12.0-4build2) ...\n'), 0;
    }
    case 'install': case 'reinstall': {
      if (!names.length) return out(ctx, `${READING}0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n`), 0;
      if (!root) return fail(ctx, NEED_ROOT_APT, 100);
      const pkgs: Pkg[] = [];
      for (const n of names) {
        const pkg = findPkg(rt, n);
        if (!pkg) return fail(ctx, `${READING}E: Unable to locate package ${n}`, 100);
        pkgs.push(pkg);
      }
      out(ctx, READING + installText(rt, pkgs));
      return 0;
    }
    case 'remove': case 'purge': case 'autoremove': {
      if (!root) return fail(ctx, NEED_ROOT_APT, 100);
      if (sub === 'autoremove') return out(ctx, `${READING}0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n`), 0;
      const purge = sub === 'purge' || p.flags.has('purge');
      let text = READING;
      const gone: Pkg[] = [], confOnly: Pkg[] = [];
      for (const n of names) {
        const pkg = findPkg(rt, n);
        if (!pkg) return fail(ctx, `${READING}E: Unable to locate package ${n}`, 100);
        if (rt.sys.installed.has(pkg.name)) gone.push(pkg);
        else if (purge && rt.sys.leftover.has(pkg.name)) confOnly.push(pkg);
        else text += `Package '${n}' is not installed, so not removed\n`;
      }
      const both = [...gone, ...confOnly];
      if (!both.length) return out(ctx, text + '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n'), 0;
      const freed = gone.reduce((t, x) => t + x.kb, 0);
      text += `The following packages will be REMOVED:\n  ${both.map((x) => x.name + (purge ? '*' : '')).join(' ')}\n0 upgraded, 0 newly installed, ${both.length} to remove and 0 not upgraded.\n`
        + (freed ? `After this operation, ${kB(freed)} disk space will be freed.\n` : 'After this operation, 0 B of additional disk space will be used.\n');
      out(ctx, text);
      if (gone.length && !(await confirm())) return 1;
      text = DB;
      for (const x of gone) {
        text += `Removing ${x.name} (${version(rt, x)}) ...\n`;
        uninstall(rt, x, purge);
        if (!purge && x.config?.length) rt.sys.leftover.add(x.name);   // 設定ファイルは残る（dpkg -l で rc）
      }
      if (gone.some((x) => x.services?.length)) text += 'Processing triggers for man-db (2.12.0-4build2) ...\n';
      for (const x of purge ? both : []) {
        text += `Purging configuration files for ${x.name} (${version(rt, x)}) ...\n`;
        purgeConfig(rt, x);
      }
      return out(ctx, text), 0;
    }
    case 'search': {
      const kw = (names[0] ?? '').toLowerCase();
      const hits = all(rt).filter((x) => x.name.includes(kw) || x.summary.toLowerCase().includes(kw)).sort((a, b) => a.name.localeCompare(b.name));
      return out(ctx, 'Sorting... Done\nFull Text Search... Done\n' + hits.map((x) => `${x.name}/noble ${version(rt, x)} amd64${rt.sys.installed.has(x.name) ? ' [installed]' : ''}\n  ${x.summary}\n`).join('\n')), 0;
    }
    case 'show': return show(rt, ctx, names[0]);
    case 'list': {
      const ups = upgradable(rt);
      if (p.flags.has('upgradable')) {
        return out(ctx, 'Listing... Done\n' + ups.map((x) => `${x.name}/noble-updates ${x.upgrade} amd64 [upgradable from: ${version(rt, x)}]\n`).join('')), 0;
      }
      const only = p.flags.has('installed');
      const rows = all(rt).filter((x) => !only || rt.sys.installed.has(x.name)).sort((a, b) => a.name.localeCompare(b.name))
        .map((x) => `${x.name}/noble${rt.sys.installed.has(x.name) ? ',now' : ''} ${version(rt, x)} amd64${rt.sys.installed.has(x.name) ? (ups.includes(x) ? ` [installed,upgradable to: ${x.upgrade}]` : ' [installed]') : ''}`);
      return out(ctx, 'Listing... Done\n' + rows.join('\n') + '\n'), 0;
    }
    default:
      return fail(ctx, `E: Invalid operation ${sub ?? ''}`, 100);
  }
}

/* apt install / dpkg -i の本体。すでに入っているものは「最新です」、無いものは入れて、サービスを起動する */
function installText(rt: LinuxRuntime, pkgs: Pkg[], fromDeb = false): string {
  const fresh = pkgs.filter((x) => !rt.sys.installed.has(x.name));
  let text = '';
  for (const x of pkgs.filter((y) => rt.sys.installed.has(y.name))) text += `${x.name} is already the newest version (${version(rt, x)}).\n`;
  if (!fresh.length) return text + (fromDeb ? '' : '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n');
  if (!fromDeb) {
    const size = fresh.reduce((t, x) => t + x.kb, 0);
    text += `The following NEW packages will be installed:\n  ${fresh.map((x) => x.name).join(' ')}\n`
      + `0 upgraded, ${fresh.length} newly installed, 0 to remove and 0 not upgraded.\nNeed to get ${kB(Math.round(size / 2.4))} of archives.\n`
      + `After this operation, ${kB(size)} of additional disk space will be used.\n`
      + fresh.map((x, i) => `Get:${i + 1} ${ARCHIVE} noble/main amd64 ${x.name} amd64 ${x.version} [${kB(Math.round(x.kb / 2.4))}]`).join('\n') + '\n'
      + `Fetched ${kB(Math.round(size / 2.4))} in 0s (1234 kB/s)\n`;
  }
  for (const x of fresh) {
    text += `Selecting previously unselected package ${x.name}.\n${DB}`
      + `Preparing to unpack ${fromDeb ? '' : '.../'}${x.name}_${x.version.replace(/^\d+:/, '')}_amd64.deb ...\nUnpacking ${x.name} (${x.version}) ...\n`;
  }
  for (const x of fresh) {
    text += `Setting up ${x.name} (${x.version}) ...\n`;
    install(rt, x, true);
    rt.sys.leftover.delete(x.name);
    /* Ubuntu は、サービスを持つパッケージを入れるとすぐに起動する */
    for (const s of x.services ?? []) {
      text += `Created symlink /etc/systemd/system/multi-user.target.wants/${s.unit}.service → ${VENDOR}/${s.unit}.service.\n`;
      const err = startService(rt, s.unit);
      if (err) text += `${err}\n`;
    }
  }
  return text + 'Processing triggers for man-db (2.12.0-4build2) ...\n';
}

function show(rt: LinuxRuntime, ctx: Ctx, name = ''): number {
  const pkg = findPkg(rt, name);
  if (!pkg) return fail(ctx, `N: Unable to locate package ${name}\nE: No packages found`, 100);
  const installed = rt.sys.installed.has(pkg.name);
  return out(ctx, `Package: ${pkg.name}\nVersion: ${version(rt, pkg)}\nPriority: optional\nSection: ${pkg.services?.length ? 'httpd' : 'utils'}\nOrigin: Ubuntu\n`
    + 'Maintainer: Ubuntu Developers <ubuntu-devel-discuss@lists.ubuntu.com>\nBugs: https://bugs.launchpad.net/ubuntu/+filebug\n'
    + `Installed-Size: ${kB(pkg.kb)}\nDownload-Size: ${kB(Math.round(pkg.kb / 2.4))}\n${installed ? 'APT-Manual-Installed: yes\n' : ''}`
    + `APT-Sources: ${ARCHIVE} noble/main amd64 Packages\nDescription: ${pkg.summary}\n\n`), 0;
}

/* apt-cache: 調べるだけのほう（search / show / policy） */
async function aptCache(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const [sub, name] = parse(ctx.args).operands;
  if (sub === 'search') {
    const kw = (name ?? '').toLowerCase();
    return out(ctx, all(rt).filter((x) => x.name.includes(kw) || x.summary.toLowerCase().includes(kw)).map((x) => `${x.name} - ${x.summary}\n`).join('')), 0;
  }
  if (sub === 'show') return show(rt, ctx, name);
  /* depends: そのパッケージが頼っているもの（ponytail: カタログには依存関係が無いので、どれも C の標準ライブラリだけ） */
  if (sub === 'depends' || sub === 'rdepends') {
    const pkg = findPkg(rt, name ?? '');
    if (!pkg) return fail(ctx, `E: No packages found`, 100);
    return out(ctx, sub === 'depends' ? `${pkg.name}\n  Depends: libc6\n${pkg.services ? '  Depends: systemd\n' : ''}` : `${pkg.name}\nReverse Depends:\n`), 0;
  }
  if (sub === 'policy') {
    const pkg = findPkg(rt, name ?? '');
    if (!pkg) return out(ctx, ''), 0;
    const cand = rt.sys.listsFresh && pkg.upgrade ? pkg.upgrade : version(rt, pkg);
    const now = rt.sys.installed.has(pkg.name) ? version(rt, pkg) : '(none)';
    return out(ctx, `${pkg.name}:\n  Installed: ${now}\n  Candidate: ${cand}\n  Version table:\n`
      + `${cand === now ? ' *** ' : '     '}${cand} 500\n        500 ${ARCHIVE} noble${pkg.upgrade && cand === pkg.upgrade ? '-updates' : ''}/main amd64 Packages\n`
      + (now === cand && now !== '(none)' ? '        100 /var/lib/dpkg/status\n' : '')), 0;
  }
  return fail(ctx, `E: Invalid operation ${sub ?? ''}`, 100);
}

/* ---------------- dpkg ---------------- */

async function dpkg(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['l', 'L', 's', 'S', 'i', 'r', 'P']);
  const pattern = p.values.get('l');
  const root = rt.identity()?.uid === 0;
  const needRoot = () => fail(ctx, 'dpkg: error: requested operation requires superuser privilege', 2);
  if (p.flags.has('l') || pattern !== undefined) {
    const re = pattern ? new RegExp('^' + pattern.replace(/\*/g, '.*') + '$') : null;
    const rows = all(rt).filter((x) => (rt.sys.installed.has(x.name) || rt.sys.leftover.has(x.name)) && (!re || re.test(x.name))).sort((a, b) => a.name.localeCompare(b.name));
    if (!rows.length) return fail(ctx, `dpkg-query: no packages found matching ${pattern ?? ''}`);
    return out(ctx, 'Desired=Unknown/Install/Remove/Purge/Hold\n| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend\n'
      + '|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)\n||/ Name           Version                   Architecture Description\n'
      + '+++-==============-=========================-============-===============================================\n'
      + rows.map((x) => `${rt.sys.installed.has(x.name) ? 'ii' : 'rc'}  ${x.name.padEnd(14)} ${version(rt, x).padEnd(25)} amd64        ${x.summary}`).join('\n') + '\n'), 0;
  }
  /* dpkg -i ファイル.deb。名前（name_version_arch.deb）でカタログのパッケージを入れる */
  const deb = p.values.get('i');
  if (deb !== undefined) {
    if (!root) return needRoot();
    if (!rt.adapter.meta(rt.resolvePath(deb, ctx.cwd))) return fail(ctx, `dpkg: error: cannot access archive '${deb}': No such file or directory`, 1);
    const pkg = findPkg(rt, /^(?:.*\/)?([a-z0-9][a-z0-9.+-]*)_[^_]+_\w+\.deb$/.exec(deb)?.[1] ?? '');
    if (!pkg) return fail(ctx, `dpkg-deb: error: '${deb}' is not a Debian format archive\ndpkg: error processing archive ${deb} (--install):\n dpkg-deb --control subprocess returned error exit status 2`, 1);
    return out(ctx, installText(rt, [pkg], true)), 0;
  }
  const rm = p.values.get('r') ?? p.values.get('P');
  if (rm !== undefined) {
    if (!root) return needRoot();
    const pkg = findPkg(rt, rm);
    const purge = p.values.has('P');
    if (!pkg || (!rt.sys.installed.has(pkg.name) && !(purge && rt.sys.leftover.has(pkg.name)))) return fail(ctx, `dpkg: warning: ignoring request to remove ${rm} which isn't installed`, 0);
    let text = DB;
    if (rt.sys.installed.has(pkg.name)) {
      text += `Removing ${pkg.name} (${version(rt, pkg)}) ...\n`;
      uninstall(rt, pkg, purge);
      if (!purge && pkg.config?.length) rt.sys.leftover.add(pkg.name);
    }
    if (purge) { text += `Purging configuration files for ${pkg.name} (${version(rt, pkg)}) ...\n`; purgeConfig(rt, pkg); }
    return out(ctx, text), 0;
  }
  const name = p.values.get('L') ?? p.values.get('s');
  if (name !== undefined) {
    const pkg = findPkg(rt, name);
    if (!pkg || !rt.sys.installed.has(pkg.name)) return fail(ctx, `dpkg-query: package '${name}' is not installed`);
    if (p.values.has('s')) return out(ctx, `Package: ${pkg.name}\nStatus: install ok installed\nVersion: ${version(rt, pkg)}\nDescription: ${pkg.summary}\n`), 0;
    const files = [...Object.keys(pkg.files ?? {}), ...Object.keys(pkg.links ?? {}), ...(pkg.commands ?? []).map(bin), ...(pkg.services ?? []).map((s) => `${VENDOR}/${s.unit}.service`)];
    return out(ctx, (files.length ? files : [`/usr/share/doc/${pkg.name}`]).sort().join('\n') + '\n'), 0;
  }
  const path = p.values.get('S');
  if (path !== undefined) {
    const abs = rt.resolvePath(path, ctx.cwd);
    const owner = all(rt).find((x) => rt.sys.installed.has(x.name) && [...Object.keys(x.files ?? {}), ...(x.commands ?? []).map(bin)].includes(abs));
    if (!owner) return fail(ctx, `dpkg-query: no path found matching pattern ${path}`);
    return out(ctx, `${owner.name}: ${abs}\n`), 0;
  }
  return fail(ctx, 'dpkg: error: need an action option\n\nType dpkg --help for help about installing and deinstalling packages [*];', 2);
}

/* ---------------- dnf / yum ---------------- */

const nvra = (x: Pkg) => `${x.name}-${x.version.replace(/^\d+:/, '')}.x86_64`;

async function dnf(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args);
  const [sub, ...names] = p.operands;
  const root = rt.identity()?.uid === 0;
  const cat = catalog(rt);
  const meta = `Last metadata expiration check: 0:12:34 ago on ${formatDate(clockNow() - 754e3, rt.sys.timezone)}.\n`;
  const table = (verb: string, pkgs: Pkg[]) => `${meta}Dependencies resolved.\n${'='.repeat(80)}\n Package        Architecture   Version                    Repository       Size\n${'='.repeat(80)}\n${verb}:\n`
    + pkgs.map((x) => ` ${x.name.padEnd(14)} x86_64         ${x.version.padEnd(26)} ${verb === 'Removing' ? '@appstream' : 'appstream '}     ${x.kb} k`).join('\n')
    + `\n\nTransaction Summary\n${'='.repeat(80)}\n${verb === 'Removing' ? 'Remove' : 'Install'}  ${pkgs.length} Package${pkgs.length > 1 ? 's' : ''}\n\n`;
  const confirm = async () => {
    if (p.flags.has('y') || p.flags.has('assumeyes')) return true;
    const prompt = 'Is this ok [y/N]: ';
    const a = rt.isInteractive() ? await rt.readLine(ctx, prompt, true) : (ctx.stdout.write(prompt), null);
    return ['y', 'yes'].includes((a ?? '').trim().toLowerCase());
  };
  const remember = (action: string, n: number) => rt.sys.dnfHistory.push({ cmd: ctx.args.join(' '), t: clockNow(), action, n });
  const upTable = (ups: Pkg[]) => `${meta}Dependencies resolved.\n${'='.repeat(80)}\n Package          Architecture  Version                      Repository     Size\n${'='.repeat(80)}\nUpgrading:\n`
    + ups.map((x) => ` ${x.name.padEnd(16)} x86_64        ${x.upgrade!.padEnd(28)} baseos     ${String(x.kb).padStart(5)} k`).join('\n')
    + `\n\nTransaction Summary\n${'='.repeat(80)}\nUpgrade  ${ups.length} Package${ups.length > 1 ? 's' : ''}\n\n`;

  switch (sub) {
    case 'install': case 'remove': case 'erase': {
      if (!root) return fail(ctx, 'Error: This command has to be run with superuser privileges (under the root user on most systems).');
      const pkgs: Pkg[] = [];
      for (const n of names) {
        const pkg = findPkg(rt, n);
        if (!pkg) return sub === 'install' ? fail(ctx, `${meta}No match for argument: ${n}\nError: Unable to find a match: ${n}`) : fail(ctx, `No match for argument: ${n}\nNo packages marked for removal.\nDependencies resolved.\nNothing to do.\nComplete!`, 0);
        pkgs.push(pkg);
      }
      const target = pkgs.filter((x) => (sub === 'install') !== rt.sys.installed.has(x.name));
      if (!target.length) return out(ctx, `${meta}${pkgs.map((x) => `Package ${nvra(x)} is already installed.`).join('\n')}\nDependencies resolved.\nNothing to do.\nComplete!\n`), 0;
      out(ctx, table(sub === 'install' ? 'Installing' : 'Removing', target));
      if (!(await confirm())) return fail(ctx, 'Operation aborted.');
      out(ctx, 'Running transaction\n' + target.map((x, i) => `  ${sub === 'install' ? 'Installing' : 'Erasing   '}       : ${nvra(x).padEnd(44)} ${i + 1}/${target.length}`).join('\n') + '\n\n');
      /* RPM には「設定だけ残る」状態は無い。消すときは設定も消える */
      for (const x of target) if (sub === 'install') install(rt, x, false); else { uninstall(rt, x, true); purgeConfig(rt, x); }
      remember(sub === 'install' ? 'Install' : 'Removed', target.length);
      return out(ctx, `${sub === 'install' ? 'Installed' : 'Removed'}:\n${target.map((x) => `  ${nvra(x)}`).join('\n')}\n\nComplete!\n`), 0;
    }
    case 'list': {
      const only = names[0] === 'installed' || p.flags.has('installed');
      const rows = [...cat.base, ...cat.extra].filter((x) => !only || rt.sys.installed.has(x.name))
        .map((x) => `${(x.name + '.x86_64').padEnd(30)} ${version(rt, x).padEnd(26)} ${rt.sys.installed.has(x.name) ? '@anaconda' : 'appstream'}`);
      return out(ctx, `${only ? 'Installed Packages' : 'Available Packages'}\n${rows.join('\n')}\n`), 0;
    }
    case 'search': {
      const kw = (names[0] ?? '').toLowerCase();
      const hits = [...cat.base, ...cat.extra].filter((x) => x.name.includes(kw) || x.summary.toLowerCase().includes(kw));
      return out(ctx, `${meta}${'='.repeat(20)} Name Matched: ${kw} ${'='.repeat(20)}\n` + hits.map((x) => `${x.name}.x86_64 : ${x.summary}`).join('\n') + '\n'), 0;
    }
    case 'info': {
      const pkg = findPkg(rt, names[0] ?? '');
      if (!pkg) return fail(ctx, `${meta}Error: No matching Packages to list`);
      return out(ctx, `${rt.sys.installed.has(pkg.name) ? 'Installed' : 'Available'} Packages\nName         : ${pkg.name}\nVersion      : ${pkg.version.replace(/^\d+:/, '').split('-')[0]}\nRelease      : ${pkg.version.split('-')[1] ?? ''}\nArchitecture : x86_64\nSize         : ${pkg.kb} k\nSummary      : ${pkg.summary}\n`), 0;
    }
    /* 上げられるものの一覧。あれば終了コード 100（スクリプトで「更新があるか」を調べるのに使う） */
    case 'check-update': {
      const ups = upgradable(rt);
      out(ctx, meta + (ups.length ? '\n' + ups.map((x) => `${(x.name + '.x86_64').padEnd(27)} ${x.upgrade!.padEnd(26)} baseos`).join('\n') + '\n' : ''));
      return ups.length ? 100 : 0;
    }
    case 'update': case 'upgrade': {
      if (!root) return fail(ctx, 'Error: This command has to be run with superuser privileges (under the root user on most systems).');
      const ups = upgradable(rt);
      if (!ups.length) return out(ctx, `${meta}Dependencies resolved.\nNothing to do.\nComplete!\n`), 0;
      out(ctx, upTable(ups));
      if (!(await confirm())) return fail(ctx, 'Operation aborted.');
      out(ctx, 'Running transaction\n' + ups.map((x, i) => `  Upgrading        : ${`${x.name}-${x.upgrade!.replace(/^\d+:/, '')}.x86_64`.padEnd(44)} ${i + 1}/${ups.length}`).join('\n') + '\n\n');
      for (const x of ups) rt.sys.versions.set(x.name, x.upgrade!);
      remember('Upgrade', ups.length);
      return out(ctx, `Upgraded:\n${ups.map((x) => `  ${x.name}-${x.upgrade!.replace(/^\d+:/, '')}.x86_64`).join('\n')}\n\nComplete!\n`), 0;
    }
    case 'repolist':
      return out(ctx, 'repo id                          repo name\nappstream                        Rocky Linux 9 - AppStream\nbaseos                           Rocky Linux 9 - BaseOS\nextras                           Rocky Linux 9 - Extras\n'), 0;
    /* そのファイルを持っているパッケージ（入れる前でも調べられる） */
    case 'provides': case 'whatprovides': {
      const want = names[0] ?? '';
      const hits = [...cat.base, ...cat.extra].filter((x) => [...Object.keys(x.files ?? {}), ...(x.commands ?? []).map(bin)].some((f) => f === want || f.endsWith('/' + want)));
      if (!hits.length) return fail(ctx, `${meta}Error: No matches found. If searching for a file, try specifying the full path or using a wildcard prefix ("*/") at the beginning.`);
      return out(ctx, meta + hits.map((x) => `${nvra(x)} : ${x.summary}\nRepo        : ${rt.sys.installed.has(x.name) ? '@System' : 'appstream'}\nMatched from:\nFilename    : ${[...Object.keys(x.files ?? {}), ...(x.commands ?? []).map(bin)].find((f) => f === want || f.endsWith('/' + want))}\n`).join('\n')), 0;
    }
    case 'history': {
      const rows = [...rt.sys.dnfHistory].reverse().map((h, i, a) => `${String(a.length - i + 1).padStart(6)} | ${h.cmd.padEnd(24).slice(0, 24)} | ${formatDate(h.t, rt.sys.timezone, '%Y-%m-%d %H:%M')} | ${h.action.padEnd(14)} | ${String(h.n).padStart(4)}`);
      return out(ctx, `ID     | Command line             | Date and time    | Action(s)      | Altered\n${'-'.repeat(79)}\n${rows.join('\n')}${rows.length ? '\n' : ''}`
        + `     1 |                          | ${formatDate(rt.sys.bootTime - 86400e3, rt.sys.timezone, '%Y-%m-%d %H:%M')} | Install        |  412 EE\n`), 0;
    }
    default:
      return fail(ctx, `No such command: ${sub ?? ''}. Please use /usr/bin/dnf --help`, 1);
  }
}

/* ---------------- rpm ---------------- */

const files = (x: Pkg) => [...Object.keys(x.files ?? {}), ...(x.commands ?? []).map(bin)];

function rpm(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['f']);
  const f = p.flags;
  const root = rt.identity()?.uid === 0;
  /* rpm -ivh パッケージ.rpm（-U は上書き）。名前（name-version-release.arch.rpm）でカタログのパッケージを入れる */
  if (!f.has('q') && (f.has('i') || f.has('U'))) {
    if (!root) return fail(ctx, 'error: can\'t create transaction lock on /var/lib/rpm/.rpm.lock (Permission denied)');
    let code = 0;
    for (const file of p.operands) {
      if (!rt.adapter.meta(rt.resolvePath(file, ctx.cwd))) { code = fail(ctx, `error: open of ${file} failed: No such file or directory`); continue; }
      const pkg = all(rt).find((x) => (file.split('/').pop() ?? '').startsWith(x.name + '-'));
      if (!pkg) { code = fail(ctx, `error: ${file}: not an rpm package (or package manifest)`); continue; }
      if (rt.sys.installed.has(pkg.name)) { code = fail(ctx, `\tpackage ${nvra(pkg)} is already installed`); continue; }
      const bar = '#'.repeat(33);
      out(ctx, `Verifying...                          ${bar} [100%]\nPreparing...                          ${bar} [100%]\nUpdating / installing...\n   1:${`${pkg.name}-${pkg.version.replace(/^\d+:/, '')}`.padEnd(34)}${bar} [100%]\n`);
      install(rt, pkg, false);
    }
    return code;
  }
  if (f.has('e')) {
    if (!root) return fail(ctx, 'error: can\'t create transaction lock on /var/lib/rpm/.rpm.lock (Permission denied)');
    let code = 0;
    for (const n of p.operands) {
      const pkg = findPkg(rt, n);
      if (!pkg || !rt.sys.installed.has(pkg.name)) { code = fail(ctx, `error: package ${n} is not installed`); continue; }
      uninstall(rt, pkg, true);
      purgeConfig(rt, pkg);
    }
    return code;
  }
  if (!f.has('q')) return fail(ctx, 'rpm: no operation specified');
  if (f.has('a')) return out(ctx, all(rt).filter((x) => rt.sys.installed.has(x.name)).map((x) => nvraNow(rt, x)).join('\n') + '\n'), 0;
  const file = p.values.get('f');
  if (file !== undefined) {
    const abs = rt.resolvePath(file, ctx.cwd);
    const owner = all(rt).find((x) => rt.sys.installed.has(x.name) && files(x).includes(abs));
    return owner ? (out(ctx, nvraNow(rt, owner) + '\n'), 0) : fail(ctx, `file ${abs} is not owned by any package`);
  }
  let code = 0;
  for (const n of p.operands) {
    const pkg = findPkg(rt, n);
    if (!pkg || !rt.sys.installed.has(pkg.name)) { code = fail(ctx, `package ${n} is not installed`, 1); continue; }
    const v = version(rt, pkg);
    if (f.has('i')) out(ctx, `Name        : ${pkg.name}\nVersion     : ${v.replace(/^\d+:/, '').split('-')[0]}\nRelease     : ${v.split('-')[1] ?? ''}\nArchitecture: x86_64\nSize        : ${pkg.kb * 1024}\nSummary     : ${pkg.summary}\n`);
    else if (f.has('l')) out(ctx, files(pkg).sort().join('\n') + '\n');
    else if (f.has('c')) {
      const conf = files(pkg).filter((x) => (pkg.config ?? []).some((c) => x.startsWith(c + '/'))).sort();
      out(ctx, conf.length ? conf.join('\n') + '\n' : '');
    } else out(ctx, nvraNow(rt, pkg) + '\n');
  }
  return code;
}

const nvraNow = (rt: LinuxRuntime, x: Pkg) => `${x.name}-${version(rt, x).replace(/^\d+:/, '')}.x86_64`;

export function registerPackages(rt: LinuxRuntime): void {
  const a = rt.adapter;
  if (rt.sys.distro === 'ubuntu') {
    a.define('apt', (ctx) => apt(rt, ctx, 'apt'));
    a.define('apt-get', (ctx) => apt(rt, ctx, 'apt-get'));
    a.define('apt-cache', (ctx) => aptCache(rt, ctx));
    a.define('dpkg', (ctx) => dpkg(rt, ctx));
    /* dpkg-reconfigure: 入れたときに聞かれた設定を、もう一度やり直す（tzdata ならタイムゾーン） */
    a.define('dpkg-reconfigure', async (ctx) => {
      const name = parse(ctx.args, ['f', 'frontend']).operands[0];
      if (!name) return fail(ctx, 'Usage: dpkg-reconfigure [options] packages', 1);
      if (rt.identity()?.uid !== 0) return fail(ctx, '/usr/sbin/dpkg-reconfigure must be run as root', 1);
      if (name === 'tzdata') {
        const now = clockNow();
        return out(ctx, `\n${'\x1b[2m[学習環境] 本物は、地域と都市を選ぶ画面が出ます。ここでは今の設定のまま進めます\x1b[0m'}\n\nCurrent default time zone: '${rt.sys.timezone}'\nLocal time is now:      ${formatDate(now, rt.sys.timezone, '%a %b %e %T %Z %Y')}.\nUniversal Time is now:  ${formatDate(now, 'UTC', '%a %b %e %T UTC %Y')}.\n\n`), 0;
      }
      if (!rt.sys.installed.has(name) && !['tzdata', 'locales', 'openssh-server', 'keyboard-configuration', 'console-setup'].includes(name)) {
        return fail(ctx, `dpkg-query: package '${name}' is not installed and no information is available\nUse dpkg --info (= dpkg-deb --info) to examine archive files.\n/usr/sbin/dpkg-reconfigure: ${name} is not installed`, 1);
      }
      return fail(ctx, `\x1b[2m[学習環境] ${name} の設定の質問は省略しました（本物は、選ぶ画面が出ます）\x1b[0m`, 0);
    });
  } else {
    a.define('dnf', (ctx) => dnf(rt, ctx));
    a.define('yum', (ctx) => dnf(rt, ctx));
    a.define('rpm', async (ctx) => rpm(rt, ctx));
    /* rpm2cpio パッケージ.rpm: 入れずに、中のファイルを cpio の書庫にして出す（| cpio -idmv で取り出す） */
    a.define('rpm2cpio', async (ctx) => {
      const file = ctx.args[0];
      if (!file) return fail(ctx, 'rpm2cpio: missing argument', 1);
      if (!rt.adapter.meta(rt.resolvePath(file, ctx.cwd))) return fail(ctx, `rpm2cpio: ${file}: No such file or directory`, 1);
      const pkg = all(rt).find((x) => (file.split('/').pop() ?? '').startsWith(x.name + '-'));
      if (!pkg) return fail(ctx, 'argument is not an RPM package', 1);
      const now = clockNow();
      const entries = [...Object.entries(pkg.files ?? {}).map(([pth, data]) => ({ name: `.${pth}`, mode: 0o100644, data, mtime: now })),
        ...(pkg.commands ?? []).map((c) => ({ name: `.${bin(c)}`, mode: 0o100755, data: `#!/bin/sh\n# ${c}: ${pkg.name} パッケージのコマンド\n`, mtime: now }))];
      ctx.stdout.write(packNewc(entries).archive);
      return 0;
    });
  }
}
