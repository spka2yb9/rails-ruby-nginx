/* カーネルモジュール: lsmod / modinfo / modprobe / rmmod / insmod / depmod
   ------------------------------------------------------------------
   読み込んでいるモジュールは rt.sys.modules（新しく読んだものが先頭。lsmod の順）。
   起動のたびに、ハードウェアに合わせたもの・/etc/modules-load.d に書いたもの・マウントするファイルシステムのものを読む。
   /etc/modprobe.d の blacklist に書いたものは、起動のときに自動では読まない（modprobe で名前を指定すれば読める。本物と同じ）。
   USB メモリのドライバ（uas・usb_storage）を外すと、USB のディスクは /dev から消え、読み込むと戻ってくる */
import type { LinuxRuntime } from '../runtime';
import { fail, out, parse, type Ctx } from './util';

interface ModDef {
  path?: string;          // /lib/modules/<版>/kernel/ から先。無ければカーネルに組み込み（builtin）
  desc: string;
  size: number;
  deps?: string[];
  author?: string;
  alias?: string[];
  parm?: string[];
  loaded?: string;        // 読み込んだときにカーネルが出すメッセージ（dmesg）
}

const GPL = 'GPL';
export const MODULES: Record<string, ModDef> = {
  ext4: { desc: 'Fourth Extended Filesystem', size: 0, author: "Remy Card, Stephen Tweedie, Andrew Morton, Andreas Dilger, Theodore Ts'o and others", alias: ['fs-ext4', 'ext3', 'fs-ext3'] },
  xfs: { path: 'fs/xfs/xfs.ko.zst', desc: 'SGI XFS with ACLs, security attributes, realtime, scrub, repair, quota, no debug enabled', size: 2396160, deps: ['libcrc32c'], author: 'Silicon Graphics, Inc.', alias: ['fs-xfs'], loaded: 'SGI XFS with ACLs, security attributes, realtime, scrub, repair, quota, no debug enabled' },
  libcrc32c: { path: 'lib/libcrc32c.ko.zst', desc: 'CRC32c (Castagnoli) calculations', size: 12288, author: 'Clay Haapala <chaapala@cisco.com>' },
  btrfs: { path: 'fs/btrfs/btrfs.ko.zst', desc: 'B-Tree File System', size: 2002944, deps: ['blake2b_generic', 'xor', 'raid6_pq', 'libcrc32c'], alias: ['fs-btrfs'], loaded: 'Btrfs loaded, zoned=yes, fsverity=yes' },
  blake2b_generic: { path: 'crypto/blake2b_generic.ko.zst', desc: 'BLAKE2b generic implementation', size: 24576 },
  xor: { path: 'crypto/xor.ko.zst', desc: 'RAID-XOR calculations', size: 20480 },
  raid6_pq: { path: 'lib/raid6/raid6_pq.ko.zst', desc: 'RAID6 Q-syndrome calculations', size: 126976 },
  vfat: { path: 'fs/fat/vfat.ko.zst', desc: 'VFAT filesystem support', size: 20480, deps: ['fat'], author: 'Gordon Chaffee', alias: ['fs-vfat'] },
  fat: { path: 'fs/fat/fat.ko.zst', desc: 'FAT filesystem support', size: 102400 },
  usb_storage: {
    path: 'drivers/usb/storage/usb-storage.ko.zst', desc: 'USB Mass Storage driver for Linux', size: 86016, author: 'Matthew Dharm <mdharm-usb@one-eyed-alien.net>',
    parm: ['delay_use:seconds to delay before using a new device (uint)', 'quirks:supplemental list of device IDs and their quirks (string)'],
  },
  uas: { path: 'drivers/usb/storage/uas.ko.zst', desc: 'USB Attached SCSI driver', size: 32768, deps: ['usb_storage'], author: 'Hans de Goede <hdegoede@redhat.com>, Matthew Wilcox and Sarah Sharp' },
  virtio_net: { path: 'drivers/net/virtio_net.ko.zst', desc: 'Virtio network driver', size: 77824, deps: ['net_failover'], parm: ['napi_weight:int', 'csum:bool', 'gso:bool', 'napi_tx:bool'] },
  net_failover: { path: 'drivers/net/net_failover.ko.zst', desc: 'Failover driver for Paravirtual drivers', size: 20480, deps: ['failover'] },
  failover: { path: 'net/core/failover.ko.zst', desc: 'Generic failover infrastructure/interface', size: 12288 },
  virtio_scsi: { path: 'drivers/scsi/virtio_scsi.ko.zst', desc: 'Virtio SCSI HBA driver', size: 28672 },
  virtio_rng: { path: 'drivers/char/hw_random/virtio-rng.ko.zst', desc: 'Virtio random number driver', size: 12288 },
  psmouse: { path: 'drivers/input/mouse/psmouse.ko.zst', desc: 'PS/2 mouse driver', size: 217088 },
  floppy: { path: 'drivers/block/floppy.ko.zst', desc: 'Floppy disk driver', size: 118784 },
  i2c_piix4: { path: 'drivers/i2c/busses/i2c-piix4.ko.zst', desc: 'PIIX4 SMBus driver', size: 32768 },
  pata_acpi: { path: 'drivers/ata/pata_acpi.ko.zst', desc: 'SCSI low-level driver for ATA in ACPI mode', size: 16384 },
  serio_raw: { path: 'drivers/input/serio/serio_raw.ko.zst', desc: 'Raw serio driver', size: 20480 },
  qemu_fw_cfg: { path: 'drivers/firmware/qemu_fw_cfg.ko.zst', desc: 'QEMU fw_cfg sysfs support', size: 20480 },
  input_leds: { path: 'drivers/input/input-leds.ko.zst', desc: 'Input -> LEDs Bridge', size: 12288 },
  joydev: { path: 'drivers/input/joydev.ko.zst', desc: 'Joystick device interfaces', size: 32768 },
  mac_hid: { path: 'drivers/macintosh/mac_hid.ko.zst', desc: 'Mouse button 2+3 emulation', size: 12288 },
  kvm: { path: 'arch/x86/kvm/kvm.ko.zst', desc: 'Kernel-based Virtual Machine', size: 1409024, deps: ['irqbypass'] },
  kvm_intel: { path: 'arch/x86/kvm/kvm-intel.ko.zst', desc: 'KVM support for Intel processors', size: 487424, deps: ['kvm'] },
  irqbypass: { path: 'virt/lib/irqbypass.ko.zst', desc: 'IRQ bypass manager utility module', size: 12288 },
  aesni_intel: { path: 'arch/x86/crypto/aesni-intel.ko.zst', desc: 'Rijndael (AES) Cipher Algorithm, Intel AES-NI instructions optimized', size: 356352 },
  sch_fq_codel: { path: 'net/sched/sch_fq_codel.ko.zst', desc: 'Fair Queue CoDel discipline', size: 24576 },
  binfmt_misc: { path: 'fs/binfmt_misc.ko.zst', desc: 'Miscellaneous binary format support', size: 28672 },
  nls_iso8859_1: { path: 'fs/nls/nls_iso8859-1.ko.zst', desc: 'NLS ISO 8859-1 (Latin 1; Western European Languages)', size: 12288 },
  efi_pstore: { path: 'drivers/firmware/efi/efi-pstore.ko.zst', desc: 'EFI variable backend for pstore', size: 12288 },
  dm_multipath: { path: 'drivers/md/dm-multipath.ko.zst', desc: 'device-mapper multipath target', size: 45056 },
  x_tables: { path: 'net/netfilter/x_tables.ko.zst', desc: '{ip,ip6,arp,eb}_tables backend module', size: 65536 },
  ip_tables: { path: 'net/ipv4/netfilter/ip_tables.ko.zst', desc: 'IPv4 packet filter', size: 32768, deps: ['x_tables'] },
  autofs4: { path: 'fs/autofs/autofs4.ko.zst', desc: 'Kernel automounter support', size: 57344 },
  pcspkr: { path: 'drivers/input/misc/pcspkr.ko.zst', desc: 'PC Speaker beeper driver', size: 12288, author: 'Vojtech Pavlik <vojtech@ucw.cz>' },
  dummy: { path: 'drivers/net/dummy.ko.zst', desc: 'Dummy netdevice driver which discards all packets sent to it', size: 12288, parm: ['numdummies:Number of dummy pseudo devices (int)'] },
  loop: { desc: 'Loopback device support', size: 0 },
};

