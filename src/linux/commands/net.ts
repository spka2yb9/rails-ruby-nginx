/* ネットワーク: ip / ifconfig / ss / netstat / ping / traceroute / tracepath / dig / host / nslookup /
   getent hosts / curl / wget / hostname / hostnamectl / netplan / nc / lsof / nmap / resolvectl / ufw
   （ssh・scp・ssh-copy-id は ssh.ts）
   ------------------------------------------------------------------
   実際のネットワークには一切出ない。名前は /etc/hosts → SystemState.dns の順に引く。
   curl localhost は、動いている Web サーバーのドキュメントルートからファイルを返す。 */
import { now as clockNow } from '../clock';
import { allowed } from '../perm';
import type { LinuxRuntime } from '../runtime';
import { formatDate } from '../sys';
import { ipv6Off } from './hardware';
import { portOwner } from './systemd';
import { machineId } from './virt';
import { fail, out, parse, type Ctx } from './util';

const MAC = '52:54:00:12:34:56';
const V6 = 'fe80::5054:ff:fe12:3456';
export const SERVICES: Record<number, string> = { 21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 53: 'domain', 80: 'http', 110: 'pop3', 123: 'ntp', 143: 'imap2', 443: 'https', 993: 'imaps', 3306: 'mysql', 5432: 'postgresql', 8080: 'http-alt' };
const REVERSE: Record<string, string> = { '93.184.215.14': 'example.com', '8.8.8.8': 'dns.google', '127.0.0.1': 'localhost' };
const isIp = (s: string) => /^\d+\.\d+\.\d+\.\d+$/.test(s);

function hostsFile(rt: LinuxRuntime): Array<[string, string[]]> {
  return (rt.adapter.peek('/etc/hosts') ?? '').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean)
    .map((l) => { const [ip, ...names] = l.split(/\s+/); return [ip, names] as [string, string[]]; });
}

/* DNS だけに聞く（dig / host / nslookup） */
const dnsLookup = (rt: LinuxRuntime, name: string) => (name === 'localhost' ? '127.0.0.1' : rt.sys.dns[name.replace(/\.$/, '')] ?? null);

/* /etc/hosts → DNS（ping / curl / getent） */
export function resolve(rt: LinuxRuntime, name: string): string | null {
  if (isIp(name)) return name;
  const hit = hostsFile(rt).find(([ip, names]) => isIp(ip) && names.includes(name));
  return hit ? hit[0] : dnsLookup(rt, name);
}

/* 自分のアドレス（ip addr add で足したものも） */
export const myAddrs = (rt: LinuxRuntime) => [rt.sys.ip, ...rt.sys.extraAddrs.map((a) => a.split('/')[0])];
export const local = (rt: LinuxRuntime, ip: string) => ip.startsWith('127.') || myAddrs(rt).includes(ip);
/* eth0 を止めていたら、自分のほかには届かない */
const reachable = (rt: LinuxRuntime, ip: string) => local(rt, ip) || (rt.sys.linkUp && (ip === rt.sys.gateway || ['8.8.8.8', '1.1.1.1'].includes(ip) || Object.values(rt.sys.dns).includes(ip)));
const rtt = (rt: LinuxRuntime, ip: string) => (local(rt, ip) ? 0.04 : ip === rt.sys.gateway ? 0.45 : 12.3);
const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((r) => { const t = setTimeout(r, ms); signal.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });

function ipCmd(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  const [obj = 'help'] = p.operands;
  const v4 = p.flags.has('4'), v6 = p.flags.has('6'), brief = p.flags.has('b') || p.flags.has('br');
  const ip = rt.sys.ip;
  const up = rt.sys.linkUp;
  const flags = up ? '<BROADCAST,MULTICAST,UP,LOWER_UP>' : '<BROADCAST,MULTICAST>';
  const extras = rt.sys.extraAddrs;
  if (/^a(ddr(ess)?)?$/.test(obj)) {
    /* ip addr add 192.168.1.20/24 dev eth0。すぐ効くが、reboot すると消える（ずっと使うなら netplan） */
    const verb = p.operands[1];
    if (verb === 'add' || verb === 'del' || verb === 'delete') {
      if (rt.identity()?.uid !== 0) return fail(ctx, 'RTNETLINK answers: Operation not permitted', 2);
      const cidr = p.operands[2] ?? '';
      const dev = p.operands[p.operands.indexOf('dev') + 1];
      if (!/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(cidr) || p.operands.indexOf('dev') < 0) return fail(ctx, 'Usage: ip address {add|change|replace} IFADDR dev IFNAME', 1);
      if (dev !== 'eth0' && dev !== 'lo') return fail(ctx, 'Cannot find device "' + dev + '"', 1);
      const have = cidr.split('/')[0] === rt.sys.ip || extras.includes(cidr);
      if (verb === 'add') {
        if (have) return fail(ctx, 'RTNETLINK answers: File exists', 2);
        extras.push(cidr);
      } else {
        if (!extras.includes(cidr)) return fail(ctx, 'RTNETLINK answers: Cannot assign requested address', 2);
        rt.sys.extraAddrs = extras.filter((x) => x !== cidr);
      }
      return 0;
    }
    const six = !ipv6Off(rt);
    if (brief) return out(ctx, `lo               UNKNOWN        127.0.0.1/8 ${six ? '::1/128 ' : ''}\neth0             ${up ? 'UP  ' : 'DOWN'}           ${[`${ip}/24`, ...extras].join(' ')} ${six ? `${V6}/64 ` : ''}\n`), 0;
    const dev = p.operands[2] ?? (p.operands[1] === 'show' ? undefined : undefined);
    let text = '';
    if (!dev || dev === 'lo') {
      text += '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n';
      if (!v4 && !v6) text += '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n';
      if (!v6) text += '    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n';
      if (!v4 && !ipv6Off(rt)) text += '    inet6 ::1/128 scope host noprefixroute \n       valid_lft forever preferred_lft forever\n';
    }
    if (!dev || dev === 'eth0') {
      text += `2: eth0: ${flags} mtu 1500 qdisc fq_codel state ${up ? 'UP' : 'DOWN'} group default qlen 1000\n`;
      if (!v4 && !v6) text += `    link/ether ${MAC} brd ff:ff:ff:ff:ff:ff\n    altname enp0s3\n`;
      if (!v6) text += `    inet ${ip}/24 metric 100 brd ${ip.replace(/\.\d+$/, '.255')} scope global dynamic eth0\n       valid_lft 85680sec preferred_lft 85680sec\n`;
      if (!v6) for (const x of extras) text += `    inet ${x} scope global secondary eth0\n       valid_lft forever preferred_lft forever\n`;
      if (!v4 && !ipv6Off(rt)) text += `    inet6 ${V6}/64 scope link \n       valid_lft forever preferred_lft forever\n`;
    }
    if (dev && dev !== 'lo' && dev !== 'eth0') return fail(ctx, `Device "${dev}" does not exist.`);
    return out(ctx, text), 0;
  }
  if (/^r(o(ute)?)?$/.test(obj)) {
    if (['add', 'del', 'change', 'replace'].includes(p.operands[1] ?? '')) return rt.identity()?.uid === 0 ? fail(ctx, '\x1b[2m[学習環境] 経路（ルート）の変更はできません\x1b[0m') : fail(ctx, 'RTNETLINK answers: Operation not permitted', 2);
    if (!up) return out(ctx, ''), 0;   // eth0 を止めると、eth0 を通る経路は全部消える
    return out(ctx, `default via ${rt.sys.gateway} dev eth0 proto ${rt.sys.ip === '192.168.1.10' ? 'dhcp' : 'static'} src ${ip} metric 100 \n${ip.replace(/\.\d+$/, '.0')}/24 dev eth0 proto kernel scope link src ${ip} metric 100 \n`), 0;
  }
  if (/^l(ink)?$/.test(obj)) {
    /* ip link set eth0 down / up */
    if (p.operands[1] === 'set') {
      if (rt.identity()?.uid !== 0) return fail(ctx, 'RTNETLINK answers: Operation not permitted', 2);
      const dev = p.operands[2];
      const state = p.operands.find((x) => x === 'up' || x === 'down');
      if (dev !== 'eth0' && dev !== 'lo') return fail(ctx, `Cannot find device "${dev ?? ''}"`, 1);
      if (!state) return fail(ctx, 'Usage: ip link set DEVICE { up | down }', 1);
      if (dev === 'eth0') rt.sys.linkUp = state === 'up';
      if (dev === 'eth0' && state === 'down') ctx.stderr.write('\x1b[2m[学習環境] 本物のサーバーに ssh で入っているなら、この瞬間に接続が切れて、ネットワークからは二度と戻れません（サーバーの前まで行って直すことになります）\x1b[0m\n');
      return 0;
    }
    return out(ctx, '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n'
      + `2: eth0: ${flags} mtu 1500 qdisc fq_codel state ${up ? 'UP' : 'DOWN'} mode DEFAULT group default qlen 1000\n    link/ether ${MAC} brd ff:ff:ff:ff:ff:ff\n    altname enp0s3\n`), 0;
  }
  return fail(ctx, 'Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\nwhere  OBJECT := { address | link | route | neigh | ... }', obj === 'help' ? 255 : 1);
}

