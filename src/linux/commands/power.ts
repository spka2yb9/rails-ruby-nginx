/* 起動と停止（第44回）: 起動の手順（reset のときと reboot のとき）/ reboot・shutdown・poweroff・halt・wall /
   runlevel・systemd-analyze / /boot と GRUB（update-grub・grub2-mkconfig）/ hwclock
   ------------------------------------------------------------------
   reboot は、ファイルはそのままに、プロセス・サービス・マウント・ログインを作り直す。
   有効（enable）にしたサービスだけが起動し、/etc/fstab のとおりにマウントされる。
   ponytail: shutdown +10 の予約は覚えるだけで、時刻が来ても止まらない。poweroff は再起動として扱う */
import { now as clockNow } from '../clock';
import type { LinuxEnv, LinuxRuntime } from '../runtime';
import { formatDate } from '../sys';
import { fstab, mountOne, unmountAll } from './disks';
import { bootSysctl, ipv6Off, writeSysctlConf } from './hardware';
import { bootModules, moduleFiles, usbMessages } from './modules';
import { bootSwaps } from './storage';
import { applyPlan } from './net';
import { daemonReload, isEnabled, startService, stopService } from './systemd';
import { fail, out, parse, type Ctx } from './util';

const DIM = '\x1b[2m', R = '\x1b[0m';
const kernel = (rt: LinuxRuntime) => (rt.sys.distro === 'rhel' ? '5.14.0-427.13.1.el9_4.x86_64' : '6.8.0-45-generic');
const bootId = () => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');

/* 起動のときのメモリの行。free の total と同じ量から（カーネルなどの分を足し引きする） */
export const memLine = (memKb: number) => `Memory: ${memKb - 93928}K/${memKb + 184616}K available (22528K kernel code, 4404K rwdata)`;

/* カーネルが動き出して、systemd が有効なサービスを起動し、ターゲットに着くまで */
function startSystem(rt: LinuxRuntime, skip: Record<string, string> = {}): string[] {
  const sys = rt.sys;
  const problems: string[] = [];
  sys.spawn({ pid: 1, ppid: 0, user: 'root', command: '/sbin/init', rss: 13400 });
  sys.spawn({ pid: 2, ppid: 0, user: 'root', command: '[kthreadd]', rss: 0, vsz: 0 });
  const rhel = sys.distro === 'rhel';
  rt.log('kernel', rhel ? `Linux version ${kernel(rt)} (mockbuild@iad1-prod-build001.bld.equ.rockylinux.org) (gcc (GCC) 11.4.1 20231218 (Red Hat 11.4.1-3)) #1 SMP PREEMPT_DYNAMIC`
    : `Linux version ${kernel(rt)} (buildd@lcy02-amd64-075) (x86_64-linux-gnu-gcc-13) #45-Ubuntu SMP PREEMPT_DYNAMIC`);
  /* GRUB が /boot/grub/grub.cfg の1つ目のメニューのとおりに、カーネルへ引数を渡す（/proc/cmdline） */
  sys.cmdline = bootCmdline(rt);
  rt.log('kernel', `Command line: ${sys.cmdline}`);
  rt.log('kernel', memLine(sys.hw.memKb));
  const root = sys.mounts.find((m) => m.target === '/');
  const dev = (root?.source ?? '/dev/sda1').replace(/^\/dev\/(mapper\/)?/, '');
  rt.log('kernel', root?.fstype === 'xfs' ? `XFS (${dev}): Mounting V5 Filesystem` : `EXT4-fs (${dev}): mounted filesystem 3b2c2b4e-0000-4000-a000-000000000001 ro with ordered data mode. Quota mode: none.`);
  rt.log('systemd', rhel ? 'systemd 252-32.el9_4 running in system mode (+PAM +AUDIT +SELINUX -APPARMOR +IMA +SMACK +SECCOMP +GCRYPT +GNUTLS +OPENSSL +ACL)'
    : 'systemd 255.4-1ubuntu8.4 running in system mode (+PAM +AUDIT +SELINUX +APPARMOR +IMA +SMACK +SECCOMP +GCRYPT)', { pid: 1 });
  /* /etc/fstab のとおりにマウントする（/ と /boot/efi は、もうつながっている） */
  for (const [spec, target, , options] of fstab(rt)) {
    if (sys.mounts.some((m) => m.target === target)) continue;
    const err = mountOne(rt, spec, target, options === 'defaults' ? '' : options);
    /* ネットワークのファイルシステムは、つなげなくても止まらない（remote-fs.target が失敗するだけ） */
    if (err && /^[^/\s]+:\//.test(spec)) {
      const unit = `${target.replace(/^\//, '').replace(/\//g, '-')}.mount`;
      rt.log('kernel', err.replace(/^mount\.nfs: /, 'mount.nfs: '), { prio: 3 });
      rt.log('systemd', `${unit}: Mount process exited, code=exited, status=32/n/a`, { pid: 1, unit, prio: 4 });
      rt.log('systemd', `${unit}: Failed with result 'exit-code'.`, { pid: 1, unit, prio: 4 });
      rt.log('systemd', `Failed to mount ${unit} - ${target}.`, { pid: 1, unit, prio: 3 });
      rt.log('systemd', 'Dependency failed for remote-fs.target - Remote File Systems.', { pid: 1, prio: 3 });
      sys.services.set(unit, { active: 'failed', since: clockNow(), result: 'exit-code' });
      continue;
    }
    if (err && !/nofail/.test(options ?? '')) {
      rt.log('systemd', `Failed to mount ${target}.`, { pid: 1, prio: 3 });
      rt.log('systemd', `Dependency failed for local-fs.target - Local File Systems.`, { pid: 1, prio: 3 });
      problems.push(`/etc/fstab の「${spec} ${target}」をマウントできませんでした（${err.replace(/^mount: /, '')}）。本物のサーバーなら、ここで緊急モード（emergency mode）に入って止まり、ネットワークからは入れなくなります`);
    }
  }
  bootSwaps(rt);
  /* カーネルモジュールと sysctl。USB メモリは、ドライバを読み込んだら見えるようになる */
  bootModules(rt, [...new Set(sys.mounts.map((m) => m.fstype))]);
  if (sys.modules.includes('usb_storage')) usbMessages(rt).forEach((m) => rt.log('kernel', m));
  if (ipv6Off(rt)) rt.log('kernel', 'IPv6: Loaded, but administratively disabled, reboot required to enable');
  bootSysctl(rt);
  /* 有効になっているサービスを起動する */
  for (const [name] of rt.services()) {
    if (skip[name] === 'disabled') rt.adapter.privileged(() => { try { rt.adapter.removeFile(`/etc/systemd/system/multi-user.target.wants/${name}.service`); } catch { /* 無ければそのまま */ } });
    if (isEnabled(rt, name) && skip[name] !== 'inactive' && skip[name] !== 'failed') startService(rt, name);
  }
  sys.target = rt.adapter.meta('/etc/systemd/system/default.target', false)?.target?.split('/').pop() ?? 'graphical.target';
  sys.prevTarget = '';
  rt.log('systemd', `Reached target ${sys.target} - ${sys.target === 'graphical.target' ? 'Graphical Interface' : 'Multi-User System'}.`, { pid: 1 });
  return problems;
}