/* 起動するたびに読むもの（仮想マシンのハードウェア）。先頭ほどあとで読んだもの */
const HARDWARE = ['binfmt_misc', 'nls_iso8859_1', 'input_leds', 'joydev', 'serio_raw', 'qemu_fw_cfg', 'mac_hid',
  'sch_fq_codel', 'dm_multipath', 'efi_pstore', 'ip_tables', 'x_tables', 'autofs4', 'aesni_intel', 'psmouse', 'virtio_net', 'net_failover', 'failover',
  'virtio_scsi', 'virtio_rng', 'floppy', 'i2c_piix4', 'pata_acpi', 'vfat', 'fat'];

export const kernelVersion = (rt: LinuxRuntime) => (rt.sys.distro === 'rhel' ? '5.14.0-427.13.1.el9_4.x86_64' : '6.8.0-45-generic');
const modDir = (rt: LinuxRuntime) => `/lib/modules/${kernelVersion(rt)}`;
const norm = (name: string) => name.replace(/-/g, '_');
const find = (name: string) => MODULES[norm(name)];
const builtin = (name: string) => !!find(name) && !find(name).path;
const file = (rt: LinuxRuntime, name: string) => `${modDir(rt)}/kernel/${find(name).path}`;

/* /etc/modprobe.d/*.conf の blacklist と、/etc/modules-load.d/*.conf の名前 */
function confLines(rt: LinuxRuntime, dir: string): string[] {
  return rt.adapter.entries(dir).filter((e) => e.name.endsWith('.conf'))
    .flatMap((e) => (rt.adapter.peek(`${dir}/${e.name}`) ?? '').split('\n')).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
}
const blacklisted = (rt: LinuxRuntime) => new Set(confLines(rt, '/etc/modprobe.d').filter((l) => /^blacklist\s/.test(l)).map((l) => norm(l.split(/\s+/)[1])));