function ifconfig(rt: LinuxRuntime, ctx: Ctx): number {
  return out(ctx, `eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500\n        inet ${rt.sys.ip}  netmask 255.255.255.0  broadcast ${rt.sys.ip.replace(/\.\d+$/, '.255')}\n        inet6 ${V6}  prefixlen 64  scopeid 0x20<link>\n        ether ${MAC}  txqueuelen 1000  (Ethernet)\n\n`
    + 'lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536\n        inet 127.0.0.1  netmask 255.0.0.0\n        inet6 ::1  prefixlen 128  scopeid 0x10<host>\n        loop  txqueuelen 1000  (Local Loopback)\n\n'), 0;
}

interface Sock { proto: 'tcp' | 'udp'; state: string; local: string; port: number; peer: string; proc?: string; pid?: number }

/* ssh -L のトンネルのうち、開けた ssh がまだ動いているもの */
export const liveForwards = (rt: LinuxRuntime) => rt.sys.forwards.filter((f) => f.pid === undefined || rt.sys.procs.some((p) => p.pid === f.pid));

function sockets(rt: LinuxRuntime): Sock[] {
  const list: Sock[] = [];
  for (const [name, def] of rt.services()) {
    if (rt.sys.services.get(name)?.active !== 'active') continue;
    const main = rt.sys.procs.find((p) => p.unit === name);
    for (const port of def.ports ?? []) {
      if (port.addr.startsWith('[') && ipv6Off(rt)) continue;   // ipv6.disable=1 で起動すると、IPv6 では待ち受けない
      list.push({ proto: port.proto, state: port.proto === 'tcp' ? 'LISTEN' : 'UNCONN', local: port.addr === '127.0.0.53' ? '127.0.0.53%lo' : port.addr, port: port.port,
        peer: port.addr.startsWith('[') ? '[::]:*' : '0.0.0.0:*', proc: main ? main.command.split(/[\s:]/)[0].split('/').pop() : name, pid: main?.pid });
    }
  }
  for (const f of liveForwards(rt)) {
    list.push({ proto: 'tcp', state: 'LISTEN', local: '127.0.0.1', port: f.port, peer: '0.0.0.0:*', proc: 'ssh', pid: f.pid });
    if (!ipv6Off(rt)) list.push({ proto: 'tcp', state: 'LISTEN', local: '[::1]', port: f.port, peer: '[::]:*', proc: 'ssh', pid: f.pid });
  }
  /* 自分がログインしている ssh の接続 */
  const sshd = rt.sys.procs.find((p) => p.command.startsWith('sshd: ') && p.command.includes('@pts'));
  if (sshd) list.push({ proto: 'tcp', state: 'ESTAB', local: rt.sys.ip, port: 22, peer: `${rt.sys.clientIp}:52814`, proc: 'sshd', pid: sshd.pid });
  return list;
}

function ss(rt: LinuxRuntime, ctx: Ctx, netstat: boolean): number {
  const f = parse(ctx.args).flags;
  const root = rt.identity()?.uid === 0;
  let list = sockets(rt);
  /* netstat -r は経路の表（route -n と同じ） */
  if (netstat && f.has('r')) return out(ctx, `Kernel IP routing table\nDestination     Gateway         Genmask         Flags   MSS Window  irtt Iface\n0.0.0.0         ${rt.sys.gateway.padEnd(15)} 0.0.0.0         UG        0 0          0 eth0\n192.168.1.0     0.0.0.0         255.255.255.0   U         0 0          0 eth0\n`), 0;
  /* ss -s は数だけ */
  if (!netstat && f.has('s')) {
    const tcp = list.filter((x) => x.proto === 'tcp'), udp = list.filter((x) => x.proto === 'udp');
    const v6 = (xs: Sock[]) => xs.filter((x) => x.local.startsWith('[')).length;
    return out(ctx, `Total: ${150 + list.length}\nTCP:   ${tcp.length} (estab ${tcp.filter((x) => x.state === 'ESTAB').length}, closed 0, orphaned 0, timewait 0)\n\n`
      + `Transport Total     IP        IPv6\nRAW\t  0         0         0        \nUDP\t  ${udp.length}         ${udp.length - v6(udp)}         ${v6(udp)}        \nTCP\t  ${tcp.length}         ${tcp.length - v6(tcp)}         ${v6(tcp)}        \n`
      + `INET\t  ${list.length}         ${list.length - v6(list)}         ${v6(list)}        \nFRAG\t  0         0         0        \n`), 0;
  }
  if (f.has('t') && !f.has('u')) list = list.filter((s) => s.proto === 'tcp');
  if (f.has('u') && !f.has('t')) list = list.filter((s) => s.proto === 'udp');
  if (f.has('l')) list = list.filter((s) => s.state !== 'ESTAB');
  else if (!f.has('a')) list = list.filter((s) => s.state === 'ESTAB');
  const port = (s: Sock) => (f.has('n') ? String(s.port) : SERVICES[s.port] ?? String(s.port));
  /* プロセスが見えるのは、root か、自分のプロセス */
  const mine = (s: Sock) => root || rt.sys.procs.find((p) => p.pid === s.pid)?.user === rt.effectiveUser;
  const who = (s: Sock) => (f.has('p') && s.pid && mine(s) ? `users:(("${s.proc}",pid=${s.pid},fd=${s.port === 22 ? 3 : s.proc === 'ssh' ? 4 : 6}))` : '');
  if (netstat) {
    let text = `Active Internet connections${f.has('l') ? ' (only servers)' : ''}\nProto Recv-Q Send-Q Local Address           Foreign Address         State      ${f.has('p') ? ' PID/Program name' : ''}\n`;
    for (const s of list) {
      const addr = `${s.local.replace('%lo', '').replace(/^\[::\]$/, ':::').replace('*', '0.0.0.0')}${s.local.startsWith('[') ? '' : ':'}${port(s)}`;
      const peer = s.state === 'ESTAB' ? s.peer : s.local.startsWith('[') ? ':::*' : '0.0.0.0:*';
      text += `${(s.proto + (s.local.startsWith('[') ? '6' : '')).padEnd(5)} ${'0'.padStart(6)} ${'0'.padStart(6)} ${addr.padEnd(23)} ${peer.padEnd(23)} ${(s.state === 'ESTAB' ? 'ESTABLISHED' : s.proto === 'udp' ? '' : 'LISTEN').padEnd(11)}${f.has('p') ? (s.pid && mine(s) ? `${s.pid}/${s.proc}` : '-') : ''}\n`;
    }
    return out(ctx, text), 0;
  }
  const rows = list.map((s) => [s.proto === 'tcp' && !f.has('t') ? 'tcp' : s.proto === 'udp' && !f.has('u') ? 'udp' : '', s.state, '0', s.state === 'LISTEN' ? (s.port === 80 ? '511' : '4096') : '0', `${s.local}:${port(s)}`, s.peer, who(s)]);
  const showNetid = !(f.has('t') || f.has('u')) || (f.has('t') && f.has('u'));
  const head = [showNetid ? 'Netid' : '', 'State', 'Recv-Q', 'Send-Q', 'Local Address:Port', 'Peer Address:Port', 'Process'];
  const cols = [head, ...rows].map((r) => (showNetid ? r : r.slice(1)));
  const w = cols[0].map((_, i) => Math.max(...cols.map((r) => r[i].length)));
  return out(ctx, cols.map((r) => r.map((v, i) => (i === 4 - (showNetid ? 0 : 1) ? v.padStart(w[i]) : v.padEnd(w[i]))).join('  ').trimEnd()).join('\n') + '\n'), 0;
}