/* ssh でログインしてきて、bash が動いている */
function login(rt: LinuxRuntime): void {
  const sys = rt.sys;
  const sshd = sys.procs.find((p) => p.unit === 'ssh' || p.unit === 'sshd');
  const priv = sys.spawn({ ppid: sshd?.pid ?? 1, user: 'root', command: `sshd: ${rt.user} [priv]`, rss: 11200 });
  const sess = sys.spawn({ ppid: priv.pid, user: rt.user, command: `sshd: ${rt.user}@pts/0`, rss: 7000 });
  sys.spawn({ pid: sys.shellPid, ppid: sess.pid, user: rt.user, command: '-bash', tty: 'pts/0', rss: 5300, stat: 'Ss', ignore: ['TERM', 'INT', 'QUIT'] });
  rt.log('sshd', `Accepted publickey for ${rt.user} from ${sys.clientIp} port 52814 ssh2: ED25519 SHA256:k3yF1ngerPr1nt`, { pid: priv.pid, auth: true });
  rt.log('sshd', `pam_unix(sshd:session): session opened for user ${rt.user}(uid=${rt.identity(rt.user)?.uid ?? 1000}) by ${rt.user}(uid=0)`, { pid: priv.pid, auth: true });
  rt.log('systemd-logind', `New session 1 of user ${rt.user}.`, { pid: 790, auth: true });
}

