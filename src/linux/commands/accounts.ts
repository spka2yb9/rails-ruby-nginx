/* ユーザーとグループのコマンド。/etc/passwd・/etc/group・/etc/shadow を書き換えるだけで、
   ほかに状態は持たない（判定もこのファイルを読めば済む）。
   ponytail: パスワードは本物のハッシュではない（教材なので、設定されたかどうかがわかれば十分）。
             su と sudo はパスワードを聞かない。 */
import { now as clockNow } from '../clock';
import type { LinuxRuntime } from '../runtime';
import { formatGroup, formatPasswd, nextId, type Group, type User } from '../users';
import { findInPath } from './files';

/* シェルの組み込みだが /usr/bin にも本体があるもの（sudo test … は動く。sudo cd … は動かない） */
const BIN_TOO = new Set(['test', '[', 'echo', 'printf', 'true', 'false', 'kill', 'pwd', 'time']);
import { resolve } from './net';
import { fail, out, parse, type Ctx } from './util';

const DIM = '\x1b[2m', R = '\x1b[0m';
/* /etc/shadow の日付は、1970-01-01 からの日数 */
const today = () => Math.floor(clockNow() / 86400e3);

interface Db {
  users: User[];
  groups: Group[];
  shadow: string[][];
}

function load(rt: LinuxRuntime): Db {
  const shadow = (rt.adapter.peek('/etc/shadow') ?? '').split('\n').filter(Boolean).map((l) => l.split(':'));
  return { users: rt.users(), groups: rt.groups(), shadow };
}

function save(rt: LinuxRuntime, db: Db): void {
  rt.adapter.put('/etc/passwd', formatPasswd(db.users));
  rt.adapter.put('/etc/group', formatGroup(db.groups));
  rt.adapter.put('/etc/shadow', db.shadow.map((f) => f.join(':')).join('\n') + '\n');
}

const isRoot = (rt: LinuxRuntime) => rt.identity()?.uid === 0;
const locked = (cmd: string) => `${cmd}: Permission denied.\n${cmd}: cannot lock /etc/passwd; try again later.`;
const fakeHash = (pw: string) => '$y$j9T$lab$' + btoa(String.fromCharCode(...new TextEncoder().encode(pw)));

function setPassword(db: Db, name: string, hash: string): void {
  const row = db.shadow.find((f) => f[0] === name);
  if (row) { row[1] = hash; row[2] = String(today()); } else db.shadow.push([name, hash, String(today()), '0', '99999', '7', '', '', '']);
}

function groupList(db: Db, spec: string | undefined, ctx: Ctx, cmd: string): string[] | null {
  const names = (spec ?? '').split(',').filter(Boolean);
  const missing = names.find((n) => !db.groups.some((g) => g.name === n));
  if (missing) { fail(ctx, `${cmd}: group '${missing}' does not exist`, 6); return null; }
  return names;
}