async function ping(rt: LinuxRuntime, ctx: Ctx, six = false): Promise<number> {
  const p = parse(ctx.args, ['c', 'i', 'W', 'w']);
  const host = p.operands[0];
  if (!host) return fail(ctx, 'ping: usage error: Destination address required', 1);
  /* -6（ping6）: IPv6 で。相手は自分（::1）と、IPv6 のアドレスを持つ相手だけ */
  if (six || p.flags.has('6') || host.includes(':')) {
    const v6 = host === '::1' || host === 'localhost' || host === 'ip6-localhost' ? '::1' : host.includes(':') ? host : host.includes('example.com') ? '2606:2800:21f:cb07:6820:80da:af6b:8b2c' : null;
    if (!v6) return fail(ctx, `ping: ${host}: Address family for hostname not supported`, 2);
    if (ipv6Off(rt)) return fail(ctx, 'ping: connect: Cannot assign requested address', 2);
    if (v6 !== '::1' && (!rt.sys.linkUp || v6 !== '2606:2800:21f:cb07:6820:80da:af6b:8b2c')) return fail(ctx, 'ping: connect: Network is unreachable', 2);
    const n = Number(p.values.get('c') ?? (rt.isInteractive() ? Infinity : 4));
    out(ctx, `PING ${host}(${v6 === host ? host : `${host} (${v6})`}) 56 data bytes\n`);
    let k = 0;
    for (; k < n && !ctx.signal.aborted; k++) {
      if (k) await sleep(rt.isInteractive() ? 1000 : 0, ctx.signal);
      if (ctx.signal.aborted) break;
      out(ctx, `64 bytes from ${v6}: icmp_seq=${k + 1} ttl=${v6 === '::1' ? 64 : 56} time=${v6 === '::1' ? '0.031' : '12.4'} ms\n`);
    }
    return out(ctx, `\n--- ${host} ping statistics ---\n${k} packets transmitted, ${k} received, 0% packet loss, time ${Math.max(0, k - 1) * 1001}ms\n`), 0;
  }
  const ip = resolve(rt, host);
  if (!ip) return fail(ctx, `ping: ${host}: Temporary failure in name resolution`, 2);
  if (!rt.sys.linkUp && !local(rt, ip)) return fail(ctx, 'ping: connect: Network is unreachable', 2);
  /* -c が無いと Ctrl+C まで続く（画面が無い実行では4回で止める） */
  const count = Number(p.values.get('c') ?? (rt.isInteractive() ? Infinity : 4));
  const wait = rt.isInteractive() ? Math.max(200, Number(p.values.get('i') ?? 1) * 1000) : 0;
  out(ctx, `PING ${host} (${ip}) 56(84) bytes of data.\n`);
  const times: number[] = [];
  let sent = 0;
  const same = local(rt, ip) || ip === rt.sys.gateway;
  const lan = ip.startsWith('192.168.1.');
  for (; sent < count && !ctx.signal.aborted; sent++) {
    if (sent) await sleep(wait, ctx.signal);
    if (ctx.signal.aborted) break;
    if (reachable(rt, ip)) {
      const t = rtt(rt, ip) * (1 + (sent % 3) * 0.04);
      times.push(t);
      out(ctx, `64 bytes from ${REVERSE[ip] && !isIp(host) ? `${host} (${ip})` : ip}: icmp_seq=${sent + 1} ttl=${same ? 64 : 56} time=${t < 1 ? t.toFixed(3) : t.toFixed(1)} ms\n`);
    } else if (lan) {
      out(ctx, `From ${rt.sys.ip} icmp_seq=${sent + 1} Destination Host Unreachable\n`);
    }
  }
  const loss = Math.round((1 - times.length / Math.max(1, sent)) * 100);
  let text = `\n--- ${host} ping statistics ---\n${sent} packets transmitted, ${times.length} received, ${loss}% packet loss, time ${Math.max(0, sent - 1) * 1001}ms\n`;
  if (times.length) text += `rtt min/avg/max/mdev = ${Math.min(...times).toFixed(3)}/${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(3)}/${Math.max(...times).toFixed(3)}/0.315 ms\n`;
  out(ctx, text);
  return times.length ? 0 : 1;
}

function traceroute(rt: LinuxRuntime, ctx: Ctx, tracepath: boolean): number {
  const tp = parse(ctx.args, ['m']);
  const host = tp.operands[0];
  const numeric = tp.flags.has('n');
  if (!host) return fail(ctx, `Usage: ${tracepath ? 'tracepath' : 'traceroute'} host`, 2);
  const ip = resolve(rt, host);
  if (!ip) return fail(ctx, `${host}: Name or service not known\nCannot handle "host" cmdline arg \`${host}' on position 1 (argc 1)`, 2);
  const hops: Array<[string, string, number] | null> = local(rt, ip) ? [[host, ip, 0.04]]
    : [['_gateway', rt.sys.gateway, 0.41], ['10.20.0.1', '10.20.0.1', 3.1], ['203.0.113.1', '203.0.113.1', 8.3],
      ...(reachable(rt, ip) ? [[REVERSE[ip] ?? ip, ip, 12.3] as [string, string, number]] : [null, null, null])];
  if (numeric) for (const h of hops) if (h) h[0] = h[1];
  if (tracepath) {
    return out(ctx, ` 1?: [LOCALHOST]                      pmtu 1500\n` + hops.map((h, i) => (h ? ` ${i + 1}:  ${h[0]} (${h[1]})`.padEnd(40) + `${h[2].toFixed(3)}ms` : ` ${i + 1}:  no reply`)).join('\n') + (reachable(rt, ip) ? `\n     Resume: pmtu 1500 hops ${hops.length} back ${hops.length}\n` : '\n     Too many hops: pmtu 1500\n')), 0;
  }
  return out(ctx, `traceroute to ${host} (${ip}), 30 hops max, 60 byte packets\n` + hops.map((h, i) => (h
    ? ` ${i + 1}  ${h[0]} (${h[1]})  ${h[2].toFixed(3)} ms  ${(h[2] * 0.97).toFixed(3)} ms  ${(h[2] * 0.95).toFixed(3)} ms`
    : ` ${i + 1}  * * *`)).join('\n') + '\n'), 0;
}

