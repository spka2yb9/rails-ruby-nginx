/* 教材で足す・差し替えるコマンドを登録し、マシンを起動した状態にする
   ------------------------------------------------------------------
   起動の順番:
     コマンドの登録 → パッケージを入れる（入っていないもののコマンドは隠す）→
     /usr/bin にコマンドのファイルを置く → ディスク・cron・ネットワークの設定ファイル →
     有効なサービスを起動 → ログインセッション → 教材の指定（止めておくサービス・暴走プロセス）→
     ここまでのジャーナルを起動した時刻に並べ直し、/var/log へ書き出す */
import type { LinuxEnv, LinuxRuntime } from '../runtime';
import { SETUID } from '../system';
import { registerAccounts } from './accounts';
import { atCommands, bootCron, registerCron } from './cron';
import { registerArchive } from './archive';
import { bootDisks, registerDisks } from './disks';
import { registerEditors } from './editors';
import { registerFiles } from './files';
import { registerMisc } from './misc';
import { registerNet } from './net';
import { bootPackages, registerPackages } from './packages';
import { bootAttacks, bootLogs, registerLogs } from './logs';
import { registerProcs } from './procs';
import { registerCopying } from './copying';
import { registerEncoding } from './encoding';
import { registerFilters } from './filters';
import { bootLibs, registerLibs } from './libs';
import { registerLvm } from './lvm';
import { bootVirt, registerVirt } from './virt';
import { registerGpg } from './gpg';
import { registerHardware } from './hardware';
import { registerModules } from './modules';
import { registerScript } from './script';
import { registerStorage } from './storage';
import { registerShell } from './shell';
import { bootSsh, registerSsh } from './ssh';
import { registerText } from './text';
import { bootMachine, registerPower } from './power';
import { registerSystemd } from './systemd';

/* /etc/services（netbase）。ポート番号とサービス名の対応。よく使うものだけ */
const SERVICES_FILE = `# Network services, Internet style
#
# Updated from https://www.iana.org/assignments/service-names-port-numbers/service-names-port-numbers.xhtml .
#
# New ports will be added on request if they have been officially assigned
# by IANA and used in the real-world or are needed by a debian package.
# If you need a huge list of used numbers please install the nmap package.

tcpmux		1/tcp				# TCP port service multiplexer
echo		7/tcp
echo		7/udp
ftp-data	20/tcp
ftp		21/tcp
ssh		22/tcp				# SSH Remote Login Protocol
telnet		23/tcp
smtp		25/tcp		mail
domain		53/tcp				# Domain Name Server
domain		53/udp
http		80/tcp		www		# WorldWideWeb HTTP
pop3		110/tcp		pop-3		# POP version 3
ntp		123/udp				# Network Time Protocol
imap2		143/tcp		imap		# Interim Mail Access P 2 and 4
snmp		161/tcp				# Simple Net Mgmt Protocol
snmp		161/udp
snmp-trap	162/tcp		snmptrap	# Traps for SNMP
snmp-trap	162/udp		snmptrap
ldap		389/tcp			# Lightweight Directory Access Protocol
https		443/tcp				# http protocol over TLS/SSL
https		443/udp				# HTTP/3
submissions	465/tcp		ssmtp smtps urd # Submission over TLS [RFC8314]
syslog		514/udp
submission	587/tcp				# Submission [RFC4409]
ldaps		636/tcp				# LDAP over SSL
imaps		993/tcp				# IMAP over SSL
pop3s		995/tcp				# POP-3 over SSL
mysql		3306/tcp
postgresql	5432/tcp		postgres	# PostgreSQL Database
http-alt	8080/tcp	webcache	# WWW caching service
`;