/* reset のとき: 3日前に起動して、2時間後にログインした、という状態を作る */
export function bootMachine(rt: LinuxRuntime, env: LinuxEnv): void {
  const sys = rt.sys;
  moduleFiles(rt);
  writeSysctlConf(rt);
  const first = sys.journal.length;
  const want = env.services ?? {};
  startSystem(rt, want);
  const loginAt = sys.journal.length;
  login(rt);

  /* 教材の指定: 失敗しているサービス、暴走しているプロセス */
  for (const [name, st] of Object.entries(want)) {
    if (st === 'failed') {
      stopService(rt, name);
      rt.log('systemd', `${name}.service: Main process exited, code=exited, status=1/FAILURE`, { unit: `${name}.service`, pid: 1, prio: 4 });
      rt.log('systemd', `${name}.service: Failed with result 'exit-code'.`, { unit: `${name}.service`, pid: 1, prio: 4 });
      sys.services.set(name, { active: 'failed', since: clockNow(), result: 'exit-code' });
    }
  }
  for (const p of env.processes ?? []) sys.spawn({ ppid: sys.shellPid, user: rt.user, tty: '?', ...p });

  /* ここまでのジャーナルは「起動したとき」の出来事なので、起動時刻に並べ直す。ログインは起動の2時間後（who・last・ps と同じ） */
  sys.journal.slice(first).forEach((e, i) => { e.t = first + i >= loginAt ? sys.loginTime + (first + i - loginAt) * 211 : sys.bootTime + i * 137; });
  for (const s of sys.services.values()) s.since = sys.bootTime + 4000;
  for (const p of sys.procs) p.start = p.pid === sys.shellPid || p.command.startsWith('sshd: ') ? sys.loginTime : sys.bootTime + 3000;
  sys.boots = [{ start: sys.bootTime - 86400e3 - 600e3, end: sys.bootTime - 60e3, id: bootId() }, { start: sys.bootTime, id: bootId() }];
  sys.logins = [{ start: sys.bootTime - 86400e3, end: sys.bootTime - 86400e3 + 3 * 3600e3 }, { start: sys.loginTime }];

  const rhel = sys.distro === 'rhel';
  /* FHS の決まりどおりのディレクトリ（中身は空でもよい） */
  for (const d of ['/opt', '/srv', '/run', '/var/lib', '/var/cache', '/var/backups', '/var/tmp', '/var/log/apt', '/var/log/journal', '/usr/local/bin', '/usr/share', '/usr/lib']) rt.adapter.mkdirp(d);
  rt.adapter.setMeta('/var/tmp', { mode: 0o1777 });
  const [main, auth] = rhel ? ['/var/log/messages', '/var/log/secure'] : ['/var/log/syslog', '/var/log/auth.log'];
  const line = (e: (typeof sys.journal)[number]) => `${new Intl.DateTimeFormat('en-US', { timeZone: sys.timezone, month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(e.t)).replace(',', '')} ${rt.hostname} ${e.ident}${e.pid ? `[${e.pid}]` : ''}: ${e.msg}\n`;
  const isAuth = (e: (typeof sys.journal)[number]) => ['sshd', 'systemd-logind', 'sudo', 'su'].includes(e.ident);
  rt.adapter.mkdirp('/var/log');
  rt.adapter.put(main, sys.journal.filter((e) => !isAuth(e)).map(line).join(''));
  rt.adapter.put(auth, sys.journal.filter(isAuth).map(line).join(''));
  const kern = rhel ? '/var/log/dmesg' : '/var/log/kern.log';
  rt.adapter.put(kern, sys.journal.filter((e) => e.ident === 'kernel').map(line).join(''));
  for (const f of [main, auth, kern]) rt.adapter.setMeta(f, { owner: rhel ? 'root' : 'syslog', group: rhel ? 'root' : 'adm', mode: rhel ? 0o600 : 0o640 });
  if (!rhel) {
    const day = formatDate(sys.bootTime - 86400e3, sys.timezone, '%Y-%m-%d %H:%M:%S');
    rt.adapter.put('/var/log/dpkg.log', `${day} startup archives unpack\n${day} install tzdata:all <none> 2024a-3ubuntu1.1\n${day} status installed tzdata:all 2024a-3ubuntu1.1\n`);
    rt.adapter.put('/var/log/apt/history.log', `\nStart-Date: ${day}\nCommandline: apt-get -y install tzdata\nInstall: tzdata:amd64 (2024a-3ubuntu1.1)\nEnd-Date: ${day}\n`);
  }
  bootFiles(rt);
}