function dig(rt: LinuxRuntime, ctx: Ctx): number {
  const args = ctx.args.filter((a) => !a.startsWith('@') && !a.startsWith('+'));
  const server = ctx.args.find((a) => a.startsWith('@'))?.slice(1) ?? '127.0.0.53';
  const short = ctx.args.includes('+short');
  const reverse = args[0] === '-x';
  const name = (reverse ? args[1] : args.find((a) => !/^(A|AAAA|MX|NS|CNAME|TXT|PTR)$/i.test(a))) ?? '.';
  const type = reverse ? 'PTR' : (args.find((a) => /^(A|AAAA|MX|NS|CNAME|TXT)$/i.test(a)) ?? 'A').toUpperCase();
  const q = reverse ? `${name.split('.').reverse().join('.')}.in-addr.arpa.` : `${name.replace(/\.$/, '')}.`;
  let answers: string[] = [];
  const ip = reverse ? null : dnsLookup(rt, name);
  if (reverse && REVERSE[name]) answers = [`${q}\t\t3600\tIN\tPTR\t${REVERSE[name]}.`];
  else if (ip && type === 'A') answers = [`${q}\t\t3600\tIN\tA\t${ip}`];
  else if (ip && type === 'AAAA' && name.includes('example.com')) answers = [`${q}\t\t3600\tIN\tAAAA\t2606:2800:21f:cb07:6820:80da:af6b:8b2c`];
  else if (ip && type === 'NS') answers = [`${q}\t\t86400\tIN\tNS\ta.iana-servers.net.`, `${q}\t\t86400\tIN\tNS\tb.iana-servers.net.`];
  else if (ip && type === 'MX') answers = [`${q}\t\t86400\tIN\tMX\t0 .`];
  const found = !!answers.length || !!ip;
  if (short) return out(ctx, answers.map((a) => a.split('\t').pop()).join('\n') + (answers.length ? '\n' : '')), 0;
  return out(ctx, `\n; <<>> DiG 9.18.28-0ubuntu0.24.04.1-Ubuntu <<>> ${ctx.args.join(' ')}\n;; global options: +cmd\n;; Got answer:\n`
    + `;; ->>HEADER<<- opcode: QUERY, status: ${found ? 'NOERROR' : 'NXDOMAIN'}, id: 41213\n;; flags: qr rd ra; QUERY: 1, ANSWER: ${answers.length}, AUTHORITY: ${found ? 0 : 1}, ADDITIONAL: 1\n\n`
    + `;; QUESTION SECTION:\n;${q}\t\t\tIN\t${type}\n\n`
    + (answers.length ? `;; ANSWER SECTION:\n${answers.join('\n')}\n\n` : found ? '' : `;; AUTHORITY SECTION:\n.\t\t\t86400\tIN\tSOA\ta.root-servers.net. nstld.verisign-grs.com. 2026093000 1800 900 604800 86400\n\n`)
    + `;; Query time: ${server === '127.0.0.53' ? 12 : 28} msec\n;; SERVER: ${server}#53(${server}) (UDP)\n;; WHEN: ${formatDate(clockNow(), rt.sys.timezone)}\n;; MSG SIZE  rcvd: 56\n\n`), 0;
}

function host(rt: LinuxRuntime, ctx: Ctx): number {
  const hp = parse(ctx.args, ['t', 'c', 'W', 'N']);
  const name = hp.operands[0];
  const type = hp.values.get('t')?.toUpperCase();
  if (!name) return fail(ctx, 'Usage: host [-aCdilrTvVw] [-c class] [-N ndots] [-t type] [-W time] hostname [server]', 1);
  if (isIp(name)) return REVERSE[name] ? (out(ctx, `${name.split('.').reverse().join('.')}.in-addr.arpa domain name pointer ${REVERSE[name]}.\n`), 0) : fail(ctx, `Host ${name.split('.').reverse().join('.')}.in-addr.arpa. not found: 3(NXDOMAIN)`);
  const ip = dnsLookup(rt, name);
  if (!ip) return fail(ctx, `Host ${name} not found: 3(NXDOMAIN)`);
  const ex = name.includes('example.com');
  if (type === 'A') return out(ctx, `${name} has address ${ip}\n`), 0;
  if (type === 'AAAA') return ex ? (out(ctx, `${name} has IPv6 address 2606:2800:21f:cb07:6820:80da:af6b:8b2c\n`), 0) : (out(ctx, `${name} has no AAAA record\n`), 0);
  if (type === 'MX') return out(ctx, ex ? `${name} mail is handled by 0 .\n` : `${name} has no MX record\n`), 0;
  if (type === 'NS') return out(ctx, ex ? `${name} name server a.iana-servers.net.\n${name} name server b.iana-servers.net.\n` : `${name} has no NS record\n`), 0;
  if (type) return out(ctx, `${name} has no ${type} record\n`), 0;
  return out(ctx, `${name} has address ${ip}\n` + (ex ? `${name} has IPv6 address 2606:2800:21f:cb07:6820:80da:af6b:8b2c\n${name} mail is handled by 0 .\n` : '')), 0;
}

function nslookup(rt: LinuxRuntime, ctx: Ctx): number {
  const name = parse(ctx.args).operands[0];
  if (!name) return fail(ctx, '\x1b[2m[学習環境] 対話モードの nslookup は使えません。nslookup ホスト名 と打ってください\x1b[0m');
  const ip = dnsLookup(rt, name);
  const head = 'Server:\t\t127.0.0.53\nAddress:\t127.0.0.53#53\n\n';
  if (!ip) return fail(ctx, `${head}** server can't find ${name}: NXDOMAIN`);
  return out(ctx, `${head}Non-authoritative answer:\nName:\t${name}\nAddress: ${ip}\n\n`), 0;
}

/* ---- curl / wget ---- */

interface Reply { status: number; reason: string; body: string; server: string; type: string }

function fetchUrl(rt: LinuxRuntime, url: string, method = 'GET'): { ip: string; host: string; port: number; path: string; reply?: Reply; error?: [number, string] } {
  const m = /^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/.exec(url);
  if (!m) return { ip: '', host: url, port: 0, path: '', error: [3, `URL rejected: Bad hostname`] };
  const [, scheme = 'http', host, portStr, path = '/'] = m;
  const port = Number(portStr ?? (scheme === 'https' ? 443 : 80));
  const ip = resolve(rt, host);
  if (!ip) return { ip: '', host, port, path, error: [6, `Could not resolve host: ${host}`] };
  if (!local(rt, ip)) {
    if (!reachable(rt, ip)) return { ip, host, port, path, error: [28, `Failed to connect to ${host} port ${port} after 10001 ms: Timeout was reached`] };
    const title = host.includes('example.com') ? 'Example Domain' : host;
    return { ip, host, port, path, reply: { status: 200, reason: 'OK', server: 'ECAcc (lac/55B2)', type: 'text/html; charset=UTF-8', body: `<!doctype html>\n<html>\n<head>\n    <title>${title}</title>\n</head>\n<body>\n<div>\n    <h1>${title}</h1>\n    <p>This domain is for use in illustrative examples in documents.</p>\n</div>\n</body>\n</html>\n` } };
  }
  /* ssh -L のトンネルに来たら、その先（相手から見た host:hostport）へ届ける。ここでは相手も自分自身 */
  const fw = ip.startsWith('127.') ? liveForwards(rt).find((f) => f.port === port) : undefined;
  if (fw && !['localhost', '127.0.0.1'].includes(fw.host)) return { ip, host, port, path, error: [52, 'Empty reply from server'] };
  const real = fw ? fw.hostport : port;
  const svc = portOwner(rt, real);
  if (!svc) return { ip, host, port, path, error: [fw ? 52 : 7, fw ? 'Empty reply from server' : `Failed to connect to ${host} port ${port} after 0 ms: Couldn't connect to server`] };
  if (real !== 80) return { ip, host, port, path, error: [1, 'Received HTTP/0.9 when not allowed'] };
  /* Web サーバーのドキュメントルート。ファイルが www-data（nginx ユーザー）に読めなければ 403 */
  const rhel = rt.sys.distro === 'rhel';
  const nginx = svc === 'nginx';
  const root = nginx && rhel ? '/usr/share/nginx/html' : '/var/www/html';
  const indexes = nginx ? (rhel ? ['index.html'] : ['index.html', 'index.nginx-debian.html']) : ['index.html'];
  const server = nginx ? `nginx/${rhel ? '1.20.1' : '1.24.0 (Ubuntu)'}` : `Apache/2.4.${rhel ? '62 (Rocky Linux)' : '58 (Ubuntu)'}`;
  const page = (status: number, reason: string) => ({ status, reason, server, type: 'text/html', body: `<html>\n<head><title>${status} ${reason}</title></head>\n<body>\n<center><h1>${status} ${reason}</h1></center>\n<hr><center>${server}</center>\n</body>\n</html>\n` });
  let file = rt.resolvePath('.' + decodeURIComponent(path.split('?')[0]), root);
  const worker = rt.identity(nginx ? (rhel ? 'nginx' : 'www-data') : rhel ? 'apache' : 'www-data') ?? { name: 'www-data', uid: 33, gid: 33, group: 'www-data', groups: ['www-data'] };
  let reply: Reply | undefined, why = '';
  if (rt.adapter.meta(file)?.type === 'directory') {
    const idx = indexes.map((i) => `${file.replace(/\/$/, '')}/${i}`).find((f) => rt.adapter.meta(f));
    if (idx) file = idx;
    else if (!nginx && rhel && file === root) file = '/usr/share/httpd/noindex/index.html';
    else { reply = page(nginx ? 403 : 404, nginx ? 'Forbidden' : 'Not Found'); why = `directory index of "${file.replace(/\/$/, '')}/" is forbidden`; }
  }
  if (!reply) {
    const m2 = rt.adapter.meta(file);
    if (!m2) { reply = page(404, 'Not Found'); why = `open() "${file}" failed (2: No such file or directory)`; }
    else if (!allowed(m2, worker, 4)) { reply = page(403, 'Forbidden'); why = `open() "${file}" failed (13: Permission denied)`; }
    else reply = { status: 200, reason: 'OK', server, type: 'text/html', body: rt.adapter.peek(file) ?? '' };
  }
  /* アクセスログは1回に1行。失敗したときは、理由をエラーログにも書く（本物の nginx と同じ形） */
  if (nginx) {
    const access = '/var/log/nginx/access.log', errors = '/var/log/nginx/error.log';
    const seen = (rt.adapter.peek(access) ?? '').split('\n').filter(Boolean).length;
    const d = formatDate(clockNow(), rt.sys.timezone, '%d/%b/%Y:%H:%M:%S %z');
    rt.adapter.put(access, (rt.adapter.peek(access) ?? '') + `127.0.0.1 - - [${d}] "${method} ${path} HTTP/1.1" ${reply.status} ${method === 'HEAD' ? 0 : reply.body.length} "-" "curl/8.5.0"\n`);
    if (why) {
      const pid = rt.sys.procs.find((x) => x.unit === 'nginx' && x.command.startsWith('nginx: worker'))?.pid ?? 0;
      const when = formatDate(clockNow(), rt.sys.timezone, '%Y/%m/%d %H:%M:%S');
      rt.adapter.put(errors, (rt.adapter.peek(errors) ?? '') + `${when} [error] ${pid}#${pid}: *${seen + 1} ${why}, client: 127.0.0.1, server: _, request: "${method} ${path} HTTP/1.1", host: "${host}"\n`);
    }
  }
  return { ip, host, port, path, reply };
}