export async function registerAll(rt: LinuxRuntime, env: LinuxEnv): Promise<void> {
  await registerEditors(rt);
  await registerFiles(rt);
  registerAccounts(rt);
  registerSystemd(rt);
  registerProcs(rt);
  registerPackages(rt);
  const netTools = await registerNet(rt);
  registerDisks(rt);
  registerArchive(rt);
  registerCron(rt);
  registerMisc(rt);
  registerScript(rt);
  registerHardware(rt);
  registerEncoding(rt);
  await registerFilters(rt);
  registerCopying(rt);
  registerLibs(rt);
  registerLvm(rt);
  registerVirt(rt);
  registerGpg(rt);
  registerModules(rt);
  registerStorage(rt);
  registerLogs(rt);
  registerPower(rt);
  registerSsh(rt);
  await registerText(rt);
  await registerShell(rt);

  await bootPackages(rt, env.packages ?? [], { ...netTools, ...atCommands(rt) });
  installBinaries(rt);
  bootDisks(rt, env.disks ?? []);
  bootCron(rt);
  bootNetworkFiles(rt);
  bootSsh(rt);
  bootLibs(rt);
  bootVirt(rt);
  bootMachine(rt, env);
  await bootLogs(rt);
  if (env.attacks) bootAttacks(rt);
}

/* which ls が /usr/bin/ls を返し、ls -l /usr/bin/passwd に SUID が見えるように、
   コマンドごとに実装を指す仮想実行ファイルを置く。/bin は Ubuntu と同じく usr/bin へのリンク。 */
function installBinaries(rt: LinuxRuntime): void {
  const a = rt.adapter;
  const commands = a.commandNames().filter((name) => a.has(name));
  for (const name of new Set([...commands, 'bash', 'sh'])) {
    const path = `/usr/bin/${name}`;
    if (a.meta(path)) continue;
    a.put(path, `\x7fELF\nCOMMAND ${name}\n# 仮想Linuxに組み込まれたコマンド\n`);
    a.setMeta(path, { mode: SETUID.includes(name) ? 0o4755 : 0o755 });
  }
  for (const [link, to] of [['/bin', 'usr/bin'], ['/sbin', 'usr/sbin'], ['/lib', 'usr/lib']]) {
    const m = a.meta(link, false);
    if (m?.type === 'symlink') continue;
    if (m?.type === 'directory' && a.entries(link).length) continue;   // 中身があれば触らない
    try { a.rmdir(link); } catch { /* 無ければそのまま */ }
    a.mkdirp(`/${to}`);
    a.symlink(to, link);
  }
}

function bootNetworkFiles(rt: LinuxRuntime): void {
  const a = rt.adapter;
  const rhel = rt.sys.distro === 'rhel';
  a.put('/etc/resolv.conf', rhel
    ? '# Generated by NetworkManager\nnameserver 192.168.1.1\n'
    : '# This is /run/systemd/resolve/stub-resolv.conf managed by man:systemd-resolved(8).\n# Do not edit.\n\nnameserver 127.0.0.53\noptions edns0 trust-ad\nsearch .\n');
  a.put('/etc/nsswitch.conf', '# 名前を引く順番。hosts は、まず files（/etc/hosts）、次に dns\npasswd:         files\ngroup:          files\nshadow:         files\nhosts:          files dns\n');
  a.put('/etc/services', SERVICES_FILE);
  if (rhel) {
    a.put('/etc/NetworkManager/system-connections/eth0.nmconnection', `[connection]\nid=eth0\ntype=ethernet\ninterface-name=eth0\n\n[ipv4]\nmethod=auto\n`);
  } else {
    a.put('/etc/netplan/50-cloud-init.yaml', 'network:\n  version: 2\n  ethernets:\n    eth0:\n      dhcp4: true\n');
    a.setMeta('/etc/netplan/50-cloud-init.yaml', { mode: 0o600 });   // netplan は、ほかの人が読めると文句を言う
  }
  a.mkdirp('/usr/lib/systemd/system');
  for (const t of ['multi-user', 'graphical', 'rescue', 'emergency']) a.put(`/usr/lib/systemd/system/${t}.target`, `[Unit]\nDescription=${t}\n`);
  a.symlink(`/usr/lib/systemd/system/${rhel ? 'multi-user' : 'graphical'}.target`, '/etc/systemd/system/default.target');
}