/* 使っているもの: そのモジュールに頼っている、読み込み済みのモジュール */
const usersOf = (rt: LinuxRuntime, name: string) => rt.sys.modules.filter((m) => MODULES[m]?.deps?.includes(name));
/* モジュールの外から使われている数（マウントしているファイルシステム、マウントしている USB メモリ） */
function holds(rt: LinuxRuntime, name: string): number {
  const mounted = rt.sys.mounts.filter((m) => norm(m.fstype) === name).length;
  if (name === 'usb_storage') return rt.sys.mounts.filter((m) => rt.sys.disks.some((d) => d.usb && m.source === `/dev/${d.name}`)).length;
  return mounted;
}
const refcount = (rt: LinuxRuntime, name: string) => usersOf(rt, name).length + holds(rt, name);

/* ---- USB メモリ: ドライバがあれば /dev に現れる ---- */
function attachUsb(rt: LinuxRuntime): void {
  const sys = rt.sys;
  if (!sys.unplugged.length) return;
  sys.disks.push(...sys.unplugged);
  sys.unplugged = [];
  usbMessages(rt).forEach((m) => rt.log('kernel', m));
}
function detachUsb(rt: LinuxRuntime): void {
  const sys = rt.sys;
  const usb = sys.disks.filter((d) => d.usb);
  if (!usb.length) return;
  sys.unplugged.push(...usb);
  sys.disks = sys.disks.filter((d) => !d.usb);
  rt.log('kernel', 'sd 2:0:0:0: [sdb] Synchronizing SCSI cache');
}
/* USB メモリをつないだときのカーネルのメッセージ（dmesg） */
export function usbMessages(rt: LinuxRuntime): string[] {
  const disk = [...rt.sys.disks, ...rt.sys.unplugged].find((d) => d.usb && d.kind === 'disk');
  if (!disk) return [];
  const blocks = Math.floor(disk.size / 512);
  return [
    'usb-storage 1-1:1.0: USB Mass Storage device detected',
    'scsi host2: usb-storage 1-1:1.0',
    'scsi 2:0:0:0: Direct-Access     SanDisk  Ultra            1.00 PQ: 0 ANSI: 6',
    `sd 2:0:0:0: [${disk.name}] ${blocks} 512-byte logical blocks: (${(disk.size / 1e9).toFixed(1)} GB/${(disk.size / 1024 ** 3).toFixed(1)} GiB)`,
    `sd 2:0:0:0: [${disk.name}] Write Protect is off`,
    ` ${disk.name}: ${disk.name}1`,
    `sd 2:0:0:0: [${disk.name}] Attached SCSI removable disk`,
  ];
}