function headers(r: Reply): string {
  return `HTTP/1.1 ${r.status} ${r.reason}\r\nServer: ${r.server}\r\nDate: ${formatDate(clockNow(), 'UTC', '%a, %d %b %Y %H:%M:%S GMT')}\r\nContent-Type: ${r.type}\r\nContent-Length: ${r.body.length}\r\nConnection: keep-alive\r\n\r\n`.replace(/\r/g, '');
}

function curl(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['o', 'X', 'H', 'w', 'd', 'A', 'm']);
  const url = p.operands[0];
  if (!url) return fail(ctx, "curl: try 'curl --help' or 'curl --manual' for more information", 2);
  const res = fetchUrl(rt, url, p.flags.has('I') || p.flags.has('head') ? 'HEAD' : 'GET');
  if (res.error) return p.flags.has('s') && !p.flags.has('S') ? res.error[0] : fail(ctx, `curl: (${res.error[0]}) ${res.error[1]}`, res.error[0]);
  const r = res.reply!;
  if (p.flags.has('I') || p.flags.has('head')) return out(ctx, headers(r)), 0;
  const body = (p.flags.has('i') ? headers(r) : '') + r.body;
  const outFile = p.values.get('o') ?? (p.flags.has('O') ? res.path.split('/').pop() || 'index.html' : undefined);
  if (outFile) {
    try { ctx.vfs.writeFile(rt.resolvePath(outFile, ctx.cwd), body); } catch { return fail(ctx, `curl: (23) Failure writing output to destination`, 23); }
    if (!p.flags.has('s')) ctx.stderr.write(`  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current\n                                 Dload  Upload   Total   Spent    Left  Speed\n100   ${r.body.length}  100   ${r.body.length}    0     0   123k      0 --:--:-- --:--:-- --:--:--  150k\n`);
    return 0;
  }
  return out(ctx, body), 0;
}

function wget(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['O']);
  const url = p.operands[0];
  if (!url) return fail(ctx, "wget: missing URL\nUsage: wget [OPTION]... [URL]...\n\nTry `wget --help' for more options.");
  const quiet = p.flags.has('q');
  const res = fetchUrl(rt, url);
  const now = formatDate(clockNow(), rt.sys.timezone, '%Y-%m-%d %H:%M:%S');
  const full = /^https?:\/\//.test(url) ? url : `http://${url}`;
  let log = `--${now}--  ${full}\n`;
  if (res.error?.[0] === 6) return fail(ctx, quiet ? '' : `${log}Resolving ${res.host} (${res.host})... failed: Name or service not known.\nwget: unable to resolve host address ‘${res.host}’`, 4);
  log += `Resolving ${res.host} (${res.host})... ${res.ip}\nConnecting to ${res.host} (${res.host})|${res.ip}|:${res.port}... `;
  if (res.error) return fail(ctx, quiet ? '' : `${log}failed: Connection refused.`, 4);
  const r = res.reply!;
  log += `connected.\nHTTP request sent, awaiting response... ${r.status} ${r.reason}\n`;
  if (r.status !== 200) return fail(ctx, quiet ? '' : `${log}${now} ERROR ${r.status}: ${r.reason}.`, 8);
  const name = p.values.get('O') ?? (res.path.split('/').pop() || 'index.html');
  /* -O - は、ファイルではなく標準出力へ */
  if (name === '-') ctx.stdout.write(r.body);
  else try { ctx.vfs.writeFile(rt.resolvePath(name, ctx.cwd), r.body); } catch { return fail(ctx, `${name}: Permission denied`, 3); }
  if (!quiet) ctx.stderr.write(`${log}Length: ${r.body.length} [${r.type}]\nSaving to: ‘${name}’\n\n${name.padEnd(20)}100%[===================>]  ${String(r.body.length).padStart(6)}  --.-KB/s    in 0s\n\n${now} (1.23 MB/s) - ‘${name}’ saved [${r.body.length}/${r.body.length}]\n\n`);
  return 0;
}

/* ---- netplan（Ubuntu のネットワーク設定。/etc/netplan/*.yaml） ---- */
interface Plan { dhcp: boolean; addrs: string[]; gateway?: string }

/* YAML のうち、eth0 の dhcp4・addresses・routes（to: default の via）・gateway4 だけを読む */
function readPlan(rt: LinuxRuntime): { plan?: Plan; error?: string; warnings: string[] } {
  const dir = '/etc/netplan';
  const files = rt.adapter.entries(dir).filter((e) => /\.ya?ml$/.test(e.name)).map((e) => e.name).sort();
  const warnings: string[] = [];
  const plan: Plan = { dhcp: false, addrs: [] };
  let seen = false;
  for (const name of files) {
    const path = `${dir}/${name}`;
    const m = rt.adapter.meta(path);
    if (m && m.mode & 0o077) warnings.push(`\n** (generate:1523): WARNING **: 12:00:00.000: Permissions for ${path} are too open. Netplan configuration should NOT be accessible by others.`);
    const text = rt.adapter.peek(path) ?? '';
    if (/\t/.test(text)) return { error: `${path}:1:1: Invalid YAML: tabs are not allowed for indent:\n${text.split('\n').find((l) => l.includes('\t')) ?? ''}\n^`, warnings };
    const lines = text.split('\n');
    const at = lines.findIndex((l) => /^\s+eth0:\s*$/.test(l));
    if (at < 0) continue;
    seen = true;
    const indent = lines[at].search(/\S/);
    let mode = '';
    for (const l of lines.slice(at + 1)) {
      if (l.trim() && l.search(/\S/) <= indent) break;
      const t = l.trim();
      const kv = /^([\w-]+):\s*(.*)$/.exec(t);
      if (kv) {
        mode = kv[1];
        if (kv[1] === 'dhcp4') plan.dhcp = /^(true|yes)$/.test(kv[2]);
        if (kv[1] === 'addresses' && kv[2].startsWith('[')) plan.addrs.push(...kv[2].replace(/[[\]\s]/g, '').split(',').filter(Boolean));
        if (kv[1] === 'gateway4') plan.gateway = kv[2];
        if (kv[1] === 'via' && mode) plan.gateway = kv[2];
        continue;
      }
      const item = /^-\s*(.+)$/.exec(t);
      if (item && mode === 'addresses') plan.addrs.push(item[1].trim());
      const via = /^-?\s*via:\s*(\S+)/.exec(t) ?? /^via:\s*(\S+)/.exec(t);
      if (via) plan.gateway = via[1];
    }
  }
  if (!seen) return { warnings };
  for (const a of plan.addrs) if (!/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(a)) return { error: `Error in network definition: invalid IP family '${a}'`, warnings };
  return { plan, warnings };
}

