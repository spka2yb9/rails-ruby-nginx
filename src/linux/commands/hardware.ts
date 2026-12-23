/* ハードウェアとカーネルの情報: lscpu / lspci / lsusb / sysctl と、/proc・/sys
   ------------------------------------------------------------------
   このサーバーは KVM の仮想マシン（Intel Xeon 2 vCPU、メモリ 4GB、virtio のネットワークとディスク）。
   /proc と /sys は読むたびに、仮想Linuxの今の状態（プロセス・マウント・モジュール・ディスク）から作る。
   /proc/sys（sysctl）は root なら書き換えられる。書き換えは再起動で消え、/etc/sysctl.conf と /etc/sysctl.d に書いたものが起動のときに入る */
import { now as clockNow } from '../clock';
import type { VTree } from '../lifoVfs';
import type { LinuxRuntime } from '../runtime';
import { MODULES, kernelVersion } from './modules';
import { memory } from './procs';
import { swapsText } from './storage';
import { fail, out, parse, type Ctx } from './util';

const MODEL = 'Intel(R) Xeon(R) CPU @ 2.20GHz';
const FLAGS = 'fpu vme de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ss ht syscall nx pdpe1gb rdtscp lm constant_tsc rep_good nopl xtopology nonstop_tsc cpuid tsc_known_freq pni pclmulqdq ssse3 fma cx16 pcid sse4_1 sse4_2 x2apic movbe popcnt aes xsave avx f16c rdrand hypervisor lahf_lm abm 3dnowprefetch invpcid_single pti ssbd ibrs ibpb stibp fsgsbase tsc_adjust bmi1 hle avx2 smep bmi2 erms invpcid rtm rdseed adx smap xsaveopt arat md_clear arch_capabilities';

export const ipv6Off = (rt: LinuxRuntime) => /(^|\s)ipv6\.disable=1(\s|$)/.test(rt.sys.cmdline);

/* ---- sysctl の値。/proc/sys の下のパスを . でつないだ名前 ---- */
export const SYSCTL_DEFAULTS: Record<string, string> = {
  'kernel.dmesg_restrict': '1',
  'kernel.pid_max': '4194304',
  'kernel.panic': '0',
  'net.ipv4.ip_forward': '0',
  'net.ipv4.icmp_echo_ignore_all': '0',
  'net.ipv4.tcp_syncookies': '1',
  'net.ipv6.conf.all.disable_ipv6': '0',
  'vm.swappiness': '60',
  'fs.file-max': '9223372036854775807',
  /* ソフトウェア RAID の再構築の速さ（KB/秒）。ほかの I/O があるときは min まで落とし、無いときは max まで上げる */
  'dev.raid.speed_limit_min': '1000',
  'dev.raid.speed_limit_max': '200000',
};
const readOnly = (rt: LinuxRuntime): Record<string, string> => ({ 'kernel.hostname': rt.hostname, 'kernel.osrelease': kernelVersion(rt), 'kernel.ostype': 'Linux' });
function sysctlValues(rt: LinuxRuntime): Record<string, string> {
  const all: Record<string, string> = { ...readOnly(rt), ...rt.sys.sysctl };
  if (ipv6Off(rt)) for (const k of Object.keys(all)) if (k.startsWith('net.ipv6.')) delete all[k];
  return all;
}