/* 読み込む（依存するものを先に）。読み込んだ順の名前を返す */
function load(rt: LinuxRuntime, name: string): string[] {
  const n = norm(name);
  if (rt.sys.modules.includes(n) || builtin(n)) return [];
  const done = (MODULES[n].deps ?? []).flatMap((d) => load(rt, d));
  rt.sys.modules.unshift(n);
  if (MODULES[n].loaded) rt.log('kernel', MODULES[n].loaded!);
  if (n === 'usb_storage') attachUsb(rt);
  return [...done, n];
}
/* マウントするときなど、要るときに自動で読み込む（組み込みのものと、知らないものは何もしない） */
export function ensureModule(rt: LinuxRuntime, name: string): void {
  if (find(name) && !builtin(name)) load(rt, name);
}
function unload(rt: LinuxRuntime, name: string): void {
  rt.sys.modules = rt.sys.modules.filter((m) => m !== name);
  if (name === 'usb_storage') detachUsb(rt);
}

/* 起動したとき: ハードウェアのもの（blacklist は除く）、USB メモリがあれば uas、/etc/modules-load.d、マウントするファイルシステム */
export function bootModules(rt: LinuxRuntime, fsTypes: string[]): void {
  const sys = rt.sys;
  sys.modules = [];
  const black = blacklisted(rt);
  const usb = [...sys.disks, ...sys.unplugged].some((d) => d.usb);
  if (usb) { sys.disks.push(...sys.unplugged); sys.unplugged = []; }
  const want = [...[...HARDWARE].reverse(), ...(usb ? ['uas'] : []), ...confLines(rt, '/etc/modules-load.d').map(norm), ...fsTypes.map(norm)];
  for (const m of want) if (find(m) && !black.has(m)) load(rt, m);
  /* uas も usb_storage も読まなければ、USB メモリは /dev に現れない */
  if (usb && !sys.modules.includes('usb_storage')) detachUsb(rt);
}

/* /lib/modules/<版> のファイル（find で探せるように）と、/etc/modprobe.d の既定の blacklist */
export function moduleFiles(rt: LinuxRuntime): void {
  const dir = `/usr${modDir(rt)}`;   // /lib は /usr/lib へのリンク
  for (const [name, m] of Object.entries(MODULES)) if (m.path) rt.adapter.put(`${dir}/kernel/${m.path}`, `\x7fELF ${name}\n`);
  rt.adapter.put(`${dir}/modules.dep`, Object.entries(MODULES).filter(([, m]) => m.path)
    .map(([, m]) => `kernel/${m.path}:${(m.deps ?? []).map((d) => ` kernel/${MODULES[d].path}`).join('')}`).join('\n') + '\n');
  rt.adapter.put(`${dir}/modules.builtin`, Object.entries(MODULES).filter(([, m]) => !m.path).map(([n]) => `kernel/fs/${n}/${n}.ko`).join('\n') + '\n');
  if (rt.sys.distro === 'ubuntu') {
    rt.adapter.put('/etc/modprobe.d/blacklist.conf', '# This file lists those modules which we don\'t want to be loaded by\n# alias expansion, usually so some other driver will be loaded for the\n# device instead.\n\n# evbug is a debug tool that should be loaded explicitly\nblacklist evbug\n\n# these drivers are very simple, the HID drivers are usually preferred\nblacklist usbmouse\nblacklist usbkbd\n\n# ugly and loud noise, getting on everyone\'s nerves; this should be done by a\n# nice pulseaudio bing (Ubuntu: #77010)\nblacklist pcspkr\n');
    rt.adapter.put('/etc/modules-load.d/modules.conf', '# /etc/modules: kernel modules to load at boot time.\n#\n# This file contains the names of kernel modules that should be loaded\n# at boot time, one per line. Lines beginning with "#" are ignored.\n# Parameters can be specified after the module name.\n\n');
  }
}