/* 設定を今のネットワークに当てはめる（netplan apply と、起動のとき） */
export function applyPlan(rt: LinuxRuntime): string | null {
  const { plan, error } = readPlan(rt);
  if (error) return error;
  if (!plan) return null;
  const statics = plan.addrs;
  if (plan.dhcp || !statics.length) {
    rt.sys.ip = '192.168.1.10';
    rt.sys.extraAddrs = [...statics];
  } else {
    rt.sys.ip = statics[0].split('/')[0];
    rt.sys.extraAddrs = statics.slice(1);
  }
  rt.sys.gateway = plan.gateway ?? '192.168.1.1';
  return null;
}

function netplan(rt: LinuxRuntime, ctx: Ctx): number {
  const sub = ctx.args[0];
  if (sub === 'get') return out(ctx, (rt.adapter.entries('/etc/netplan').map((e) => rt.adapter.peek(`/etc/netplan/${e.name}`) ?? '').join('\n'))), 0;
  if (sub !== 'apply' && sub !== 'try' && sub !== 'generate') return fail(ctx, 'usage: /usr/sbin/netplan  [-h] [--debug]  ...\n\nNetwork configuration in YAML\n\nAvailable commands:\n    help      Show this help message\n    apply     Apply current netplan config to running system\n    generate  Generate backend specific configuration files from /etc/netplan/*.yaml\n    get       Get a setting by specifying a nested key\n    try       Try to apply a new netplan config to running system, with automatic rollback', sub ? 1 : 0);
  if (rt.identity()?.uid !== 0) return fail(ctx, 'Permission denied (you need to be root to apply netplan configuration)', 1);
  const { warnings } = readPlan(rt);
  for (const w of warnings) ctx.stderr.write(w + '\n');
  if (sub === 'generate') return 0;
  const err = applyPlan(rt);
  if (err) return fail(ctx, err, 1);
  if (sub === 'try') out(ctx, 'Do you want to keep these settings?\n\n\nPress ENTER before the timeout to accept the new configuration\n\n\nChanges will revert in 120 seconds\n\x1b[2m[学習環境] そのまま受け入れたことにしました\x1b[0m\nConfiguration accepted.\n');
  return 0;
}

/* ---- ポートを調べる: nc -zv / lsof -i / nmap ---- */
function openPorts(rt: LinuxRuntime, ip: string): number[] {
  /* 0.0.0.0 や [::] で待っているものは、どのアドレスからも届く。127.0.0.53 のように1つのアドレスで待っているものは、そのアドレスだけ */
  const any = (addr: string) => addr === '0.0.0.0' || addr === '[::]' || addr === '*';
  if (local(rt, ip)) return [...new Set(sockets(rt).filter((x) => x.state === 'LISTEN' && x.proto === 'tcp' && (any(x.local) || x.local.replace('%lo', '') === ip)).map((x) => x.port))].sort((a, b) => a - b);
  return reachable(rt, ip) && Object.values(rt.sys.dns).includes(ip) ? [80, 443] : [];
}

function nc(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['w']);
  if (p.flags.has('l')) return fail(ctx, '\x1b[2m[学習環境] nc -l で待ち受けることはできません。nc -zv ホスト ポート でポートが開いているかを調べられます\x1b[0m');
  const [hostName, portArg] = p.operands;
  if (!hostName || !portArg) return fail(ctx, 'usage: nc [-46CDdFhklNnrStUuvZz] [-I length] [-i interval] [-M ttl]\n\t  [-m minttl] [-O length] [-P proxy_username] [-p source_port]\n\t  [-q seconds] [-s sourceaddr] [-T keyword] [-V rtable] [-W recvlimit]\n\t  [-w timeout] [-X proxy_protocol] [-x proxy_address[:port]]\n\t  [destination] [port]', 1);
  const ip = resolve(rt, hostName);
  if (!ip) return fail(ctx, `nc: getaddrinfo for host "${hostName}" port ${portArg}: Temporary failure in name resolution`, 1);
  const port = Number(portArg);
  const svc = SERVICES[port] ? `tcp/${SERVICES[port]}` : 'tcp/*';
  if (openPorts(rt, ip).includes(port)) {
    if (p.flags.has('v')) ctx.stderr.write(`Connection to ${hostName} (${ip}) ${port} port [${svc}] succeeded!\n`);
    return 0;
  }
  if (p.flags.has('v')) ctx.stderr.write(local(rt, ip) || ip === rt.sys.gateway ? `nc: connect to ${hostName} (${ip}) port ${port} (tcp) failed: Connection refused\n` : `nc: connect to ${hostName} (${ip}) port ${port} (tcp) timed out: Operation now in progress\n`);
  return 1;
}

/* fuser: そのポート（22/tcp）やファイルを使っているプロセスの番号。-v で詳しく、-k で止める */
function fuser(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['n']);
  let code = 1;
  const rows: string[] = [];
  for (const target of p.operands) {
    const m = /^(\d+)\/(tcp|udp)$/.exec(target) ?? (p.values.get('n') && /^\d+$/.test(target) ? [target, target, p.values.get('n')!] : null);
    let pids: number[] = [];
    if (m) pids = [...new Set(sockets(rt).filter((x) => String(x.port) === m[1] && x.proto === m[2] && x.pid && (x.state === 'LISTEN' || x.state === 'UNCONN' || x.port === 22)).map((x) => x.pid!))];
    else {
      const abs = rt.resolvePath(target, ctx.cwd);
      if (!rt.adapter.meta(abs)) { ctx.stderr.write(`${target}: No such file or directory\n`); continue; }
      /* 今のシェルがその中にいれば、シェルが使っている（c は、そこが作業ディレクトリという印） */
      if ((rt.cwd + '/').startsWith(abs.replace(/\/$/, '') + '/')) pids = [rt.sys.shellPid];
    }
    if (rt.identity()?.uid !== 0) pids = pids.filter((pid) => (rt.sys.procs.find((x) => x.pid === pid)?.user ?? rt.user) === rt.effectiveUser);
    if (!pids.length) continue;
    code = 0;
    if (p.flags.has('v')) {
      rows.push(`${target}:`.padEnd(21) + pids.map((pid) => { const pr = rt.sys.procs.find((x) => x.pid === pid); return `${(pr?.user ?? rt.user).padEnd(10)} ${String(pid).padStart(6)} ${m ? 'F....' : '..c..'} ${(pr?.command ?? 'bash').split(/[\s:]/)[0].split('/').pop()}`; }).join('\n' + ' '.repeat(21)));
    } else {
      ctx.stderr.write(`${target}:`);
      out(ctx, pids.map((pid) => ` ${String(pid).padStart(5)}${m ? '' : 'c'}`).join(''));
    }
    if (p.flags.has('k')) for (const pid of pids) if (pid !== rt.sys.shellPid) rt.sys.remove(pid);
  }
  if (p.flags.has('v') && rows.length) out(ctx, `${' '.repeat(21)}USER        PID ACCESS COMMAND\n${rows.join('\n')}\n`);
  else if (!code) out(ctx, '\n');
  return code;
}