function useradd(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['d', 's', 'g', 'G', 'u', 'c', 'e', 'home-dir', 'shell', 'gid', 'groups', 'uid', 'comment', 'expiredate']);
  const name = p.operands[0];
  /* -D: 何も書かなかったときに使う決まり（/etc/default/useradd） */
  if (p.flags.has('D') && !name) return out(ctx, 'GROUP=100\nHOME=/home\nINACTIVE=-1\nEXPIRE=\nSHELL=/bin/sh\nSKEL=/etc/skel\nCREATE_MAIL_SPOOL=no\nLOG_INIT=yes\n'), 0;
  if (!name) return fail(ctx, 'Usage: useradd [options] LOGIN', 2);
  if (!isRoot(rt)) return fail(ctx, locked('useradd'));
  const db = load(rt);
  if (db.users.some((u) => u.name === name)) return fail(ctx, `useradd: user '${name}' already exists`, 9);
  const extra = groupList(db, p.values.get('G') ?? p.values.get('groups'), ctx, 'useradd');
  if (!extra) return 6;

  /* -r はシステム用のユーザー（1000 より小さい番号。ホームは作らない） */
  const system = p.flags.has('r') || p.flags.has('system');
  const uid = Number(p.values.get('u') ?? p.values.get('uid') ?? (system ? Math.max(100, ...db.users.map((u) => u.uid).filter((n) => n < 1000 && n >= 100)) + 1 : nextId(db.users.map((u) => u.uid))));
  const expire = p.values.get('e') ?? p.values.get('expiredate');
  if (expire !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(expire) && expire !== '') return fail(ctx, `useradd: invalid date '${expire}'`, 3);
  const g = p.values.get('g') ?? p.values.get('gid');
  let gid: number;
  if (g) {
    const found = db.groups.find((x) => x.name === g || String(x.gid) === g);
    if (!found) return fail(ctx, `useradd: group '${g}' does not exist`, 6);
    gid = found.gid;
  } else {
    /* Ubuntu は、ユーザーと同じ名前のグループを作ってそれを主グループにする */
    gid = db.groups.some((x) => x.gid === uid) ? nextId(db.groups.map((x) => x.gid)) : uid;
    db.groups.push({ name, gid, members: [] });
  }
  for (const n of extra) db.groups.find((x) => x.name === n)!.members.push(name);
  const home = p.values.get('d') ?? p.values.get('home-dir') ?? `/home/${name}`;
  db.users.push({ name, uid, gid, gecos: p.values.get('c') ?? p.values.get('comment') ?? '', home, shell: p.values.get('s') ?? p.values.get('shell') ?? '/bin/sh' });
  setPassword(db, name, '!');
  if (expire) db.shadow.find((f) => f[0] === name)![7] = String(Math.round(Date.parse(`${expire}T00:00:00Z`) / 86400e3));
  save(rt, db);

  if (p.flags.has('m') || p.flags.has('create-home')) {
    const group = db.groups.find((x) => x.gid === gid)!.name;
    rt.adapter.privileged(() => {
      ctx.vfs.mkdir(home, { recursive: true });
      rt.adapter.setMeta(home, { owner: name, group, mode: 0o750 });
      for (const e of rt.adapter.entries('/etc/skel')) {
        const dest = `${home}/${e.name}`;
        ctx.vfs.writeFile(dest, rt.adapter.peek(`/etc/skel/${e.name}`) ?? '');
        rt.adapter.setMeta(dest, { owner: name, group, mode: 0o644 });
      }
    });
  }
  return 0;
}