/* ---- コマンド ---- */
function lsmod(rt: LinuxRuntime, ctx: Ctx): number {
  const rows = rt.sys.modules.map((m) => {
    const users = usersOf(rt, m).map((u) => u);
    return `${m.padEnd(19)} ${String(MODULES[m].size).padStart(8)}  ${refcount(rt, m)}${users.length ? ` ${users.join(',')}` : ''}`;
  });
  return out(ctx, `Module                  Size  Used by\n${rows.join('\n')}\n`), 0;
}

function modinfo(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['F']);
  const field = p.values.get('F');
  let code = 0;
  for (const name of p.operands) {
    const m = find(name);
    if (!m) { code = fail(ctx, `modinfo: ERROR: Module ${name} not found.`); continue; }
    const n = norm(name);
    const kv: Array<[string, string]> = m.path
      ? [['filename', file(rt, n)], ['license', GPL], ['description', m.desc], ...(m.author ? [['author', m.author] as [string, string]] : []),
        ...(m.alias ?? []).map((a): [string, string] => ['alias', a]), ['depends', (m.deps ?? []).join(',')], ['retpoline', 'Y'], ['intree', 'Y'],
        ['name', n], ['vermagic', `${kernelVersion(rt)} SMP preempt mod_unload modversions `], ['sig_id', 'PKCS#7'], ['signer', 'Build time autogenerated kernel key'],
        ...(m.parm ?? []).map((x): [string, string] => ['parm', x])]
      : [['name', n], ['filename', '(builtin)'], ['license', GPL], ['file', `fs/${n}/${n}`], ['description', m.desc], ...(m.author ? [['author', m.author] as [string, string]] : []),
        ...(m.alias ?? []).map((a): [string, string] => ['alias', a])];
    if (field) out(ctx, kv.filter(([k]) => k === field).map(([, v]) => v).join('\n') + '\n');
    else out(ctx, kv.map(([k, v]) => `${`${k}:`.padEnd(16)}${v}`).join('\n') + '\n');
  }
  if (!p.operands.length) return fail(ctx, 'modinfo: ERROR: missing module or filename.');
  return code;
}