function lsof(rt: LinuxRuntime, ctx: Ctx): number {
  const i = ctx.args.find((a) => a.startsWith('-i'));
  if (i === undefined) return fail(ctx, '\x1b[2m[学習環境] lsof は -i（ネットワーク）だけ使えます。lsof -i :22 のように書きます\x1b[0m');
  const want = (i.length > 2 ? i.slice(2) : ctx.args[ctx.args.indexOf(i) + 1] ?? '').replace(/^.*:/, '');
  const root = rt.identity()?.uid === 0;
  const rows = sockets(rt).filter((x) => (!want || String(x.port) === want || SERVICES[x.port] === want) && (root || rt.sys.procs.find((p) => p.pid === x.pid)?.user === rt.user));
  if (!rows.length) return 1;
  const text = 'COMMAND   PID     USER   FD   TYPE DEVICE SIZE/OFF NODE NAME\n' + rows.map((x, k) => {
    const user = rt.sys.procs.find((p) => p.pid === x.pid)?.user ?? 'root';
    const name = x.state === 'ESTAB' ? `${x.local}:${SERVICES[x.port] ?? x.port}->${x.peer} (ESTABLISHED)` : `${x.local.startsWith('[') ? '*' : x.local === '0.0.0.0' ? '*' : x.local.replace('%lo', '')}:${SERVICES[x.port] ?? x.port}${x.proto === 'tcp' ? ' (LISTEN)' : ''}`;
    return `${(x.proc ?? '?').slice(0, 9).padEnd(9)} ${String(x.pid ?? 0).padStart(4)} ${user.padStart(8)}    ${3 + k}u  IPv${x.local.startsWith('[') ? 6 : 4}  ${18234 + k * 2}      0t0  ${x.proto.toUpperCase()} ${name}`;
  }).join('\n') + '\n';
  return out(ctx, text), 0;
}

function nmap(rt: LinuxRuntime, ctx: Ctx): number {
  const np = parse(ctx.args, ['p']);
  const target = np.operands[0];
  /* -p 22,80・-p 1-1024 で調べるポートを絞る */
  const want = np.values.get('p')?.split(',').flatMap((r) => { const [a2, b = a2] = r.split('-').map(Number); return Array.from({ length: Math.max(0, b - a2 + 1) }, (_, k) => a2 + k); });
  if (!target) return out(ctx, 'Nmap 7.94SVN ( https://nmap.org )\nUsage: nmap [Scan Type(s)] [Options] {target specification}\n'), 0;
  const ip = resolve(rt, target);
  const start = `Starting Nmap 7.94SVN ( https://nmap.org ) at ${formatDate(clockNow(), rt.sys.timezone, '%Y-%m-%d %H:%M %Z')}\n`;
  if (!ip) return fail(ctx, `${start}Failed to resolve "${target}".\nWARNING: No targets were specified, so 0 hosts scanned.\nNmap done: 0 IP addresses (0 hosts up) scanned in 0.03 seconds`, 0);
  if (!reachable(rt, ip)) return out(ctx, `${start}Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn\nNmap done: 1 IP address (0 hosts up) scanned in 3.05 seconds\n`), 0;
  const open = openPorts(rt, ip);
  const ports = want ? want : open;
  const listed = want && want.length <= 20;
  return out(ctx, `${start}Nmap scan report for ${target === ip ? ip : `${target} (${ip})`}\nHost is up (0.000070s latency).\n`
    + (listed ? '' : `Not shown: ${(want?.length ?? 1000) - ports.filter((x) => open.includes(x)).length} closed tcp ports (reset)\n`) + `PORT     STATE SERVICE\n` + ports.filter((x) => listed || open.includes(x)).map((x) => `${`${x}/tcp`.padEnd(8)} ${open.includes(x) ? 'open ' : 'closed'} ${SERVICES[x] ?? 'unknown'}`).join('\n')
    + `\n\nNmap done: 1 IP address (1 host up) scanned in 0.07 seconds\n`), 0;
}

/* ---- resolvectl（systemd-resolved に、今どの DNS サーバーを使っているか聞く） ---- */
function resolvectl(rt: LinuxRuntime, ctx: Ctx): number {
  const [sub = 'status', name] = parse(ctx.args).operands;
  if (sub === 'query') {
    if (!name) return fail(ctx, 'resolvectl: query requires at least one argument.');
    const ip = dnsLookup(rt, name);
    if (!ip) return fail(ctx, `${name}: resolve call failed: '${name}' not found`);
    return out(ctx, `${name}: ${ip}                          -- link: eth0\n\n-- Information acquired via protocol DNS in 12.3ms.\n-- Data is authenticated: no; Data was acquired via local or encrypted transport: no\n-- Data from: network\n`), 0;
  }
  if (sub !== 'status' && sub !== 'dns') return fail(ctx, `Unknown command verb '${sub}'.`);
  if (sub === 'dns') return out(ctx, `Global:\nLink 2 (eth0): ${rt.sys.gateway}\n`), 0;
  return out(ctx, `Global\n         Protocols: -LLMNR -mDNS -DNSOverTLS DNSSEC=no/unsupported\n  resolv.conf mode: stub\n\nLink 2 (eth0)\n    Current Scopes: DNS\n         Protocols: +DefaultRoute -LLMNR -mDNS -DNSOverTLS DNSSEC=no/unsupported\nCurrent DNS Server: ${rt.sys.gateway}\n       DNS Servers: ${rt.sys.gateway}\n`), 0;
}

/* ---- ufw（Ubuntu のファイアウォール） ----
   ponytail: 規則は覚えて表示するだけ。この仮想Linuxには外から来る通信が無いので、実際には何も止めない */
const APPS: Record<string, string[]> = { OpenSSH: ['22/tcp'], 'Nginx HTTP': ['80/tcp'], 'Nginx HTTPS': ['443/tcp'], 'Nginx Full': ['80,443/tcp'] };
function ufwTarget(spec: string): string | null {
  if (APPS[spec]) return spec;
  const m = /^(\d+(?::\d+)?)(?:\/(tcp|udp))?$/.exec(spec);
  if (m) return m[2] ? `${m[1]}/${m[2]}` : m[1];
  const svc = Object.entries(SERVICES).find(([, n]) => n === spec);
  return svc ? `${svc[0]}/tcp` : null;
}