/* 起動のとき: 決まりの値に戻して、/etc/sysctl.d/*.conf と /etc/sysctl.conf に書いたものを入れる */
export function bootSysctl(rt: LinuxRuntime): void {
  rt.sys.sysctl = { ...SYSCTL_DEFAULTS };
  for (const f of sysctlFiles(rt)) applyConf(rt, rt.adapter.peek(f) ?? '');
}
const sysctlFiles = (rt: LinuxRuntime) => [...rt.adapter.entries('/etc/sysctl.d').filter((e) => e.name.endsWith('.conf')).map((e) => `/etc/sysctl.d/${e.name}`).sort(), '/etc/sysctl.conf'];
/* 「名前 = 値」の行（# と ; のうしろはコメント）。知らない名前は読み飛ばす */
const confPairs = (rt: LinuxRuntime, text: string) => text.split('\n')
  .map((line) => /^\s*([\w./-]+)\s*=\s*(.*?)\s*$/.exec(line.replace(/[#;].*/, '')))
  .filter((m): m is RegExpExecArray => !!m).map((m) => [m[1].replace(/\//g, '.'), m[2]] as const).filter(([k]) => k in rt.sys.sysctl);
function applyConf(rt: LinuxRuntime, text: string): string[] {
  return confPairs(rt, text).map(([k, v]) => { rt.sys.sysctl[k] = v; return `${k} = ${v}`; });
}

/* /etc/sysctl.conf（Ubuntu と同じく、よく使う設定がコメントで並んでいる） */
export function writeSysctlConf(rt: LinuxRuntime): void {
  rt.adapter.put('/etc/sysctl.conf', '#\n# /etc/sysctl.conf - Configuration file for setting system variables\n# See /etc/sysctl.d/ for additional system variables.\n# See sysctl.conf (5) for information.\n#\n\n#kernel.domainname = example.com\n\n# Uncomment the next line to enable packet forwarding for IPv4\n#net.ipv4.ip_forward=1\n\n# Uncomment the next line to enable packet forwarding for IPv6\n#net.ipv6.conf.all.forwarding=1\n');
  rt.adapter.put('/etc/sysctl.d/README.sysctl', 'Kernel system variables configuration files\n\nFiles found under the /etc/sysctl.d directory that end with .conf are\nparsed within sysctl(8) at boot time.\n');
  rt.adapter.put('/etc/sysctl.d/10-network-security.conf', '# Turn on Source Address Verification in all interfaces to\n# prevent some spoofing attacks.\nnet.ipv4.conf.default.rp_filter=2\nnet.ipv4.conf.all.rp_filter=2\n');
}

function sysctl(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['p']);
  const values = sysctlValues(rt);
  const root = rt.identity()?.uid === 0;
  const show = (k: string) => (p.flags.has('n') ? values[k] : `${k} = ${values[k]}`);
  if (p.flags.has('a')) return out(ctx, Object.keys(values).sort().map(show).join('\n') + '\n'), 0;
  if (p.flags.has('system')) {
    if (!root) return fail(ctx, 'sysctl: permission denied on key "kernel.pid_max"');
    let text = '';
    for (const f of sysctlFiles(rt)) text += `* Applying ${f} ...\n` + applyConf(rt, rt.adapter.peek(f) ?? '').map((l) => l + '\n').join('');
    return out(ctx, text), 0;
  }
  if (p.flags.has('p') || p.values.has('p')) {
    const f = p.values.get('p') || p.operands[0] || '/etc/sysctl.conf';
    const text = rt.adapter.peek(rt.resolvePath(f, ctx.cwd));
    if (text === null) return fail(ctx, `sysctl: cannot open "${f}": No such file or directory`);
    const pairs = confPairs(rt, text);
    if (!root && pairs.length) return fail(ctx, `sysctl: permission denied on key "${pairs[0][0]}"`);
    return out(ctx, applyConf(rt, text).map((l) => l + '\n').join('')), 0;
  }
  if (!p.operands.length) return fail(ctx, 'sysctl: no variables specified\nTry `sysctl --help\' for more information.');
  let code = 0;
  for (const op of p.operands) {
    const [k0, v] = op.split('=');
    const k = k0.replace(/\//g, '.');
    if (!(k in values)) { code = fail(ctx, `sysctl: cannot stat /proc/sys/${k.replace(/\./g, '/')}: No such file or directory`, 255); continue; }
    if (v === undefined) { out(ctx, show(k) + '\n'); continue; }
    if (!root || k in readOnly(rt)) { code = fail(ctx, `sysctl: permission denied on key "${k}"`); continue; }
    rt.sys.sysctl[k] = v;
    out(ctx, `${k} = ${v}\n`);
  }
  return code;
}

/* ---- lscpu / lspci / lsusb ---- */
function lscpu(rt: LinuxRuntime, ctx: Ctx): number {
  const n = rt.sys.hw.cpus, list = n === 2 ? '0,1' : `0-${n - 1}`;
  const rows: Array<[number, string, string]> = [
    [0, 'Architecture:', 'x86_64'], [2, 'CPU op-mode(s):', '32-bit, 64-bit'], [2, 'Address sizes:', '46 bits physical, 48 bits virtual'], [2, 'Byte Order:', 'Little Endian'],
    [0, 'CPU(s):', String(n)], [2, 'On-line CPU(s) list:', list],
    [0, 'Vendor ID:', 'GenuineIntel'], [2, 'Model name:', MODEL], [4, 'CPU family:', '6'], [4, 'Model:', '79'], [4, 'Thread(s) per core:', '2'],
    [4, 'Core(s) per socket:', String(Math.max(1, n / 2))], [4, 'Socket(s):', '1'], [4, 'Stepping:', '0'], [4, 'BogoMIPS:', '4400.29'], [4, 'Flags:', FLAGS],
    [0, 'Virtualization features:', ''], [2, 'Hypervisor vendor:', 'KVM'], [2, 'Virtualization type:', 'full'],
    [0, 'Caches (sum of all):', ''], [2, 'L1d:', '32 KiB (1 instance)'], [2, 'L1i:', '32 KiB (1 instance)'], [2, 'L2:', '256 KiB (1 instance)'], [2, 'L3:', '55 MiB (1 instance)'],
    [0, 'NUMA:', ''], [2, 'NUMA node(s):', '1'], [2, 'NUMA node0 CPU(s):', list],
  ];
  return out(ctx, rows.map(([ind, k, v]) => `${' '.repeat(ind)}${k}`.padEnd(26) + v).join('\n') + '\n'), 0;
}

/* PCI の機器（QEMU の i440FX）。driver はそれを動かしているドライバ、modules は読み込めるモジュール */
const PCI: Array<{ slot: string; cls: string; name: string; driver?: string; modules?: string }> = [
  { slot: '00:00.0', cls: 'Host bridge', name: 'Intel Corporation 440FX - 82441FX PMC [Natoma] (rev 02)' },
  { slot: '00:01.0', cls: 'ISA bridge', name: 'Intel Corporation 82371SB PIIX3 ISA [Natoma/Triton II]' },
  { slot: '00:01.1', cls: 'IDE interface', name: 'Intel Corporation 82371SB PIIX3 IDE [Natoma/Triton II]', driver: 'ata_piix', modules: 'pata_acpi' },
  { slot: '00:01.2', cls: 'USB controller', name: 'Intel Corporation 82371SB PIIX3 USB [Natoma/Triton II] (rev 01)', driver: 'uhci_hcd' },
  { slot: '00:01.3', cls: 'Bridge', name: 'Intel Corporation 82371AB/EB/MB PIIX4 ACPI (rev 03)', driver: 'piix4_smbus', modules: 'i2c_piix4' },
  { slot: '00:02.0', cls: 'VGA compatible controller', name: 'Device 1234:1111 (rev 02)', driver: 'bochs-drm', modules: 'bochs' },
  { slot: '00:03.0', cls: 'Ethernet controller', name: 'Red Hat, Inc. Virtio network device', driver: 'virtio-pci' },
  { slot: '00:04.0', cls: 'SCSI storage controller', name: 'Red Hat, Inc. Virtio SCSI', driver: 'virtio-pci' },
  { slot: '00:05.0', cls: 'USB controller', name: 'Intel Corporation 82801I (ICH9 Family) USB2 EHCI Controller #1 (rev 03)', driver: 'ehci-pci' },
  { slot: '00:06.0', cls: 'Unclassified device [00ff]', name: 'Red Hat, Inc. Virtio RNG', driver: 'virtio-pci' },
];

function lspci(ctx: Ctx): number {
  const f = parse(ctx.args).flags;
  const detail = f.has('k') || f.has('v');
  return out(ctx, PCI.map((d) => `${d.slot} ${d.cls}: ${d.name}\n`
    + (detail ? `\tSubsystem: ${d.name.startsWith('Red Hat') ? d.name.replace(/ \(rev.*$/, '') : 'Red Hat, Inc. Qemu virtual machine'}\n` : '')
    + (detail && d.driver ? `\tKernel driver in use: ${d.driver}\n` : '') + (detail && d.modules ? `\tKernel modules: ${d.modules}\n` : '')).join('')), 0;
}

function lsusb(rt: LinuxRuntime, ctx: Ctx): number {
  const stick = [...rt.sys.disks, ...rt.sys.unplugged].some((d) => d.usb);
  if (parse(ctx.args).flags.has('t')) {
    return out(ctx, '/:  Bus 001.Port 001: Dev 001, Class=root_hub, Driver=ehci-pci/6p, 480M\n'
      + (stick ? `    |__ Port 001: Dev 002, If 0, Class=Mass Storage, Driver=${rt.sys.modules.includes('uas') ? 'uas' : rt.sys.modules.includes('usb_storage') ? 'usb-storage' : '[none]'}, 480M\n` : '')
      + '/:  Bus 002.Port 001: Dev 001, Class=root_hub, Driver=uhci_hcd/2p, 12M\n    |__ Port 001: Dev 002, If 0, Class=Human Interface Device, Driver=usbhid, 12M\n'), 0;
  }
  return out(ctx, 'Bus 001 Device 001: ID 1d6b:0002 Linux Foundation 2.0 root hub\n'
    + (stick ? 'Bus 001 Device 002: ID 0781:5581 SanDisk Corp. Ultra\n' : '')
    + 'Bus 002 Device 001: ID 1d6b:0001 Linux Foundation 1.1 root hub\nBus 002 Device 002: ID 0627:0001 Adomax Technology Co., Ltd QEMU Tablet\n'), 0;
}

/* ---- /proc ---- */
const kb = (n: number) => `${String(n).padStart(8)} kB`;
function procTree(rt: LinuxRuntime): VTree {
  const sys = rt.sys;
  const m = memory(rt);
  const up = Math.max(0, (clockNow() - sys.bootTime) / 1000);
  const cpu = (i: number) => `processor\t: ${i}\nvendor_id\t: GenuineIntel\ncpu family\t: 6\nmodel\t\t: 79\nmodel name\t: ${MODEL}\nstepping\t: 0\nmicrocode\t: 0xffffffff\ncpu MHz\t\t: 2200.152\ncache size\t: 56320 KB\nphysical id\t: 0\nsiblings\t: 2\ncore id\t\t: 0\ncpu cores\t: 1\napicid\t\t: ${i}\nfpu\t\t: yes\nflags\t\t: ${FLAGS}\nbogomips\t: 4400.29\naddress sizes\t: 46 bits physical, 48 bits virtual\n\n`;
  const fsModules = Object.entries(MODULES).filter(([n, d]) => d.alias?.includes(`fs-${n}`) && (!d.path || sys.modules.includes(n))).map(([n]) => n);
  const tree: VTree = {
    cpuinfo: Array.from({ length: sys.hw.cpus }, (_, i) => cpu(i)).join(''),
    meminfo: `MemTotal:       ${kb(m.total)}\nMemFree:        ${kb(m.free)}\nMemAvailable:   ${kb(m.avail)}\nBuffers:        ${kb(61240)}\nCached:         ${kb(m.cache - 61240)}\nSwapCached:     ${kb(0)}\nActive:         ${kb(612520)}\nInactive:       ${kb(488312)}\nSwapTotal:      ${kb(m.swap)}\nSwapFree:       ${kb(m.swap)}\nShmem:          ${kb(1200)}\n`,
    cmdline: `${sys.cmdline}\n`,
    version: `Linux version ${kernelVersion(rt)} (buildd@lcy02-amd64-075) (x86_64-linux-gnu-gcc-13 (Ubuntu 13.2.0-23ubuntu4) 13.2.0, GNU ld (GNU Binutils for Ubuntu) 2.42) #45-Ubuntu SMP PREEMPT_DYNAMIC Fri Aug 30 12:02:04 UTC 2024\n`,
    uptime: `${up.toFixed(2)} ${(up * sys.hw.cpus * 0.97).toFixed(2)}\n`,
    loadavg: `0.08 0.03 0.01 1/${sys.procs.length + 60} ${Math.max(...sys.procs.map((p) => p.pid), 1400)}\n`,
    filesystems: ['sysfs', 'tmpfs', 'bdev', 'proc', 'cgroup2', 'devtmpfs', 'debugfs', 'securityfs', 'pipefs', 'devpts', 'mqueue'].map((x) => `nodev\t${x}\n`).join('') + fsModules.map((x) => `\t${x}\n`).join(''),
    modules: sys.modules.map((n) => {
      const users = sys.modules.filter((u) => MODULES[u]?.deps?.includes(n));
      return `${n} ${MODULES[n].size} ${users.length} ${users.length ? users.join(',') + ',' : '-'} Live 0x0000000000000000\n`;
    }).join(''),
    mounts: [['sysfs', '/sys', 'sysfs', 'rw,nosuid,nodev,noexec,relatime'], ['proc', '/proc', 'proc', 'rw,nosuid,nodev,noexec,relatime'], ['udev', '/dev', 'devtmpfs', 'rw,nosuid,relatime,size=1983948k,nr_inodes=495987,mode=755'],
      ...sys.mounts.map((x) => [x.source, x.target, x.fstype, x.options])].map((r) => `${r.join(' ')} 0 0\n`).join(''),
    partitions: 'major minor  #blocks  name\n\n' + sys.disks.map((d) => `${String(8).padStart(4)} ${String(minorOf(rt, d.name)).padStart(7)} ${String(Math.floor(d.size / 1024)).padStart(10)} ${d.name}\n`).join(''),
    swaps: swapsText(rt),
    sys: sysTreeOf(sysctlValues(rt), rt),
    ...sys.procExtra?.(),
  };
  for (const p of sys.procs) {
    const argv = p.command.replace(/^\[|\]$/g, '').split(/\s+/);
    tree[String(p.pid)] = {
      cmdline: p.command.startsWith('[') ? '' : argv.join('\0') + '\0',
      comm: `${p.pid === 1 ? 'systemd' : (argv[0].split('/').pop() ?? '').replace(/^-/, '').slice(0, 15)}\n`,
      status: `Name:\t${p.pid === 1 ? 'systemd' : (argv[0].split('/').pop() ?? '').replace(/^-/, '').slice(0, 15)}\nState:\t${p.stat.startsWith('R') ? 'R (running)' : p.stat.startsWith('T') ? 'T (stopped)' : 'S (sleeping)'}\nPid:\t${p.pid}\nPPid:\t${p.ppid}\nUid:\t${rt.identity(p.user)?.uid ?? 0}\nGid:\t${rt.identity(p.user)?.gid ?? 0}\nVmRSS:\t${kb(p.rss).trim()}\nThreads:\t${p.threads ?? 1}\n`,
      /* 開いているファイル（中身はそのファイル。名前が消えたファイルも、ここから読める・空にできる） */
      fd: Object.fromEntries((p.fds ?? []).map((f) => [String(f.fd), { text: new TextDecoder().decode(f.node.data), mode: f.mode === 'r' ? 0o500 : 0o700 }])),
      limits: `Limit                     Soft Limit           Hard Limit           Units     \nMax cpu time              unlimited            unlimited            seconds   \nMax file size             unlimited            unlimited            bytes     \nMax processes             ${String(p.limits?.nproc?.[0] ?? 15388).padEnd(21)}${String(p.limits?.nproc?.[1] ?? 15388).padEnd(21)}processes \nMax open files            ${String(p.limits?.nofile?.[0] ?? 1024).padEnd(21)}${String(p.limits?.nofile?.[1] ?? 524288).padEnd(21)}files     \n`,
      environ: Object.entries(p.environ ?? {}).map(([k, v]) => `${k}=${v}\0`).join(''),
    };
  }
  tree.self = tree[String(sys.shellPid)] ?? {};
  return tree;
}
/* net.ipv4.ip_forward → { net: { ipv4: { ip_forward } } }。書けるものは 644 */
function sysTreeOf(values: Record<string, string>, rt: LinuxRuntime): VTree {
  const tree: VTree = {};
  for (const [k, v] of Object.entries(values)) {
    const parts = k.split('.');
    let node = tree;
    for (const part of parts.slice(0, -1)) node = (node[part] ??= {}) as VTree;
    node[parts.at(-1)!] = { text: `${v}\n`, mode: k in readOnly(rt) && k !== 'kernel.hostname' ? 0o444 : 0o644 };
  }
  return tree;
}
const minorOf = (rt: LinuxRuntime, name: string) => {
  const disks = rt.sys.disks.filter((d) => d.kind === 'disk');
  const parent = disks.find((d) => name.startsWith(d.name));
  if (!parent) return rt.sys.disks.filter((d) => d.kind !== 'disk' && d.kind !== 'part').findIndex((d) => d.name === name);   // md0・mapper/VG-LV（ディスクの下ではない装置）
  return disks.indexOf(parent) * 16 + Number(name.slice(parent.name.length) || 0);
};

/* ---- /sys ---- */
function sysTree(rt: LinuxRuntime): VTree {
  const sys = rt.sys;
  const net = (mac: string, mtu: number, up: boolean, type: string): VTree => ({ address: `${mac}\n`, mtu: `${mtu}\n`, operstate: `${up ? 'up' : 'down'}\n`, type: `${type}\n`, carrier: `${up ? 1 : 0}\n`, statistics: { rx_bytes: '48213984\n', tx_bytes: '3120448\n' } });
  const block: VTree = {};
  for (const d of sys.disks.filter((x) => x.kind === 'disk')) {
    const node: VTree = { size: `${Math.floor(d.size / 512)}\n`, removable: `${d.usb ? 1 : 0}\n`, ro: '0\n', dev: `8:${minorOf(rt, d.name)}\n`, device: { vendor: d.usb ? 'SanDisk \n' : 'QEMU    \n', model: d.usb ? 'Ultra           \n' : 'QEMU HARDDISK   \n' } };
    for (const p of sys.disks.filter((x) => x.kind === 'part' && x.name.startsWith(d.name))) node[p.name] = { size: `${Math.floor(p.size / 512)}\n`, partition: `${p.name.slice(d.name.length)}\n`, dev: `8:${minorOf(rt, p.name)}\n` };
    block[d.name] = node;
  }
  const modules: VTree = {};
  for (const m of sys.modules) modules[m] = { initstate: 'live\n', refcnt: `${sys.modules.filter((u) => MODULES[u]?.deps?.includes(m)).length}\n`, ...(MODULES[m].parm ? { parameters: Object.fromEntries(MODULES[m].parm!.map((x) => [x.split(':')[0], 'N\n'])) } : {}) };
  for (const [n, d] of Object.entries(MODULES)) if (!d.path) modules[n] = { parameters: {} };
  return {
    block,
    bus: { pci: { devices: Object.fromEntries(PCI.map((d) => [`0000:${d.slot}`, {}])) }, usb: { devices: {} } },
    class: { net: { lo: net('00:00:00:00:00:00', 65536, true, '772'), eth0: net('52:54:00:12:34:56', 1500, sys.linkUp, '1') }, block: Object.fromEntries(sys.disks.map((d) => [d.name, {}])) },
    dev: { block: {}, char: {} },
    devices: { system: { cpu: { cpu0: {}, cpu1: {}, online: '0-1\n' } } },
    /* UEFI で起動したときだけ、/sys/firmware/efi がある */
    firmware: { acpi: {}, dmi: {}, efi: { efivars: {}, fw_platform_size: '64\n', systab: 'SMBIOS3=0x7f8b0000\nACPI20=0x7fb7e014\n' }, memmap: {} },
    fs: { cgroup: {}, ext4: {}, ...(sys.modules.includes('xfs') ? { xfs: {} } : {}) },
    hypervisor: {},
    kernel: { mm: {}, security: {} },
    module: modules,
    power: { state: 'freeze mem disk\n' },
  };
}

export function registerHardware(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('lscpu', async (ctx) => lscpu(rt, ctx));
  a.define('lspci', async (ctx) => lspci(ctx));
  a.define('lsusb', async (ctx) => lsusb(rt, ctx));
  a.define('sysctl', async (ctx) => sysctl(rt, ctx));
  a.mountVirtual('/proc', () => procTree(rt), (sub, text) => {
    /* /proc/PID/fd/N に書く（: > で空にする）と、そのファイルそのものが変わる */
    const fd = /^\/(\d+)\/fd\/(\d+)$/.exec(sub);
    if (fd) {
      const p = rt.sys.procs.find((x) => x.pid === Number(fd[1]));
      const f = p?.fds?.find((x) => x.fd === Number(fd[2]));
      if (!p || !f || (rt.identity()?.uid !== 0 && rt.effectiveUser !== p.user)) return false;
      f.node.data = new TextEncoder().encode(text);
      f.node.pad = 0;
      f.node.mtime = clockNow();
      return true;
    }
    const key = sub.replace(/^\/sys\//, '').replace(/\//g, '.');
    if (!sub.startsWith('/sys/') || rt.identity()?.uid !== 0 || key in readOnly(rt) || !(key in rt.sys.sysctl)) return false;
    rt.sys.sysctl[key] = text.trim();
    return true;
  });
  a.mountVirtual('/sys', () => sysTree(rt));
}