function modprobe(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  const remove = p.flags.has('r'), verbose = p.flags.has('v'), dry = p.flags.has('n');
  const names = p.operands;
  if (!names.length) return fail(ctx, 'modprobe: ERROR: missing parameters. See -h.');
  if (rt.identity()?.uid !== 0 && !dry) {
    return fail(ctx, remove ? `modprobe: FATAL: Error removing ${names[0]}: Operation not permitted` : `modprobe: ERROR: could not insert '${norm(names[0])}': Operation not permitted`);
  }
  for (const name of remove ? names : names.slice(0, 1)) {
    const n = norm(name);
    if (!find(n)) return fail(ctx, `modprobe: FATAL: Module ${name} not found in directory ${modDir(rt)}`);
    if (remove) {
      if (builtin(n)) return fail(ctx, `modprobe: FATAL: Module ${n} is builtin.`);
      if (!rt.sys.modules.includes(n)) continue;
      if (refcount(rt, n)) return fail(ctx, `modprobe: FATAL: Module ${n} is in use.`);
      /* 外したあと、誰も使わなくなった依存するものも外す */
      const gone: string[] = [];
      const drop = (m: string) => {
        if (!rt.sys.modules.includes(m) || refcount(rt, m)) return;
        if (!dry) unload(rt, m);
        gone.push(m);
        for (const d of MODULES[m].deps ?? []) drop(d);
      };
      drop(n);
      if (verbose || dry) out(ctx, gone.map((m) => `rmmod ${m}\n`).join(''));
    } else {
      if (dry) { out(ctx, `insmod ${file(rt, n)}\n`); continue; }
      const loaded = load(rt, n);
      if (verbose) out(ctx, loaded.map((m) => `insmod ${file(rt, m)} \n`).join(''));
    }
  }
  return 0;
}

function rmmod(rt: LinuxRuntime, ctx: Ctx): number {
  const [name] = parse(ctx.args).operands;
  if (!name) return fail(ctx, 'rmmod: ERROR: missing module name.');
  const n = norm(name.replace(/^.*\//, '').replace(/\.ko(\.zst)?$/, ''));
  if (rt.identity()?.uid !== 0) return fail(ctx, `rmmod: ERROR: could not remove '${n}': Operation not permitted\nrmmod: ERROR: could not remove module ${n}: Operation not permitted`);
  if (builtin(n)) return fail(ctx, `rmmod: ERROR: Module ${n} is builtin.`);
  if (!rt.sys.modules.includes(n)) return fail(ctx, `rmmod: ERROR: Module ${n} is not currently loaded`);
  const users = usersOf(rt, n);
  if (users.length || refcount(rt, n)) return fail(ctx, `rmmod: ERROR: Module ${n} is in use${users.length ? ` by: ${users.join(' ')}` : ''}`);
  unload(rt, n);
  return 0;
}

/* insmod はファイルを1つ読むだけ。依存するものが無ければ失敗する（modprobe との違い） */
function insmod(rt: LinuxRuntime, ctx: Ctx): number {
  const [path] = parse(ctx.args).operands;
  if (!path) return fail(ctx, 'Usage:\n\tinsmod [options] filename [args]');
  const n = norm(path.replace(/^.*\//, '').replace(/\.ko(\.zst)?$/, ''));
  if (!find(n) || !rt.adapter.meta(rt.resolvePath(path, ctx.cwd))) return fail(ctx, `insmod: ERROR: could not load module ${path}: No such file or directory`);
  if (rt.identity()?.uid !== 0) return fail(ctx, `insmod: ERROR: could not insert module ${path}: Operation not permitted`);
  if (rt.sys.modules.includes(n)) return fail(ctx, `insmod: ERROR: could not insert module ${path}: File exists`);
  const missing = (MODULES[n].deps ?? []).filter((d) => !rt.sys.modules.includes(d));
  if (missing.length) {
    rt.log('kernel', `${n}: Unknown symbol ${missing[0]}_init (err -2)`);
    return fail(ctx, `insmod: ERROR: could not insert module ${path}: Unknown symbol in module`);
  }
  rt.sys.modules.unshift(n);
  if (MODULES[n].loaded) rt.log('kernel', MODULES[n].loaded!);
  if (n === 'usb_storage') attachUsb(rt);
  return 0;
}

export function registerModules(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('lsmod', async (ctx) => lsmod(rt, ctx));
  a.define('modinfo', async (ctx) => modinfo(rt, ctx));
  a.define('modprobe', async (ctx) => modprobe(rt, ctx));
  a.define('rmmod', async (ctx) => rmmod(rt, ctx));
  a.define('insmod', async (ctx) => insmod(rt, ctx));
  a.define('depmod', async (ctx) => (rt.identity()?.uid !== 0 ? fail(ctx, `depmod: ERROR: could not open directory ${modDir(rt)}: Permission denied`) : 0));
}