async function ufw(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const args = ctx.args.filter((a) => a !== '--force');
  const force = ctx.args.includes('--force');
  const [sub, ...rest] = args;
  if (rt.identity()?.uid !== 0) return fail(ctx, 'ERROR: You need to be root to run this script');
  const u = rt.sys.ufw;
  switch (sub) {
    case 'status': {
      if (!u.active) return out(ctx, 'Status: inactive\n'), 0;
      const verbose = rest.includes('verbose'), numbered = rest.includes('numbered');
      let text = 'Status: active\n';
      if (verbose) text += 'Logging: on (low)\nDefault: deny (incoming), allow (outgoing), disabled (routed)\nNew profiles: skip\n';
      if (!u.rules.length) return out(ctx, text), 0;
      const rows = [...u.rules.map((r) => [r.to, r.action, 'Anywhere']), ...u.rules.map((r) => [`${r.to} (v6)`, r.action, 'Anywhere (v6)'])];
      text += numbered
        ? `\n     To                         Action      From\n     --                         ------      ----\n${rows.map((r, i) => `[${String(i + 1).padStart(2)}] ${r[0].padEnd(26)} ${`${r[1]} IN`.padEnd(11)} ${r[2]}`).join('\n')}\n`
        : `\nTo                         Action      From\n--                         ------      ----\n${rows.map((r) => `${r[0].padEnd(26)} ${r[1].padEnd(11)} ${r[2]}`).join('\n')}\n`;
      return out(ctx, text + '\n'), 0;
    }
    case 'enable': {
      if (!force) {
        const prompt = 'Command may disrupt existing ssh connections. Proceed with operation (y|n)? ';
        const a = rt.isInteractive() ? await rt.readLine(ctx, prompt, true) : (ctx.stdout.write(prompt), null);
        if (a?.trim().toLowerCase() !== 'y') return out(ctx, 'Aborted\n'), 0;
      }
      u.active = true;
      out(ctx, 'Firewall is active and enabled on system startup\n');
      if (!u.rules.some((r) => r.action === 'ALLOW' && (r.to.startsWith('22') || r.to === 'OpenSSH'))) {
        ctx.stderr.write('\x1b[2m[学習環境] 22番（ssh）を許可していません。本物なら、今のつながりが切れたが最後、ネットワークからは二度と入れなくなります\x1b[0m\n');
      }
      return 0;
    }
    case 'disable':
      u.active = false;
      return out(ctx, 'Firewall stopped and disabled on system startup\n'), 0;
    case 'allow': case 'deny': {
      const t = ufwTarget(rest.join(' '));
      if (!t) return fail(ctx, `ERROR: Could not find a profile matching '${rest.join(' ')}'`);
      const action = sub === 'allow' ? 'ALLOW' : 'DENY';
      if (u.rules.some((r) => r.to === t && r.action === action)) return out(ctx, 'Skipping adding existing rule\nSkipping adding existing rule (v6)\n'), 0;
      u.rules = u.rules.filter((r) => r.to !== t);
      u.rules.push({ action, to: t });
      return out(ctx, 'Rules updated\nRules updated (v6)\n'), 0;
    }
    case 'delete': {
      if (/^\d+$/.test(rest[0] ?? '')) {
        const n = Number(rest[0]) - 1;
        const r = u.rules[n % Math.max(1, u.rules.length)];
        if (!r || n >= u.rules.length * 2) return fail(ctx, 'ERROR: Could not find rule');
        u.rules = u.rules.filter((x) => x !== r);
        return out(ctx, 'Rule deleted\n'), 0;
      }
      const action = rest[0] === 'deny' ? 'DENY' : 'ALLOW';
      const t = ufwTarget(rest.slice(1).join(' '));
      if (!t || !u.rules.some((r) => r.to === t && r.action === action)) return fail(ctx, 'Could not delete non-existent rule\nCould not delete non-existent rule (v6)', 0);
      u.rules = u.rules.filter((r) => !(r.to === t && r.action === action));
      return out(ctx, 'Rule deleted\nRule deleted (v6)\n'), 0;
    }
    case 'app':
      return out(ctx, `Available applications:\n  ${['OpenSSH', ...(rt.sys.installed.has('nginx') ? ['Nginx Full', 'Nginx HTTP', 'Nginx HTTPS'] : [])].join('\n  ')}\n`), 0;
    case 'default':
      return out(ctx, `Default ${rest[1] ?? 'incoming'} policy changed to '${rest[0] ?? 'deny'}'\n(be sure to update your rules accordingly)\n`), 0;
    case 'reset':
      u.active = false; u.rules = [];
      return out(ctx, 'Resetting all rules to installed defaults.\n'), 0;
    default:
      return fail(ctx, 'ERROR: Invalid syntax\n\nUsage: ufw COMMAND\n\nCommands:\n enable                          enables the firewall\n disable                         disables the firewall\n allow ARGS                      add allow rule\n deny ARGS                       add deny rule\n delete RULE|NUM                 delete RULE\n status                          show firewall status\n status numbered                 show firewall status as numbered list of RULES\n status verbose                  show verbose firewall status\n app list                        list application profiles');
  }
}

/* ---- ホスト名・鍵 ---- */

function setHostname(rt: LinuxRuntime, ctx: Ctx, name: string, cmd: string): number {
  if (rt.identity()?.uid !== 0) return fail(ctx, cmd === 'hostname' ? 'hostname: you must be root to change the host name' : 'Could not set static hostname: Access denied');
  if (!/^[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(name)) return fail(ctx, `Invalid hostname '${name}'`);
  if (cmd !== 'hostname') rt.adapter.put('/etc/hostname', name + '\n');
  rt.hostname = name;
  return 0;
}

export async function registerNet(rt: LinuxRuntime): Promise<Record<string, (ctx: Ctx) => Promise<number>>> {
  const a = rt.adapter;
  a.define('ip', async (ctx) => ipCmd(rt, ctx));
  a.define('ss', async (ctx) => ss(rt, ctx, false));
  a.define('ping', (ctx) => ping(rt, ctx));
  a.define('ping6', (ctx) => ping(rt, ctx, true));
  a.define('tracepath', async (ctx) => traceroute(rt, ctx, true));
  a.define('dig', async (ctx) => dig(rt, ctx));
  a.define('host', async (ctx) => host(rt, ctx));
  a.define('nslookup', async (ctx) => nslookup(rt, ctx));
  a.define('curl', async (ctx) => curl(rt, ctx));
  a.define('fuser', async (ctx) => fuser(rt, ctx));
  a.define('wget', async (ctx) => wget(rt, ctx));
  a.define('nc', async (ctx) => nc(rt, ctx));
  a.define('lsof', async (ctx) => lsof(rt, ctx));
  if (rt.sys.distro === 'ubuntu') {
    a.define('netplan', async (ctx) => netplan(rt, ctx));
    a.define('resolvectl', async (ctx) => resolvectl(rt, ctx));
    a.define('ufw', (ctx) => ufw(rt, ctx));
  }
  a.define('hostname', async (ctx) => {
    const p = parse(ctx.args);
    if (p.flags.has('I')) return out(ctx, `${myAddrs(rt).join(' ')} \n`), 0;
    if (p.flags.has('i')) return out(ctx, '127.0.1.1\n'), 0;
    if (p.operands[0]) return setHostname(rt, ctx, p.operands[0], 'hostname');
    return out(ctx, rt.hostname + '\n'), 0;
  });
  a.define('hostnamectl', async (ctx) => {
    const [sub, name] = parse(ctx.args).operands;
    if (sub === 'set-hostname' || (sub === 'hostname' && name)) return setHostname(rt, ctx, name ?? '', 'hostnamectl');
    if (sub === 'hostname') return out(ctx, rt.hostname + '\n'), 0;
    const os = /PRETTY_NAME="([^"]+)"/.exec(rt.adapter.peek('/etc/os-release') ?? '')?.[1] ?? 'Linux';
    return out(ctx, ` Static hostname: ${rt.hostname}\n       Icon name: computer-vm\n         Chassis: vm\n      Machine ID: ${machineId(rt)}\n  Virtualization: kvm\nOperating System: ${os}\n          Kernel: Linux 6.8.0-45-generic\n    Architecture: x86-64\n`), 0;
  });
  /* getent hosts（passwd / group は accounts.ts の getent が答える） */
  await a.wrap('getent', async (ctx, orig) => {
    const [db, key] = parse(ctx.args).operands;
    if (db !== 'hosts') return orig(ctx);
    const rows = key ? (() => { const ip = resolve(rt, key); return ip ? [`${ip.padEnd(15)} ${key}`] : []; })()
      : hostsFile(rt).map(([ip, names]) => `${ip.padEnd(15)} ${names.join(' ')}`);
    if (!rows.length) return 2;
    return out(ctx, rows.join('\n') + '\n'), 0;
  });
  /* net-tools / traceroute パッケージのコマンド（入っていないと command not found） */
  return {
    ifconfig: async (ctx) => ifconfig(rt, ctx),
    netstat: async (ctx) => ss(rt, ctx, true),
    traceroute: async (ctx) => traceroute(rt, ctx, false),
    nmap: async (ctx) => nmap(rt, ctx),
    route: async (ctx) => (out(ctx, `Kernel IP routing table\nDestination     Gateway         Genmask         Flags Metric Ref    Use Iface\n0.0.0.0         ${rt.sys.gateway}     0.0.0.0         UG    100    0        0 eth0\n192.168.1.0     0.0.0.0         255.255.255.0   U     100    0        0 eth0\n`), 0),
  };
}