function usermod(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['G', 'g', 's', 'd', 'c', 'l', 'e', 'u', 'groups', 'gid', 'shell', 'home', 'login', 'expiredate', 'uid']);
  const name = p.operands[0];
  if (!name || (p.flags.size === 0 && p.values.size === 0)) return fail(ctx, 'Usage: usermod [options] LOGIN', 2);
  if (!isRoot(rt)) return fail(ctx, locked('usermod'));
  const db = load(rt);
  const user = db.users.find((u) => u.name === name);
  if (!user) return fail(ctx, `usermod: user '${name}' does not exist`, 6);

  const G = p.values.get('G') ?? p.values.get('groups');
  if (G !== undefined) {
    const list = groupList(db, G, ctx, 'usermod');
    if (!list) return 6;
    /* -a が無ければ置き換え（今までのグループから外れる。よくある事故） */
    if (!p.flags.has('a') && !p.flags.has('append')) db.groups.forEach((g) => { g.members = g.members.filter((m) => m !== name); });
    for (const n of list) {
      const g = db.groups.find((x) => x.name === n)!;
      if (!g.members.includes(name)) g.members.push(name);
    }
  } else if (p.flags.has('a')) {
    return fail(ctx, 'usermod: -a flag is ONLY allowed with the -G flag', 2);
  }
  const g = p.values.get('g') ?? p.values.get('gid');
  if (g) {
    const found = db.groups.find((x) => x.name === g || String(x.gid) === g);
    if (!found) return fail(ctx, `usermod: group '${g}' does not exist`, 6);
    user.gid = found.gid;
  }
  const shell = p.values.get('s') ?? p.values.get('shell');
  if (shell) user.shell = shell;
  const comment = p.values.get('c');
  if (comment !== undefined) user.gecos = comment;
  const home = p.values.get('d') ?? p.values.get('home');
  /* -d 新しいホーム -m なら、今のホームの中身を移す */
  if (home && (p.flags.has('m') || p.flags.has('move-home')) && rt.adapter.meta(user.home)) {
    const from = user.home;
    rt.adapter.privileged(() => { try { ctx.vfs.rename(from, home); } catch { /* 移せなければそのまま */ } });
  }
  if (home) user.home = home;
  const uid = p.values.get('u') ?? p.values.get('uid');
  if (uid) {
    if (db.users.some((u) => u.uid === Number(uid) && u !== user)) return fail(ctx, `usermod: UID '${uid}' already exists`, 4);
    user.uid = Number(uid);
  }
  const row = db.shadow.find((f) => f[0] === name);
  const expire = p.values.get('e') ?? p.values.get('expiredate');
  if (row && expire !== undefined) { while (row.length < 9) row.push(''); row[7] = expire === '' || expire === '-1' ? '' : /^\d+$/.test(expire) ? expire : String(Math.round(Date.parse(`${expire}T00:00:00Z`) / 86400e3)); }
  /* -l: ログインの名前を変える（ホームや主グループの名前はそのまま） */
  const rename = p.values.get('l') ?? p.values.get('login');
  if (rename) {
    if (db.users.some((u) => u.name === rename)) return fail(ctx, `usermod: user '${rename}' already exists`, 9);
    user.name = rename;
    if (row) row[0] = rename;
    for (const g of db.groups) g.members = g.members.map((m) => (m === name ? rename : m));
  }
  if (row && p.flags.has('L') && !row[1].startsWith('!')) row[1] = '!' + row[1];
  if (row && p.flags.has('U') && row[1].startsWith('!') && row[1].length > 1) row[1] = row[1].slice(1);
  save(rt, db);
  return 0;
}

function userdel(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  const name = p.operands[0];
  if (!name) return fail(ctx, 'Usage: userdel [options] LOGIN', 2);
  if (!isRoot(rt)) return fail(ctx, locked('userdel'));
  const db = load(rt);
  const user = db.users.find((u) => u.name === name);
  if (!user) return fail(ctx, `userdel: user '${name}' does not exist`, 6);
  if (name === rt.user) return fail(ctx, `userdel: user ${name} is currently used by process 1234`, 8);
  db.users = db.users.filter((u) => u.name !== name);
  db.shadow = db.shadow.filter((f) => f[0] !== name);
  db.groups.forEach((g) => { g.members = g.members.filter((m) => m !== name); });
  /* 同じ名前の主グループは、ほかに誰も使っていなければ一緒に消える */
  db.groups = db.groups.filter((g) => !(g.name === name && g.gid === user.gid && !db.users.some((u) => u.gid === g.gid)));
  save(rt, db);
  if (p.flags.has('r') || p.flags.has('remove')) {
    rt.adapter.privileged(() => { try { ctx.vfs.rmdirRecursive(user.home); } catch { /* 無ければそのまま */ } });
  }
  return 0;
}

function groupadd(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['g', 'gid']);
  const name = p.operands[0];
  if (!name) return fail(ctx, 'Usage: groupadd [options] GROUP', 2);
  if (!isRoot(rt)) return fail(ctx, `groupadd: Permission denied.\ngroupadd: cannot lock /etc/group; try again later.`, 10);
  const db = load(rt);
  if (db.groups.some((g) => g.name === name)) return fail(ctx, `groupadd: group '${name}' already exists`, 9);
  const gid = Number(p.values.get('g') ?? p.values.get('gid') ?? nextId(db.groups.map((g) => g.gid)));
  db.groups.push({ name, gid, members: [] });
  save(rt, db);
  return 0;
}