/* reboot / poweroff。止めて、起動し直して、ログインし直す。画面に出す文を返す */
export function rebootMachine(rt: LinuxRuntime, how: 'reboot' | 'poweroff'): string {
  const sys = rt.sys;
  const now = clockNow();
  const when = formatDate(now, sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z');
  const lastLogin = formatDate(sys.loginTime, sys.timezone, '%a %b %e %H:%M:%S %Y');
  rt.log('systemd-logind', `System is ${how === 'reboot' ? 'rebooting' : 'powering down'}.`, { pid: 790 });
  for (const [name] of rt.services()) stopService(rt, name);
  unmountAll(rt);
  rt.log('systemd', `Reached target ${how === 'reboot' ? 'reboot.target - System Reboot' : 'poweroff.target - System Power Off'}.`, { pid: 1 });
  rt.log('kernel', how === 'reboot' ? 'reboot: Restarting system' : 'reboot: Power down');

  /* ここから新しい起動 */
  sys.boots.at(-1)!.end = now;
  sys.logins.at(-1)!.end = now;
  rt.relogin();
  sys.procs = [];
  sys.lastServicePid = 0;
  sys.services = new Map();
  sys.wrapped.clear();
  /* ip addr add で足したアドレスや ip link set down は消え、/etc/netplan の設定で起動する */
  sys.extraAddrs = [];
  sys.linkUp = true;
  if (sys.distro === 'ubuntu') applyPlan(rt);
  /* 新しい起動の記録は、止めたときの記録より後ろに並べる（journalctl -b で前回の分が混ざらないように） */
  const start = now + 1000;
  const mark = sys.journal.length;
  /* 起動し直すと、systemd はユニットファイルを読み直す（daemon-reload を忘れていても、ここで効く） */
  if (sys.unitLoaded.size) daemonReload(rt);
  sys.bootTime = start;
  sys.boots.push({ start, id: bootId() });
  const problems = startSystem(rt);
  sys.loginTime = start + 15000;
  sys.logins.push({ start: sys.loginTime });
  const loginAt = sys.journal.length;
  login(rt);
  sys.journal.slice(mark).forEach((e, i) => { e.t = mark + i >= loginAt ? sys.loginTime + (mark + i - loginAt) * 211 : start + i * 137; });
  for (const st of sys.services.values()) st.since = start + 4000;
  for (const pr of sys.procs) pr.start = pr.pid === sys.shellPid || pr.command.startsWith('sshd: ') ? sys.loginTime : start + 3000;

  return `\nBroadcast message from root@${rt.hostname} on pts/0 (${when}):\n\nThe system will ${how === 'reboot' ? 'reboot' : 'power off'} now!\n\n`
    + `Connection to ${rt.hostname} closed by remote host.\n`
    + `${DIM}[学習環境] ${how === 'reboot' ? 'サーバーを再起動して' : '本物なら電源が切れて、つなぎ直せなくなります。ここでは電源を入れ直したことにして'}、ログインし直しました${R}\n`
    + problems.map((p) => `\x1b[31m[学習環境] ${p}${R}\n`).join('')
    + `\nWelcome to ${sys.distro === 'rhel' ? 'Rocky Linux 9.4 (Blue Onyx)' : `Ubuntu 24.04.1 LTS (GNU/Linux ${kernel(rt)} x86_64)`}\n\nLast login: ${lastLogin} from ${sys.clientIp}\n`;
}

/* ---- コマンド ---- */
const NEED_AUTH = (verb: string) => `Call to ${verb} failed: Interactive authentication required.`;

function power(rt: LinuxRuntime, ctx: Ctx, how: 'reboot' | 'poweroff'): number {
  if (rt.identity()?.uid !== 0) return fail(ctx, NEED_AUTH(how === 'reboot' ? 'Reboot' : 'PowerOff'));
  return out(ctx, rebootMachine(rt, how)), 0;
}

/* shutdown -r now / -h +10 / -c。時刻の指定は now・+分・HH:MM */
function shutdown(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  if (rt.identity()?.uid !== 0) return fail(ctx, NEED_AUTH(p.flags.has('r') ? 'ScheduleShutdown' : 'ScheduleShutdown'));
  if (p.flags.has('c')) {
    if (!rt.sys.shutdownAt) return 0;
    rt.sys.shutdownAt = undefined;
    return out(ctx, `\nBroadcast message from root@${rt.hostname} on pts/0 (${formatDate(clockNow(), rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z')}):\n\nThe system shutdown has been cancelled\n\n`), 0;
  }
  const [time = '+1', ...msg] = p.operands;
  const how = p.flags.has('r') ? 'reboot' : 'poweroff';
  if (time === 'now') return out(ctx, rebootMachine(rt, how)), 0;
  const now = clockNow();
  const hm = /^(\d{1,2}):(\d{2})$/.exec(time);
  const plus = /^\+(\d+)$/.exec(time);
  if (!hm && !plus) return fail(ctx, `Failed to parse time specification: ${time}`);
  let at = plus ? now + Number(plus[1]) * 60e3 : 0;
  if (hm) {
    const c = formatDate(now, rt.sys.timezone, '%H:%M').split(':').map(Number);
    let mins = Number(hm[1]) * 60 + Number(hm[2]) - (c[0] * 60 + c[1]);
    if (mins <= 0) mins += 1440;
    at = now + mins * 60e3;
  }
  rt.sys.shutdownAt = at;
  const t = formatDate(at, rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z');
  return out(ctx, `${how === 'reboot' ? 'Reboot' : 'Shutdown'} scheduled for ${t}, use 'shutdown -c' to cancel.\n`
    + `\nBroadcast message from root@${rt.hostname} on pts/0 (${formatDate(now, rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z')}):\n\n${msg.length ? msg.join(' ') + '\n' : ''}The system will ${how === 'reboot' ? 'reboot' : 'power off'} at ${t}!\n\n`), 0;
}

const RUNLEVEL: Record<string, string> = { 'poweroff.target': '0', 'rescue.target': '1', 'multi-user.target': '3', 'graphical.target': '5', 'reboot.target': '6' };

/* ---- /boot と GRUB ---- */
const GRUB_DEFAULT = `# If you change this file, run 'update-grub' afterwards to update
# /boot/grub/grub.cfg.
# For full documentation of the options in this file, see:
#   info -f grub -n 'Simple configuration'

GRUB_DEFAULT=0
GRUB_TIMEOUT_STYLE=hidden
GRUB_TIMEOUT=0
GRUB_DISTRIBUTOR=\`( . /etc/os-release; echo \${NAME:-Ubuntu} ) 2>/dev/null || echo Ubuntu\`
GRUB_CMDLINE_LINUX_DEFAULT=""
GRUB_CMDLINE_LINUX=""
`;

function grubValue(text: string, key: string, dflt: string): string {
  return new RegExp(`^${key}=(.*)$`, 'm').exec(text)?.[1].replace(/^"(.*)"$/, '$1') ?? dflt;
}

/* /etc/default/grub から grub.cfg を作る（update-grub / grub2-mkconfig） */
/* /etc/default/grub と /etc/grub.d から grub.cfg を作る（update-grub / grub2-mkconfig）。
   ふつうのメニューには GRUB_CMDLINE_LINUX と GRUB_CMDLINE_LINUX_DEFAULT、recovery mode には GRUB_CMDLINE_LINUX だけを渡す */
function grubCfg(rt: LinuxRuntime): string {
  const def = rt.adapter.peek('/etc/default/grub') ?? '';
  const timeout = grubValue(def, 'GRUB_TIMEOUT', '5');
  const always = grubValue(def, 'GRUB_CMDLINE_LINUX', ''), normal = grubValue(def, 'GRUB_CMDLINE_LINUX_DEFAULT', '');
  const args = (...xs: string[]) => ['root=LABEL=cloudimg-rootfs ro', ...xs, 'console=tty1 console=ttyS0'].filter(Boolean).join(' ');
  const k = kernel(rt);
  const rhel = rt.sys.distro === 'rhel';
  const uuid = '325d750c-571f-42f3-a86c-2a8e66682a8e';
  const header = `#
# DO NOT EDIT THIS FILE
#
# It is automatically generated by ${rhel ? 'grub2-mkconfig' : 'grub-mkconfig'} using templates
# from /etc/grub.d and settings from /etc/default/grub
#
`;
  if (rhel) {
    return `${header}
set default="${grubValue(def, 'GRUB_DEFAULT', '0')}"
set timeout=${timeout}

menuentry 'Rocky Linux (${k}) 9.4 (Blue Onyx)' --class rocky --class gnu-linux --class os {
	search --no-floppy --fs-uuid --set=root ${uuid}
	linux	/boot/vmlinuz-${k} ${args(always, normal)}
	initrd	/boot/initramfs-${k}.img
}
`;
  }
  const entry = (title: string, id: string, cmd: string, indent = '') => `${indent}menuentry '${title}' --class ubuntu --class gnu-linux --class gnu --class os $menuentry_id_option '${id}' {
${indent}	recordfail
${indent}	load_video
${indent}	insmod gzio
${indent}	insmod part_gpt
${indent}	insmod ext2
${indent}	search --no-floppy --fs-uuid --set=root ${uuid}
${indent}	linux	/boot/vmlinuz-${k} ${cmd}
${indent}	initrd	/boot/initrd.img-${k}
${indent}}
`;
  /* 40_custom は、3行目から下をそのまま写す */
  const custom = (rt.adapter.peek('/etc/grub.d/40_custom') ?? '').split('\n').slice(2).join('\n').trimEnd();
  return `${header}
### BEGIN /etc/grub.d/00_header ###
set default="${grubValue(def, 'GRUB_DEFAULT', '0')}"
set timeout_style=${grubValue(def, 'GRUB_TIMEOUT_STYLE', 'menu')}
set timeout=${timeout}
### END /etc/grub.d/00_header ###

### BEGIN /etc/grub.d/10_linux ###
${entry('Ubuntu', `gnulinux-simple-${uuid}`, args(always, normal))}submenu 'Advanced options for Ubuntu' $menuentry_id_option 'gnulinux-advanced-${uuid}' {
${entry(`Ubuntu, with Linux ${k}`, `gnulinux-${k}-advanced-${uuid}`, args(always, normal), '\t')}${entry(`Ubuntu, with Linux ${k} (recovery mode)`, `gnulinux-${k}-recovery-${uuid}`, args('recovery nomodeset dis_ucode_ldr', always), '\t')}}
### END /etc/grub.d/10_linux ###

### BEGIN /etc/grub.d/30_uefi-firmware ###
menuentry 'UEFI Firmware Settings' $menuentry_id_option 'uefi-firmware' {
	fwsetup
}
### END /etc/grub.d/30_uefi-firmware ###

### BEGIN /etc/grub.d/40_custom ###
${custom ? custom + '\n' : ''}### END /etc/grub.d/40_custom ###
`;
}

/* 起動するとき GRUB が渡す引数: grub.cfg の1つ目の linux 行（grub.cfg が無ければ、今の設定で作ったもの） */
function bootCmdline(rt: LinuxRuntime): string {
  const cfg = rt.adapter.peek(rt.sys.distro === 'rhel' ? '/boot/grub2/grub.cfg' : '/boot/grub/grub.cfg') ?? grubCfg(rt);
  const m = /^\s*linux\s+(\S+)\s+(.*)$/m.exec(cfg);
  return m ? `BOOT_IMAGE=${m[1]} ${m[2]}`.replace(/\s+/g, ' ').trim() : `BOOT_IMAGE=/boot/vmlinuz-${kernel(rt)} root=LABEL=cloudimg-rootfs ro`;
}

/* /etc/grub.d の部品（grub-mkconfig が番号の順に動かして grub.cfg を組み立てる） */
const GRUB_D: Record<string, string> = {
  '00_header': '#! /bin/sh\nset -e\n\n# grub-mkconfig helper script.\n# 設定（set default・set timeout など）を書き出す\n',
  '05_debian_theme': '#!/bin/sh\nset -e\n\n# grub-mkconfig helper script.\n# メニューの色と背景\n',
  '10_linux': '#! /bin/sh\nset -e\n\n# grub-mkconfig helper script.\n# /boot の vmlinuz-* を探して、Linux のメニューを書き出す\n',
  '10_linux_zfs': '#! /bin/sh\nset -e\n\n# grub-mkconfig helper script.\n',
  '20_linux_xen': '#! /bin/sh\nset -e\n\n# grub-mkconfig helper script.\n',
  '30_os-prober': '#! /bin/sh\nset -e\n\n# grub-mkconfig helper script.\n# ほかのディスクにある OS（Windows など）を探す\n',
  '30_uefi-firmware': '#! /bin/sh\nset -e\n\n# grub-mkconfig helper script.\n',
  '35_fwupd': '#! /bin/sh\nset -e\n',
  '40_custom': "#!/bin/sh\nexec tail -n +3 $0\n# This file provides an easy way to add custom menu entries.  Simply type the\n# menu entries you want to add after this comment.  Be careful not to change\n# the 'exec tail' line above.\n",
  '41_custom': '#!/bin/sh\ncat <<EOF\nif [ -f  ${config_directory}/custom.cfg ]; then\n  source ${config_directory}/custom.cfg\nfi\nEOF\n',
};

function bootFiles(rt: LinuxRuntime): void {
  const a = rt.adapter;
  const k = kernel(rt);
  const rhel = rt.sys.distro === 'rhel';
  const put = (path: string, body: string, mode = 0o644) => { a.put(path, body); a.setMeta(path, { mode }); };
  put(`/boot/vmlinuz-${k}`, 'Linux kernel\n', 0o600);
  put(`/boot/config-${k}`, `# Linux/x86 ${k.split('-')[0]} Kernel Configuration\nCONFIG_EXT4_FS=y\n`);
  put(`/boot/System.map-${k}`, 'ffffffff81000000 T _text\n', 0o600);
  put(rhel ? `/boot/initramfs-${k}.img` : `/boot/initrd.img-${k}`, 'initramfs\n', 0o600);
  if (!rhel) {
    a.symlink(`vmlinuz-${k}`, '/boot/vmlinuz');
    a.symlink(`initrd.img-${k}`, '/boot/initrd.img');
  }
  a.mkdirp(`/usr/lib/modules/${k}/kernel`);   // /lib は usr/lib へのリンク
  /* タイムゾーン。/etc/localtime は /usr/share/zoneinfo のファイルへのリンク */
  for (const z of ['Asia/Tokyo', 'UTC', 'America/New_York', 'Europe/London']) put(`/usr/share/zoneinfo/${z}`, 'TZif2\n');
  a.symlink(`/usr/share/zoneinfo/${rt.sys.timezone}`, '/etc/localtime');
  if (!rhel) put('/etc/timezone', `${rt.sys.timezone}\n`);
  /* EFI システムパーティション（/boot/efi、vfat）。UEFI は EFI/ubuntu/shimx64.efi を動かし、それが grubx64.efi を動かす。
     fmask=0077・dmask=0077 でマウントしているので、root しか読めない */
  const efi = rhel ? 'rocky' : 'ubuntu';
  for (const f of [`EFI/${efi}/shimx64.efi`, `EFI/${efi}/grubx64.efi`, `EFI/${efi}/mmx64.efi`, `EFI/${efi}/BOOTX64.CSV`, 'EFI/BOOT/BOOTX64.EFI', 'EFI/BOOT/fbx64.efi', 'EFI/BOOT/mmx64.efi']) put(`/boot/efi/${f}`, 'MZ\n', 0o700);
  put(`/boot/efi/EFI/${efi}/grub.cfg`, `search.fs_uuid 325d750c-571f-42f3-a86c-2a8e66682a8e root\nset prefix=($root)'/boot/grub'\nconfigfile $prefix/grub.cfg\n`, 0o700);
  for (const d of ['/boot/efi', '/boot/efi/EFI', `/boot/efi/EFI/${efi}`, '/boot/efi/EFI/BOOT']) a.setMeta(d, { mode: 0o700 });
  if (!rhel) {
    for (const [name, body] of Object.entries(GRUB_D)) put(`/etc/grub.d/${name}`, body, 0o755);
    put('/etc/grub.d/README', 'All executable files in this directory are processed in shell expansion order.\n\n  00_*: Reserved for 00_header.\n  10_*: Native boot entries.\n  20_*: Third party apps (e.g. memtest86+).\n\nThe number namespace in-between is configurable by system installer and/or\nadministrator.  For example, you can add an entry to boot another OS as\n01_otheros, 11_otheros, etc, depending on the position you want it to occupy in\nthe menu; and then adjust the default setting via /etc/default/grub.\n');
  }
  put('/etc/default/grub', rhel ? 'GRUB_TIMEOUT=5\nGRUB_DISTRIBUTOR="$(sed \'s, release .*$,,g\' /etc/system-release)"\nGRUB_DEFAULT=saved\nGRUB_CMDLINE_LINUX="crashkernel=1G-4G:192M,4G-64G:256M,64G-:512M"\n' : GRUB_DEFAULT);
  put(rhel ? '/boot/grub2/grub.cfg' : '/boot/grub/grub.cfg', grubCfg(rt), rhel ? 0o600 : 0o444);
  if (!rhel) put('/boot/grub/grubenv', '# GRUB Environment Block\n');
}

function updateGrub(rt: LinuxRuntime, ctx: Ctx, mkconfig: boolean): number {
  const p = parse(ctx.args, ['o']);
  const rhel = rt.sys.distro === 'rhel';
  if (rt.identity()?.uid !== 0) return fail(ctx, rhel ? '/usr/sbin/grub2-probe: error: failed to get canonical path of `/dev/sda1\'.' : '/usr/sbin/grub-probe: error: failed to get canonical path of `/dev/root\'.');
  const k = kernel(rt);
  const target = mkconfig ? p.values.get('o') : '/boot/grub/grub.cfg';
  const text = `${rhel ? '' : "Sourcing file `/etc/default/grub'\n"}Generating grub configuration file ...\nFound linux image: /boot/vmlinuz-${k}\nFound initrd image: /boot/${rhel ? `initramfs-${k}.img` : `initrd.img-${k}`}\ndone\n`;
  if (!target) { out(ctx, grubCfg(rt)); ctx.stderr.write(text); return 0; }   // grub2-mkconfig は -o が無ければ画面に出す
  rt.adapter.put(target, grubCfg(rt));
  ctx.stderr.write(text);
  return 0;
}

export function registerPower(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('reboot', async (ctx) => power(rt, ctx, 'reboot'));
  for (const n of ['poweroff', 'halt']) a.define(n, async (ctx) => power(rt, ctx, 'poweroff'));
  a.define('shutdown', async (ctx) => shutdown(rt, ctx));
  a.define('wall', async (ctx) => {
    const msg = ctx.args.join(' ') || ((await ctx.stdin?.readAll()) ?? '').trim();
    return out(ctx, `\nBroadcast message from ${rt.effectiveUser}@${rt.hostname} (pts/0) (${formatDate(clockNow(), rt.sys.timezone)}):\n\n${msg}\n\n`), 0;
  });
  /* telinit 3・init 3: 昔のランレベルの番号で、ターゲットを切り替える（systemctl isolate と同じ） */
  const LEVEL_TARGET: Record<string, string> = { 0: 'poweroff', 1: 'rescue.target', s: 'rescue.target', S: 'rescue.target', 2: 'multi-user.target', 3: 'multi-user.target', 4: 'multi-user.target', 5: 'graphical.target', 6: 'reboot' };
  for (const name of ['telinit', 'init']) a.define(name, async (ctx) => {
    const lv = ctx.args[0];
    if (!lv || !LEVEL_TARGET[lv]) return fail(ctx, `${name}: ${lv ? `invalid runlevel '${lv}'` : 'too few arguments'}`, 1);
    if (rt.identity()?.uid !== 0) return fail(ctx, `Failed to ${LEVEL_TARGET[lv].endsWith('.target') ? 'isolate' : LEVEL_TARGET[lv]}: Access denied`, 1);
    const t = LEVEL_TARGET[lv];
    if (t === 'reboot' || t === 'poweroff') return rt.invoke(ctx, ['systemctl', t]);
    return rt.invoke(ctx, ['systemctl', 'isolate', t]);
  });
  a.define('runlevel', async (ctx) => (out(ctx, `${rt.sys.prevTarget ? RUNLEVEL[rt.sys.prevTarget] ?? 'N' : 'N'} ${RUNLEVEL[rt.sys.target] ?? '5'}\n`), 0));
  a.define('systemd-analyze', async (ctx) => {
    const sub = ctx.args[0] ?? 'time';
    if (sub === 'blame') return out(ctx, [...rt.services().keys()].map((u, i) => `${String(1200 - i * 180).padStart(5)}ms ${u}.service`).join('\n') + '\n'), 0;
    if (sub === 'critical-chain') {
      const chain = [[rt.sys.target, '@5.301s'], ['multi-user.target', '@5.299s'], [`${rt.sys.distro === 'rhel' ? 'sshd' : 'ssh'}.service`, '@4.281s +1.017s'], ['network.target', '@4.270s'],
        ['systemd-networkd.service', '@3.810s +458ms'], ['systemd-udevd.service', '@1.234s +587ms'], ['systemd-journald.socket', '@902ms'], ['system.slice', '@890ms'], ['-.slice', '@890ms']]
        .filter(([u], i) => i === 0 || u !== rt.sys.target);
      return out(ctx, 'The time when unit became active or started is printed after the "@" character.\nThe time the unit took to start is printed after the "+" character.\n\n'
        + chain.map(([u, t], i) => `${i ? `${'  '.repeat(i - 1)}└─` : ''}${u} ${t}`).join('\n') + '\n'), 0;
    }
    return out(ctx, `Startup finished in 2.108s (kernel) + 5.328s (userspace) = 7.436s \n${rt.sys.target} reached after 5.301s in userspace.\n`), 0;
  });
  /* grub-install: ブートローダーそのものを、ディスク（UEFI なら /boot/efi）に書き込み直す */
  a.define(rt.sys.distro === 'rhel' ? 'grub2-install' : 'grub-install', async (ctx) => {
    if (rt.identity()?.uid !== 0) return fail(ctx, `${rt.sys.distro === 'rhel' ? 'grub2-install' : 'grub-install'}: error: failed to get canonical path of \`/boot/efi'.`);
    return out(ctx, 'Installing for x86_64-efi platform.\nInstallation finished. No error reported.\n'), 0;
  });
  if (rt.sys.distro === 'ubuntu') {
    a.define('update-grub', async (ctx) => updateGrub(rt, ctx, false));
    /* update-grub は、中で grub-mkconfig -o /boot/grub/grub.cfg を動かしているだけ */
    a.define('grub-mkconfig', async (ctx) => updateGrub(rt, ctx, true));
  }
  else a.define('grub2-mkconfig', async (ctx) => updateGrub(rt, ctx, true));
  a.define('hwclock', async (ctx) => {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'hwclock: Cannot access the Hardware Clock via any known method.\nhwclock: Use the --verbose option to see the details of our search for an access method.');
    /* --systohc（システムの時計を、基板の時計へ）・--hctosys（逆）は黙って合わせる */
    if (ctx.args.some((x) => ['--systohc', '-w', '--hctosys', '-s'].includes(x))) return 0;
    return out(ctx, formatDate(clockNow(), rt.sys.timezone, '%Y-%m-%d %H:%M:%S.123456%z').replace(/(\d\d)(\d\d)$/, '$1:$2') + '\n'), 0;
  });
}