/* groupmod -n 新しい名前 / -g 新しい番号 */
function groupmod(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['n', 'g', 'new-name', 'gid']);
  const name = p.operands[0];
  if (!name) return fail(ctx, 'Usage: groupmod [options] GROUP', 2);
  if (!isRoot(rt)) return fail(ctx, `groupmod: Permission denied.\ngroupmod: cannot lock /etc/group; try again later.`, 10);
  const db = load(rt);
  const g = db.groups.find((x) => x.name === name);
  if (!g) return fail(ctx, `groupmod: group '${name}' does not exist`, 6);
  const nn = p.values.get('n') ?? p.values.get('new-name'), gid = p.values.get('g') ?? p.values.get('gid');
  if (nn) {
    if (db.groups.some((x) => x.name === nn)) return fail(ctx, `groupmod: group '${nn}' already exists`, 9);
    g.name = nn;
  }
  if (gid) {
    if (db.groups.some((x) => x.gid === Number(gid) && x !== g)) return fail(ctx, `groupmod: GID '${gid}' already exists`, 4);
    const old = g.gid;
    g.gid = Number(gid);
    for (const u of db.users) if (u.gid === old) u.gid = g.gid;
  }
  save(rt, db);
  return 0;
}

function groupdel(rt: LinuxRuntime, ctx: Ctx): number {
  const name = parse(ctx.args).operands[0];
  if (!name) return fail(ctx, 'Usage: groupdel [options] GROUP', 2);
  if (!isRoot(rt)) return fail(ctx, `groupdel: Permission denied.\ngroupdel: cannot lock /etc/group; try again later.`, 10);
  const db = load(rt);
  const g = db.groups.find((x) => x.name === name);
  if (!g) return fail(ctx, `groupdel: group '${name}' does not exist`, 6);
  const owner = db.users.find((u) => u.gid === g.gid);
  if (owner) return fail(ctx, `groupdel: cannot remove the primary group of user '${owner.name}'`, 8);
  db.groups = db.groups.filter((x) => x !== g);
  save(rt, db);
  return 0;
}

function gpasswd(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['a', 'd']);
  const [group] = p.operands;
  const add = p.values.get('a'), del = p.values.get('d');
  if (!group || (!add && !del)) return fail(ctx, 'Usage: gpasswd [option] GROUP', 2);
  if (!isRoot(rt)) return fail(ctx, 'gpasswd: Permission denied.', 1);
  const db = load(rt);
  const g = db.groups.find((x) => x.name === group);
  if (!g) return fail(ctx, `gpasswd: group '${group}' does not exist in /etc/group`, 3);
  const user = add ?? del!;
  if (!db.users.some((u) => u.name === user)) return fail(ctx, `gpasswd: user '${user}' does not exist`, 3);
  if (add) {
    if (!g.members.includes(user)) g.members.push(user);
    out(ctx, `Adding user ${user} to group ${group}\n`);
  } else {
    if (!g.members.includes(user)) return fail(ctx, `gpasswd: user '${user}' is not a member of '${group}'`, 3);
    g.members = g.members.filter((m) => m !== user);
    out(ctx, `Removing user ${user} from group ${group}\n`);
  }
  save(rt, db);
  return 0;
}

async function passwd(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args);
  const me = rt.identity()!;
  const target = p.operands[0] ?? me.name;
  const db = load(rt);
  if (!db.users.some((u) => u.name === target)) return fail(ctx, `passwd: user '${target}' does not exist`);
  if (me.uid !== 0 && target !== me.name) return fail(ctx, `passwd: You may not view or modify password information for ${target}.`);
  const row = db.shadow.find((f) => f[0] === target);

  /* -S: 状態（P パスワードあり・L 鍵がかかっている・NP パスワード無し）、最後に変えた日、最短・最長・警告・猶予の日数 */
  if (p.flags.has('S')) {
    const h = row?.[1] ?? '';
    const state = h.startsWith('!') || h === '*' ? 'L' : h === '' ? 'NP' : 'P';
    const [, , last = '', min = '0', max = '99999', warn = '7', inactive = ''] = row ?? [];
    return out(ctx, `${target} ${state} ${last ? new Date(Number(last) * 86400e3).toISOString().slice(0, 10) : '1970-01-01'} ${min || 0} ${max || 99999} ${warn || 7} ${inactive || -1}\n`), 0;
  }
  /* -e: パスワードを今すぐ期限切れにする（次のログインで変えさせる。chage -d 0 と同じ） */
  if (p.flags.has('e')) {
    if (me.uid !== 0) return fail(ctx, 'passwd: Permission denied.');
    if (row) { while (row.length < 9) row.push(''); row[2] = '0'; }
    save(rt, db);
    return out(ctx, 'passwd: password changed.\n'), 0;
  }
  if (p.flags.has('l') || p.flags.has('u') || p.flags.has('d')) {
    if (me.uid !== 0) return fail(ctx, 'passwd: Permission denied.');
    if (row && p.flags.has('l') && !row[1].startsWith('!')) row[1] = '!' + row[1];
    if (row && p.flags.has('u') && row[1].startsWith('!')) row[1] = row[1].slice(1);
    if (row && p.flags.has('d')) row[1] = '';
    save(rt, db);
    return out(ctx, `passwd: password changed.\n`), 0;
  }

  const unchanged = (why: string) => fail(ctx, `${why}passwd: Authentication token manipulation error\npasswd: password unchanged`, 10);
  const first = await rt.readLine(ctx, 'New password: ', false);
  if (first === null) return unchanged('');
  if (first === '') return unchanged('No password has been supplied.\n');
  const again = await rt.readLine(ctx, 'Retype new password: ', false);
  if (again === null) return unchanged('');
  if (again !== first) return unchanged('Sorry, passwords do not match.\n');
  /* passwd は SUID root。一般ユーザーが実行しても /etc/shadow を書ける */
  setPassword(db, target, fakeHash(first));
  save(rt, db);
  return out(ctx, 'passwd: password updated successfully\n'), 0;
}

/* chage（第75回）: パスワードの有効期限と、アカウントの有効期限。-l で見る。
   /etc/shadow の 3〜8 番目（最後に変えた日・最短・最長・警告・猶予・アカウントの期限）を書き換える */
function chage(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['d', 'E', 'I', 'm', 'M', 'W']);
  const me = rt.identity()!;
  const name = p.operands[0];
  if (!name) return fail(ctx, 'Usage: chage [options] LOGIN\n\nOptions:\n  -d, --lastday LAST_DAY        set date of last password change to LAST_DAY\n  -E, --expiredate EXPIRE_DATE  set account expiration date to EXPIRE_DATE\n  -I, --inactive INACTIVE       set password inactive after expiration\n                                to INACTIVE\n  -l, --list                    show account aging information\n  -m, --mindays MIN_DAYS        set minimum number of days before password\n                                change to MIN_DAYS\n  -M, --maxdays MAX_DAYS        set maximum number of days before password\n                                change to MAX_DAYS\n  -W, --warndays WARN_DAYS      set expiration warning days to WARN_DAYS', 2);
  const db = load(rt);
  const row = db.shadow.find((f) => f[0] === name);
  if (!row) return fail(ctx, `chage: user '${name}' does not exist in /etc/passwd`, 1);
  while (row.length < 9) row.push('');
  const day = (n: string) => new Date(Number(n) * 86400e3).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' });
  if (p.flags.has('l')) {
    if (me.uid !== 0 && me.name !== name) return fail(ctx, 'chage: Permission denied.', 1);
    const [, , last, min, max, warn, inactive, expire] = row;
    const exp = max && Number(max) < 99999 && last ? String(Number(last) + Number(max)) : '';
    return out(ctx, `Last password change\t\t\t\t\t: ${last === '0' ? 'password must be changed' : last ? day(last) : 'never'}\n`
      + `Password expires\t\t\t\t\t: ${last === '0' ? 'password must be changed' : exp ? day(exp) : 'never'}\n`
      + `Password inactive\t\t\t\t\t: ${exp && inactive && inactive !== '-1' ? day(String(Number(exp) + Number(inactive))) : 'never'}\n`
      + `Account expires\t\t\t\t\t\t: ${expire && expire !== '-1' ? day(expire) : 'never'}\n`
      + `Minimum number of days between password change\t\t: ${min || 0}\n`
      + `Maximum number of days between password change\t\t: ${max || 99999}\n`
      + `Number of days of warning before password expires\t: ${warn || 7}\n`), 0;
  }
  if (!p.values.size) return fail(ctx, '\x1b[2m[学習環境] 対話で聞いてくる chage は使えません。-l で見る、-M 90 のように指定して変える、を使ってください\x1b[0m');
  if (me.uid !== 0) return fail(ctx, 'chage: Permission denied.', 1);
  /* 日付は 2026-12-31 のようにも、1970-01-01 からの日数でも書ける。-1 は「無し」 */
  const asDay = (v: string) => (/^-?\d+$/.test(v) ? (v === '-1' ? '' : v) : /^\d{4}-\d{2}-\d{2}$/.test(v) ? String(Math.round(Date.parse(`${v}T00:00:00Z`) / 86400e3)) : null);
  const num = (v: string) => (/^-?\d+$/.test(v) ? (v === '-1' ? '' : v) : null);
  const fields: Array<[string, number, (v: string) => string | null]> = [['d', 2, asDay], ['m', 3, num], ['M', 4, num], ['W', 5, num], ['I', 6, num], ['E', 7, asDay]];
  for (const [f, i, conv] of fields) {
    const v = p.values.get(f);
    if (v === undefined) continue;
    const c = conv(v);
    if (c === null) return fail(ctx, `chage: invalid ${f === 'd' ? 'date' : f === 'E' ? 'date' : 'numeric argument'} '${v}'`, 2);
    row[i] = c;
  }
  save(rt, db);
  return 0;
}

async function chpasswd(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  if (!isRoot(rt)) return fail(ctx, 'chpasswd: Permission denied.');
  const text = (await ctx.stdin?.readAll()) ?? '';
  const db = load(rt);
  let code = 0;
  text.split('\n').filter(Boolean).forEach((line, i) => {
    const [name, ...pw] = line.split(':');
    if (!db.users.some((u) => u.name === name)) { code = fail(ctx, `chpasswd: line ${i + 1}: user '${name}' does not exist`); return; }
    setPassword(db, name, fakeHash(pw.join(':')));
  });
  save(rt, db);
  return code;
}

function id(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  const name = p.operands[0] ?? rt.effectiveUser;
  const who = rt.identity(name);
  if (!who) return fail(ctx, `id: '${name}': no such user`);
  const gidOf = (g: string) => rt.groups().find((x) => x.name === g)?.gid ?? 0;
  const n = p.flags.has('n');
  if (p.flags.has('u')) return out(ctx, (n ? who.name : String(who.uid)) + '\n'), 0;
  if (p.flags.has('g')) return out(ctx, (n ? who.group : String(who.gid)) + '\n'), 0;
  if (p.flags.has('G')) return out(ctx, who.groups.map((g) => (n ? g : gidOf(g))).join(' ') + '\n'), 0;
  out(ctx, `uid=${who.uid}(${who.name}) gid=${who.gid}(${who.group}) groups=${who.groups.map((g) => `${gidOf(g)}(${g})`).join(',')}\n`);
  return 0;
}

async function su(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const login = ctx.args.some((a) => a === '-' || a === '-l' || a === '--login');
  /* -c コマンド: その人になって、そのコマンドだけ動かして戻る */
  const ci = ctx.args.findIndex((a) => a === '-c' || a === '--command');
  const command = ci >= 0 ? ctx.args[ci + 1] : undefined;
  const name = ctx.args.find((a, i) => !a.startsWith('-') && (ci < 0 || i !== ci + 1)) ?? 'root';
  const user = rt.userInfo(name);
  if (!user) return fail(ctx, `su: user ${name} does not exist or the user entry does not contain all the required fields`);
  if (/nologin|false/.test(user.shell)) return fail(ctx, 'This account is currently not available.');
  /* 本物の su は、切り替える先の人のパスワードを毎回聞く（root からは聞かない）。
     パスワードが無い人（Ubuntu の root、passwd する前のユーザー）には、何を打っても入れない。
     sudo su - のときは root が su するので聞かない */
  const me = rt.identity()!;
  if (me.uid !== 0) {
    if (rt.isInteractive()) ctx.stderr.write(`Password: ${DIM}（学習環境では、パスワードの入力を省略しています）${R}\n`);
    const hash = (rt.adapter.peek('/etc/shadow') ?? '').split('\n').find((l) => l.startsWith(`${name}:`))?.split(':')[1] ?? '';
    if (!hash.startsWith('$')) {
      rt.log('su', `pam_unix(su:auth): authentication failure; logname=${me.name} uid=${me.uid} euid=0 tty=/dev/pts/0 ruser=${me.name} rhost=  user=${name}`, { auth: true, prio: 3 });
      return fail(ctx, 'su: Authentication failure');
    }
  }
  rt.log('su', `(to ${name}) ${me.name} on pts/0`, { auth: true });
  if (command !== undefined) return rt.withUser(name, () => rt.invoke(ctx, ['bash', '-c', login ? `cd '${user.home}' && ${command}` : command]));
  rt.log('su', `pam_unix(su:session): session opened for user ${name}(uid=${user.uid}) by ${me.name}(uid=${me.uid})`, { auth: true });
  rt.pushUser(name, login);
  if (ctx.execShell) await rt.startShell(ctx.execShell, login);
  return 0;
}

async function sudo(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  /* sudo のうしろのコマンドの引数はそのまま渡すので、最初の非オプションまでだけを見る */
  let i = 0, as = 'root', shell = false, login = false, list = false, listUser = '';
  for (; i < ctx.args.length && ctx.args[i].startsWith('-'); i++) {
    const a = ctx.args[i];
    if (a === '-u') as = ctx.args[++i] ?? 'root';
    else if (a === '-i') { shell = true; login = true; }
    else if (a === '-s') shell = true;
    else if (a === '-l') list = true;
    else if (a === '-U') listUser = ctx.args[++i] ?? '';
  }
  const argv = ctx.args.slice(i);
  const me = rt.identity(rt.user)!;
  const allowed = me.uid === 0 || me.groups.includes('sudo') || me.groups.includes('wheel');
  if (!allowed) {
    rt.log('sudo', `${me.name.padStart(8)} : user NOT in sudoers ; TTY=pts/0 ; PWD=${ctx.cwd} ; USER=root ; COMMAND=/usr/bin/${argv.join(' ')}`, { auth: true, prio: 3 });
    return fail(ctx, `${me.name} is not in the sudoers file.\nThis incident has been reported to the administrator.`);
  }
  /* sudoers.d に NOPASSWD があれば、パスワードを聞かない（実践運用コースの運用担当） */
  const nopass = (name: string) => rt.adapter.entries('/etc/sudoers.d').some((e) => new RegExp(`^${name}\\s.*NOPASSWD`, 'm').test(rt.adapter.peek(`/etc/sudoers.d/${e.name}`) ?? ''));
  if (list) {
    const who = listUser ? rt.identity(listUser) : me;
    if (!who) return fail(ctx, `sudo: unknown user ${listUser}`);
    const can = who.uid === 0 || who.groups.includes('sudo') || who.groups.includes('wheel') || nopass(who.name);
    if (!can) return out(ctx, `User ${who.name} is not allowed to run sudo on ${rt.hostname}.\n`), 0;
    return out(ctx, `User ${who.name} may run the following commands on ${rt.hostname}:\n    (ALL : ALL) ALL\n${nopass(who.name) ? '    (ALL) NOPASSWD: ALL\n' : ''}`), 0;
  }
  if (!rt.userInfo(as)) return fail(ctx, `sudo: unknown user ${as}`);
  if (!argv.length && !shell) return fail(ctx, 'usage: sudo [-u user] [-i | -s] [command [arg ...]]');
  /* ホスト名を変えて /etc/hosts を直し忘れると、sudo のたびに文句を言われる（動くことは動く） */
  if (!resolve(rt, rt.hostname)) ctx.stderr.write(`sudo: unable to resolve host ${rt.hostname}: Name or service not known\n`);
  if (me.uid !== 0 && rt.isInteractive() && !nopass(me.name) && rt.once('sudo-password')) {
    ctx.stderr.write(`[sudo] password for ${me.name}: ${DIM}（学習環境では、パスワードの入力を省略しています）${R}\n`);
  }
  /* auth.log（RHEL 系は secure）に、誰が何を root で実行したかが残る */
  rt.log('sudo', `${me.name.padStart(8)} : TTY=pts/0 ; PWD=${ctx.cwd} ; USER=${as} ; COMMAND=${argv.length ? `/usr/bin/${argv.join(' ')}` : '/bin/bash'}`, { auth: true });
  rt.log('sudo', `pam_unix(sudo:session): session opened for user ${as}(uid=${rt.userInfo(as)?.uid ?? 0}) by ${me.name}(uid=${me.uid})`, { auth: true });
  if (!argv.length) { rt.pushUser(as, login); if (ctx.execShell) await rt.startShell(ctx.execShell, login); return 0; }
  const home = rt.userInfo(as)!.home;
  /* 実行するコマンドが無ければ、sudo が知らせる（シェルの組み込み cd なども同じ） */
  if (!argv[0].includes('/') && !rt.adapter.has(argv[0]) && !BIN_TOO.has(argv[0]) && !findInPath(rt, ctx, argv[0])) return fail(ctx, `sudo: ${argv[0]}: command not found`, 1);
  return rt.withUser(as, () => rt.invoke(ctx, argv, { USER: as, LOGNAME: as, HOME: home, SUDO_USER: me.name }));
}

function getent(rt: LinuxRuntime, ctx: Ctx): number {
  const [db, ...keys] = parse(ctx.args).operands;
  const files: Record<string, string> = { passwd: '/etc/passwd', group: '/etc/group', shadow: '/etc/shadow' };
  if (!files[db]) return fail(ctx, `getent: Unknown database: ${db ?? ''}`);
  if (db === 'shadow' && !isRoot(rt)) return 2;
  const lines = (rt.adapter.peek(files[db]) ?? '').split('\n').filter(Boolean);
  /* キーは書いた順に探す。1つでも見つからなければ終了コード 2 */
  const hits = keys.length ? keys.map((k) => lines.find((l) => l.split(':')[0] === k || l.split(':')[2] === k)) : lines;
  const found = hits.filter((l): l is string => l !== undefined);
  if (found.length) out(ctx, found.join('\n') + '\n');
  return found.length === hits.length ? 0 : 2;
}

export function registerAccounts(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('useradd', async (ctx) => useradd(rt, ctx));
  a.define('usermod', async (ctx) => usermod(rt, ctx));
  a.define('userdel', async (ctx) => userdel(rt, ctx));
  a.define('groupadd', async (ctx) => groupadd(rt, ctx));
  a.define('groupdel', async (ctx) => groupdel(rt, ctx));
  a.define('groupmod', async (ctx) => groupmod(rt, ctx));
  a.define('gpasswd', async (ctx) => gpasswd(rt, ctx));
  a.define('passwd', (ctx) => passwd(rt, ctx));
  a.define('chpasswd', (ctx) => chpasswd(rt, ctx));
  a.define('chage', async (ctx) => chage(rt, ctx));
  a.define('id', async (ctx) => id(rt, ctx));
  a.define('groups', async (ctx) => {
    const name = ctx.args[0];
    const who = rt.identity(name ?? rt.effectiveUser);
    if (!who) return fail(ctx, `groups: '${name}': no such user`);
    return out(ctx, (name ? `${name} : ` : '') + who.groups.join(' ') + '\n'), 0;
  });
  a.define('whoami', async (ctx) => (out(ctx, rt.effectiveUser + '\n'), 0));
  a.define('su', async (ctx) => su(rt, ctx));
  a.define('sudo', (ctx) => sudo(rt, ctx));
  a.define('getent', async (ctx) => getent(rt, ctx));
}
