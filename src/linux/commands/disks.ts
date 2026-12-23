/* ディスクとマウント: lsblk / fdisk -l / blkid / mkfs / mount / umount / df / du
   ------------------------------------------------------------------
   ディスクとマウントの一覧は SystemState に持ち、/etc/fstab は本物のファイル（mount -a が読む）。
   パーティションの中身は Disk.tree にしまっておき、mount でそのディレクトリの中身と入れ替える（umount で戻す）。
   ponytail: -o ro は記録するだけで、書き込みは止めない。df の Used はファイルを置いても増えない */
import { now as clockNow } from '../clock';
import type { DiskSpec, LinuxRuntime } from '../runtime';
import type { Disk, Mount } from '../sys';
import { ensureModule } from './modules';
import { interactiveFdisk } from './storage';
import { fail, human, out, parse, type Ctx } from './util';

const GiB = 1024 ** 3;

export function parseSize(s: string): number {
  const m = /^([\d.]+)\s*([KMGT]?)i?B?$/i.exec(s.trim());
  if (!m) return 0;
  return Math.round(Number(m[1]) * 1024 ** ' KMGT'.indexOf(m[2].toUpperCase() || ' '));
}

export const uuid = (seed: string) => {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const hex = (n: number, len: number) => ((h = Math.imul(h ^ n, 16777619) >>> 0).toString(16).padStart(8, '0') + h.toString(16)).slice(0, len);
  return `${hex(1, 8)}-${hex(2, 4)}-4${hex(3, 3)}-a${hex(4, 3)}-${hex(5, 12)}`;
};

/* パーティションの種類（fdisk の Type）。t コマンドの別名と、MBR の Id */
export const PTYPES: Record<'gpt' | 'dos', Record<string, string>> = {
  gpt: { linux: 'Linux filesystem', swap: 'Linux swap', uefi: 'EFI System', bios: 'BIOS boot', lvm: 'Linux LVM', home: 'Linux home', raid: 'Linux RAID' },
  dos: { linux: 'Linux', swap: 'Linux swap / Solaris', uefi: 'EFI (FAT-12/16/32)', lvm: 'Linux LVM', raid: 'Linux raid autodetect' },
};
export const DOS_ID: Record<string, string> = { Linux: '83', 'Linux swap / Solaris': '82', 'EFI (FAT-12/16/32)': 'ef', 'Linux LVM': '8e', 'Linux raid autodetect': 'fd' };
export const diskIdOf = (table: 'gpt' | 'dos', seed: string) => (table === 'gpt' ? uuid(`gpt${seed}`).toUpperCase() : `0x${uuid(`dos${seed}`).slice(0, 8)}`);
/* 区切りの中で使える最後のセクタ（GPT は最後の33セクタを控えに使う） */
export const lastSector = (d: Disk) => Math.floor(d.size / 512) - (d.table === 'gpt' ? 34 : 1);
export const partsOf = (rt: LinuxRuntime, d: Disk) => rt.sys.disks.filter((x) => x.kind === 'part' && x.name.startsWith(d.name) && /^\d+$/.test(x.name.slice(d.name.length)));

/* 起動時のディスク。教材の env.disks で2台目以降を足せる（パーティションはフォーマットしていない状態） */
export function bootDisks(rt: LinuxRuntime, extra: DiskSpec[]): void {
  const sys = rt.sys;
  const root = uuid('root');
  sys.disks = [
    { name: 'sda', size: 25 * GiB, kind: 'disk', table: 'gpt', diskId: diskIdOf('gpt', 'sda') },
    { name: 'sda1', size: 24.9 * GiB, kind: 'part', fstype: 'ext4', uuid: root, label: 'cloudimg-rootfs', ptype: 'Linux filesystem', mounts: 9 },
    { name: 'sda14', size: 4 * 1024 ** 2, kind: 'part', ptype: 'BIOS boot' },
    { name: 'sda15', size: 106 * 1024 ** 2, kind: 'part', fstype: 'vfat', uuid: '7C3A-19F2', label: 'UEFI', ptype: 'EFI System' },
  ];
  const lines: string[] = [];
  for (const d of extra) {
    const table = d.table ?? (d.parts?.length ? 'gpt' : undefined);
    sys.disks.push({ name: d.name, size: parseSize(d.size), kind: 'disk', usb: d.usb, table, diskId: table && diskIdOf(table, d.name) });
    (d.parts ?? []).forEach((p, i) => {
      const name = `${d.name}${i + 1}`;
      const id = p.fstype === 'vfat' ? uuid(d.name + i).toUpperCase().replace(/^(.{4})(.{4}).*/, '$1-$2') : p.fstype ? uuid(d.name + i) : undefined;   // vfat の UUID は 7C3A-19F2 の形
      sys.disks.push({ name, size: parseSize(p.size), kind: 'part', fstype: p.fstype, usb: d.usb, uuid: id, label: p.label, errors: p.errors, mounts: p.fstype ? 3 : undefined,
        ptype: PTYPES[table ?? 'gpt'][p.type === 'swap' ? 'swap' : 'linux'] });
      if (p.mount) { lines.push(`/dev/${name}  ${p.mount}  ${p.fstype}  defaults  0  2`); rt.adapter.mkdirp(p.mount); }
    });
  }
  /* 開始セクタは、区切りの先頭（2048）から順に並べる */
  for (const d of sys.disks.filter((x) => x.kind === 'disk')) {
    let start = 2048;
    for (const p of partsOf(rt, d)) {
      p.start = start;
      p.sectors = Math.min(Math.round(p.size / 512), lastSector(d) - start + 1);
      start += p.sectors;
    }
  }
  sys.mounts = [
    { source: '/dev/sda1', target: '/', fstype: 'ext4', options: 'rw,relatime,discard,errors=remount-ro,commit=30' },
    { source: '/dev/sda15', target: '/boot/efi', fstype: 'vfat', options: 'rw,relatime,fmask=0077,dmask=0077' },
  ];
  rt.adapter.put('/etc/fstab', `# /etc/fstab: static file system information.\n#\n# <file system>  <mount point>  <type>  <options>  <dump>  <pass>\nUUID=${root}  /          ext4  discard,errors=remount-ro  0  1\nUUID=7C3A-19F2  /boot/efi  vfat  umask=0077  0  1\n/swap.img  none  swap  sw  0  0\n${lines.map((l) => l + '\n').join('')}`);
  /* Ubuntu が最初から作っている swap ファイル（2GiB） */
  rt.adapter.put('/swap.img', '');
  rt.adapter.setMeta('/swap.img', { mode: 0o600 });
  for (const dir of ['/mnt', '/media', '/boot/efi']) rt.adapter.mkdirp(dir);
  /* /dev/sda・/dev/sdb1 …。番号は lsblk の MAJ:MIN と同じ（1台目が 8:0、2台目が 8:16） */
  rt.adapter.setDevices(() => sys.disks.flatMap((d) => {
    if (d.kind === 'raid') return [{ name: d.name, kind: 'b' as const, major: 9, minor: minorOf(rt, d), group: 'disk', mode: 0o660 }];
    if (d.kind !== 'lvm') return [{ name: d.name, kind: 'b' as const, major: 8, minor: minorOf(rt, d), group: 'disk', mode: 0o660 }];
    /* 論理ボリュームは dm-0 と、/dev/mapper/VG-LV・/dev/VG/LV の3つの名前で見える */
    const n = minorOf(rt, d), lv = rt.sys.lvs.find((x) => `mapper/${x.vg}-${x.name}` === d.name);
    return [`dm-${n}`, d.name, ...(lv ? [`${lv.vg}/${lv.name}`] : [])].map((name) => ({ name, kind: 'b' as const, major: 252, minor: n, group: 'disk', mode: 0o660 }));
  }));
}

function minorOf(rt: LinuxRuntime, d: Disk): number {
  if (d.kind === 'lvm') return rt.sys.disks.filter((x) => x.kind === 'lvm').indexOf(d);
  if (d.kind === 'raid') return rt.sys.disks.filter((x) => x.kind === 'raid').indexOf(d);
  const disks = rt.sys.disks.filter((x) => x.kind === 'disk');
  const parent = disks.find((x) => d.name.startsWith(x.name) && /^\d*$/.test(d.name.slice(x.name.length)))!;
  return disks.indexOf(parent) * 16 + Number(d.name.slice(parent.name.length) || 0);
}

const PSEUDO: Mount[] = [
  { source: 'sysfs', target: '/sys', fstype: 'sysfs', options: 'rw,nosuid,nodev,noexec,relatime' },
  { source: 'proc', target: '/proc', fstype: 'proc', options: 'rw,nosuid,nodev,noexec,relatime' },
  { source: 'udev', target: '/dev', fstype: 'devtmpfs', options: 'rw,nosuid,relatime,size=1972376k,mode=755' },
  { source: 'tmpfs', target: '/run', fstype: 'tmpfs', options: 'rw,nosuid,nodev,noexec,relatime,size=400916k,mode=755' },
  { source: 'tmpfs', target: '/dev/shm', fstype: 'tmpfs', options: 'rw,nosuid,nodev' },
];

export const dev = (rt: LinuxRuntime, spec: string): Disk | undefined => {
  if (spec.startsWith('UUID=')) return rt.sys.disks.find((d) => d.uuid === spec.slice(5).replace(/"/g, ''));
  if (spec.startsWith('LABEL=')) return rt.sys.disks.find((d) => d.fstype && d.label === spec.slice(6).replace(/"/g, ''));
  /* 論理ボリュームは /dev/VG/LV・/dev/dm-0 でも呼べる */
  const lv = rt.sys.lvs.find((x) => spec === `/dev/${x.vg}/${x.name}`);
  if (lv) return rt.sys.disks.find((d) => d.name === `mapper/${lv.vg}-${lv.name}`);
  const dm = /^\/dev\/dm-(\d+)$/.exec(spec);
  if (dm) return rt.sys.disks.filter((d) => d.kind === 'lvm')[Number(dm[1])];
  return rt.sys.disks.find((d) => `/dev/${d.name}` === spec);
};
const isRoot = (rt: LinuxRuntime) => rt.identity()?.uid === 0;

function lsblk(rt: LinuxRuntime, ctx: Ctx): number {
  const f = parse(ctx.args).flags;
  const mounted = (d: Disk) => [...rt.sys.mounts.filter((m) => m.source === `/dev/${d.name}`).map((m) => m.target), ...rt.sys.swaps.filter((w) => w.name === `/dev/${d.name}`).map(() => '[SWAP]')].join(',');
  const size = (n: number) => { const g = n / GiB; return g >= 1 ? `${Number(g.toFixed(1))}G` : `${Math.round(n / 1024 ** 2)}M`; };
  const want = parse(ctx.args, ['o']).operands.map((x) => x.replace(/^\/dev\//, ''));
  const disks = rt.sys.disks.filter((d) => d.kind === 'disk' && (!want.length || want.some((w) => w.startsWith(d.name))));
  const rows: string[][] = [];
  disks.forEach((d) => {
    const parts = rt.sys.disks.filter((p) => p.kind === 'part' && p.name.startsWith(d.name));
    const line = (x: Disk, name: string, minor: number) => (f.has('f')
      ? [name, x.fstype ?? '', x.label ?? '', x.uuid ?? '', mounted(x)]
      : [name, `8:${minor}`, x.usb ? '1' : '0', size(x.size), '0', x.kind, mounted(x)]);   // RM: 取り外せるもの（USB メモリ）は 1
    /* 物理ボリュームなら、その上に作った論理ボリュームを下に並べる */
    const lvsOn = (x: Disk) => rt.sys.lvs.filter((l) => l.on.some((o) => o.pv === `/dev/${x.name}`)).map((l) => rt.sys.disks.find((y) => y.name === `mapper/${l.vg}-${l.name}`)!).filter(Boolean);
    const lvLine = (x: Disk, pre: string) => { const r = line(x, `${pre}${x.name.slice(7)}`, 0); if (!f.has('f')) r[1] = `252:${minorOf(rt, x)}`; return r; };
    rows.push(line(d, d.name, minorOf(rt, d)));
    lvsOn(d).forEach((x, i, all2) => rows.push(lvLine(x, i === all2.length - 1 ? '└─' : '├─')));
    parts.forEach((p, i) => {
      const lastPart = i === parts.length - 1;
      rows.push(line(p, `${lastPart ? '└─' : '├─'}${p.name}`, minorOf(rt, p)));
      lvsOn(p).forEach((x, j, all2) => rows.push(lvLine(x, `${lastPart ? '  ' : '│ '}${j === all2.length - 1 ? '└─' : '├─'}`)));
      /* ソフトウェア RAID の部品なら、アレイ（md0）と、その上の論理ボリュームを下に並べる。ponytail: TYPE は raid1 だけ */
      const pre = lastPart ? '  ' : '│ ';
      rt.sys.disks.filter((r) => r.kind === 'raid' && r.members?.includes(p.name)).forEach((r, j, all2) => {
        const last = j === all2.length - 1;
        const row = line(r, `${pre}${last ? '└─' : '├─'}${r.name}`, 0);
        if (!f.has('f')) { row[1] = `9:${minorOf(rt, r)}`; row[5] = 'raid1'; }
        rows.push(row);
        lvsOn(r).forEach((x, k, all3) => rows.push(lvLine(x, `${pre}${last ? '  ' : '│ '}${k === all3.length - 1 ? '└─' : '├─'}`)));
      });
    });
  });
  const head = f.has('f') ? ['NAME', 'FSTYPE', 'LABEL', 'UUID', 'MOUNTPOINTS'] : ['NAME', 'MAJ:MIN', 'RM', 'SIZE', 'RO', 'TYPE', 'MOUNTPOINTS'];
  const all = [head, ...rows];
  const w = head.map((_, i) => Math.max(...all.map((r) => r[i].length)));
  const right = f.has('f') ? [] : [2, 3, 4];
  return out(ctx, all.map((r) => r.map((v, i) => (right.includes(i) ? v.padStart(w[i]) : v.padEnd(w[i]))).join(' ').trimEnd()).join('\n') + '\n'), 0;
}

/* fdisk -l と、fdisk の p が出す表。parts を渡せば、まだ書き込んでいない区切りも見せられる */
export function diskReport(d: Disk, parts: Disk[], table = d.table, diskId = d.diskId): string {
  const sectors = Math.floor(d.size / 512);
  let text = `Disk /dev/${d.name}: ${sizeText(d.size)}, ${d.size} bytes, ${sectors} sectors\nDisk model: ${d.usb ? 'Ultra           ' : 'QEMU HARDDISK   '}\nUnits: sectors of 1 * 512 = 512 bytes\nSector size (logical/physical): 512 bytes / 512 bytes\nI/O size (minimum/optimal): 512 bytes / 512 bytes\n`;
  if (!table) return text;
  text += `Disklabel type: ${table}\nDisk identifier: ${diskId}\n`;
  if (!parts.length) return text;
  const head = table === 'gpt' ? ['Device', 'Start', 'End', 'Sectors', 'Size', 'Type'] : ['Device', 'Boot', 'Start', 'End', 'Sectors', 'Size', 'Id', 'Type'];
  const rows = parts.map((p) => {
    const cells = [`/dev/${p.name}`, String(p.start), String(p.start! + p.sectors! - 1), String(p.sectors), sizeText(p.sectors! * 512).replace(/ (.)iB$/, '$1').replace(/ B$/, 'B'), p.ptype ?? ''];
    return table === 'gpt' ? cells : [cells[0], '', ...cells.slice(1, 5), DOS_ID[p.ptype ?? ''] ?? '83', cells[5]];
  });
  const all = [head, ...rows];
  const w = head.map((_, i) => Math.max(...all.map((r) => r[i].length)));
  const left = (h: string) => h === 'Device' || h === 'Type' || h === 'Boot';
  return `${text}\n${all.map((r) => r.map((v, i) => (i === r.length - 1 ? v : left(head[i]) ? v.padEnd(w[i]) : v.padStart(w[i]))).join(' ')).join('\n')}\n`;
}
/* fdisk の大きさの書き方（10 GiB、4.9 GiB） */
export const sizeText = (bytes: number) => {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let v = bytes, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${Number(v.toFixed(1))} ${units[i]}`;
};

function fdisk(rt: LinuxRuntime, ctx: Ctx): number | Promise<number> {
  const p = parse(ctx.args);
  const targets = p.operands.length ? p.operands : rt.sys.disks.filter((d) => d.kind === 'disk').map((d) => `/dev/${d.name}`);
  if (!p.flags.has('l')) {
    if (!p.operands.length) return fail(ctx, 'Usage:\n fdisk [options] <disk>         change partition table\n fdisk [options] -l [<disk>...] list partition table(s)');
    if (!isRoot(rt)) return fail(ctx, `fdisk: cannot open ${p.operands[0]}: Permission denied`);
    const d = dev(rt, p.operands[0]);
    if (!d || d.kind !== 'disk') return fail(ctx, `fdisk: cannot open ${p.operands[0]}: No such file or directory`);
    return interactiveFdisk(rt, ctx, d);
  }
  if (!isRoot(rt)) return fail(ctx, `fdisk: cannot open ${targets[0]}: Permission denied`);
  let text = '';
  for (const t of targets) {
    const d = dev(rt, t);
    if (!d) return fail(ctx, `fdisk: cannot open ${t}: No such file or directory`);
    text += diskReport(d, partsOf(rt, d)) + '\n';
  }
  return out(ctx, text), 0;
}

function mkfs(rt: LinuxRuntime, ctx: Ctx, type?: string): number {
  const p = parse(ctx.args, ['t', 'L', 'n']);
  const fstype = type ?? p.values.get('t') ?? 'ext2';
  const target = p.operands[0];
  if (!target) return fail(ctx, `Usage: mkfs.${fstype} [-L label] device`);
  if (!isRoot(rt)) return fail(ctx, `mkfs.${fstype}: Permission denied while trying to determine filesystem size`);
  const d = dev(rt, target);
  if (!d) return fail(ctx, `mke2fs: The file ${target} does not exist and no size was specified.`);
  const on = rt.sys.mounts.find((m) => m.source === `/dev/${d.name}`);
  if (on) return fail(ctx, fstype === 'xfs'
    ? `mkfs.xfs: ${target} contains a mounted filesystem`
    : `mke2fs 1.47.0 (5-Feb-2023)\n${target} contains a ${d.fstype} file system\n\tlast mounted on ${on.target}\nmkfs.${fstype}: ${target} is mounted; will not make a filesystem here!`);
  /* mkfs.xfs は、もうファイルシステムがあると -f が無ければ断る（ext 系は黙って作り直す） */
  if (fstype === 'xfs' && d.fstype && d.fstype !== 'swap' && !p.flags.has('f')) return fail(ctx, `mkfs.xfs: ${target} appears to contain an existing filesystem (${d.fstype}).\nmkfs.xfs: Use the -f option to force overwrite.`);
  if (d.kind === 'disk' && partsOf(rt, d).length) return fail(ctx, `mke2fs 1.47.0 (5-Feb-2023)\nFound a ${d.table} partition table in ${target}\nProceed anyway? (y,N) n`);
  const swapping = rt.sys.swaps.some((w) => w.name === `/dev/${d.name}`);
  if (swapping) return fail(ctx, `mkfs.${fstype}: ${target} is apparently in use by the system; will not make a filesystem here!`);
  d.fstype = fstype;
  d.uuid = fstype === 'vfat' ? uuid(d.name + clockNow()).toUpperCase().replace(/^(.{4})(.{4}).*/, '$1-$2') : uuid(d.name + clockNow());
  d.label = p.values.get(fstype === 'vfat' ? 'n' : 'L');
  d.errors = false;
  d.mounts = 0;
  d.tree = rt.adapter.emptyTree(fstype.startsWith('ext'));   // フォーマットすると、前の中身は消える
  const blocks = Math.floor(d.size / 4096);
  if (fstype === 'vfat') return out(ctx, 'mkfs.fat 4.2 (2021-01-31)\n'), 0;
  out(ctx, fstype === 'xfs'
    ? `meta-data=${target}              isize=512    agcount=4, agsize=${Math.floor(blocks / 4)} blks\ndata     =                       bsize=4096   blocks=${blocks}, imaxpct=25\nnaming   =version 2              bsize=4096   ascii-ci=0, ftype=1\nlog      =internal log           bsize=4096   blocks=16384, version=2\n`
    : `mke2fs 1.47.0 (5-Feb-2023)\nCreating filesystem with ${blocks} 4k blocks and ${Math.floor(blocks / 4)} inodes\nFilesystem UUID: ${d.uuid}\nSuperblock backups stored on blocks: \n\t32768, 98304, 163840, 229376, 294912, 819200, 884736, 1605632\n\n`
      + 'Allocating group tables: done                            \nWriting inode tables: done                            \nCreating journal (16384 blocks): done\nWriting superblocks and filesystem accounting information: done\n\n');
  return 0;
}

/* 1つマウントする。失敗したら mount が出すエラー文 */
export function mountOne(rt: LinuxRuntime, spec: string, target: string, opts: string): string | null {
  const abs = rt.resolvePath(target, '/');
  /* つながったら、起動のときに失敗した印（systemctl --failed の mnt-share.mount）を消す */
  if (/^[^/\s]+:\//.test(spec)) {
    const err = rt.sys.netMount ? rt.sys.netMount(spec, abs, opts) : `mount: ${abs}: bad option; for several filesystems (e.g. nfs, cifs) you might need a /sbin/mount.<type> helper program.`;
    if (!err) rt.sys.services.delete(`${abs.replace(/^\//, '').replace(/\//g, '-')}.mount`);
    return err;
  }
  const d = dev(rt, spec);
  if (!d) return `mount: ${abs}: special device ${spec} does not exist.`;
  if (rt.adapter.meta(abs)?.type !== 'directory') return `mount: ${abs}: mount point does not exist.`;
  const already = rt.sys.mounts.find((m) => m.source === `/dev/${d.name}`);
  if (already) return `mount: ${abs}: /dev/${d.name} already mounted on ${already.target}.`;
  if (!d.fstype || d.kind === 'disk' || d.fstype === 'swap') return `mount: ${abs}: wrong fs type, bad option, bad superblock on /dev/${d.name}, missing codepage or helper program, or other error.\n       dmesg(1) may have more information after failed mount system call.`;
  if (rt.sys.swaps.some((w) => w.name === `/dev/${d.name}`)) return `mount: ${abs}: /dev/${d.name} already mounted or mount point busy.`;
  /* ファイルシステムのモジュールは、マウントするときに読み込まれる（xfs など） */
  ensureModule(rt, d.fstype);
  d.tree ??= rt.adapter.emptyTree(d.fstype.startsWith('ext'));
  d.mounts = (d.mounts ?? 0) + 1;
  d.lastOn = abs;
  const tag = d.fstype === 'xfs' ? `XFS (${d.name})` : d.fstype.startsWith('ext') ? `EXT4-fs (${d.name})` : '';
  if (tag && d.errors) rt.log('kernel', `${tag}: warning: mounting fs with errors, running e2fsck is recommended`, { prio: 4 });
  if (d.fstype === 'xfs') { rt.log('kernel', `${tag}: Mounting V5 Filesystem ${d.uuid}`); rt.log('kernel', `${tag}: Ending clean mount`); }
  else if (tag) rt.log('kernel', `${tag}: mounted filesystem ${d.uuid} r/w with ordered data mode. Quota mode: none.`);
  rt.sys.mounts.push({ source: `/dev/${d.name}`, target: abs, fstype: d.fstype, options: opts || 'rw,relatime', under: rt.adapter.swapTree(abs, d.tree) });
  return null;
}

/* /etc/fstab の swap の行（/swap.img none swap sw 0 0） */
export function fstabSwaps(rt: LinuxRuntime): string[] {
  return (rt.adapter.peek('/etc/fstab') ?? '').split('\n').map((l) => l.replace(/#.*/, '').trim().split(/\s+/)).filter((f) => f.length >= 3 && f[2] === 'swap').map((f) => f[0]);
}

export function fstab(rt: LinuxRuntime) {
  return (rt.adapter.peek('/etc/fstab') ?? '').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean).map((l) => l.split(/\s+/))
    .filter((f) => f.length >= 3 && f[1] !== 'none' && f[2] !== 'swap');
}

function mount(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['t', 'o']);
  if (!p.operands.length && !p.flags.has('a')) {
    const type = p.values.get('t');
    const list = [...PSEUDO, ...rt.sys.mounts].filter((m) => !type || m.fstype === type);
    return out(ctx, list.map((m) => `${m.source} on ${m.target} type ${m.fstype} (${m.options})`).join('\n') + '\n'), 0;
  }
  if (!isRoot(rt)) return fail(ctx, `mount: ${p.flags.has('a') ? '--all' : p.operands.at(-1)}: must be superuser to use mount.`, 32);
  let code = 0;
  if (p.flags.has('a')) {
    for (const [spec, target, , options] of fstab(rt)) {
      if (rt.sys.mounts.some((m) => m.target === target)) continue;
      const err = mountOne(rt, spec, target, options === 'defaults' ? '' : options);
      if (err) code = fail(ctx, err, 32);
    }
    return code;
  }
  let [spec, target] = p.operands;
  /* -o remount,ro: つないだまま、オプションだけ付け直す（ponytail: ro にしても、書き込みは止まらない） */
  const o = p.values.get('o') ?? '';
  if (o.split(',').includes('remount')) {
    const where = rt.resolvePath(target ?? spec, ctx.cwd);
    const m = rt.sys.mounts.find((x) => x.target === where || x.source === where);
    if (!m) return fail(ctx, `mount: ${target ?? spec}: mount point not mounted or bad option.`, 32);
    const add = o.split(',').filter((x) => x && x !== 'remount');
    let opts = m.options.split(',').filter((x) => !add.some((a2) => (a2 === 'ro' || a2 === 'rw') ? x === 'ro' || x === 'rw' : x === a2));
    opts = [...add.filter((x) => x === 'ro' || x === 'rw'), ...opts, ...add.filter((x) => x !== 'ro' && x !== 'rw')];
    m.options = opts.join(',');
    return 0;
  }
  if (!target) {
    /* mount /mnt/data のように片方だけなら /etc/fstab から探す */
    const hit = fstab(rt).find((f) => f[0] === spec || f[1] === spec);
    if (!hit) return fail(ctx, `mount: ${spec}: can't find in /etc/fstab.`, 1);
    [spec, target] = hit;
  }
  const err = mountOne(rt, spec, target, p.values.get('o') ?? '');
  return err ? fail(ctx, err, 32) : 0;
}

/* reboot の前に: / と /boot/efi 以外を全部外す（中身をパーティションにしまう） */
export function unmountAll(rt: LinuxRuntime): void {
  for (const m of [...rt.sys.mounts].reverse()) {
    if (m.target === '/' || m.target === '/boot/efi') continue;
    const d = dev(rt, m.source);
    /* 外した中身はディスクにしまう（NFS なら相手のサーバーのもの。しまわない） */
    if (m.under) { const t = rt.adapter.swapTree(m.target, m.under); if (d) d.tree = t; }
    rt.sys.mounts = rt.sys.mounts.filter((x) => x !== m);
  }
}

function umount(rt: LinuxRuntime, ctx: Ctx): number {
  const target = parse(ctx.args).operands[0];
  if (!target) return fail(ctx, 'umount: bad usage\nTry \'umount --help\' for more information.', 1);
  const abs = target.startsWith('/dev/') ? target : rt.resolvePath(target, ctx.cwd);
  const m = rt.sys.mounts.find((x) => x.target === abs || x.source === abs);
  if (!isRoot(rt)) return fail(ctx, `umount: ${abs}: must be superuser to unmount.`, 32);
  if (!m) return fail(ctx, `umount: ${abs}: not mounted.`, 32);
  if (m.target === '/' || m.target === '/boot/efi' || rt.cwd === m.target || rt.cwd.startsWith(m.target + '/')) return fail(ctx, `umount: ${m.target}: target is busy.`, 32);
  rt.sys.mounts = rt.sys.mounts.filter((x) => x !== m);
  const d = dev(rt, m.source);
  if (m.under) { const t = rt.adapter.swapTree(m.target, m.under); if (d) d.tree = t; }
  return 0;
}

function df(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  const f = p.flags;
  interface Row { fs: string; type: string; size: number; used: number; target: string; inodes: number; iused: number }
  const tmp = (target: string, size: number, used: number): Row => ({ fs: 'tmpfs', type: 'tmpfs', size, used, target, inodes: 489414, iused: 800 });
  const disk = (m: Mount): Row => {
    const d = dev(rt, m.source);
    const size = (d?.fsSize ?? d?.size ?? GiB) * 0.96;
    const used = m.target === '/' ? 4.2 * GiB : m.target === '/boot/efi' ? 6.1 * 1024 ** 2 : 24 * 1024;
    return { fs: m.source, type: m.fstype, size, used, target: m.target, inodes: Math.floor(size / 16384), iused: m.target === '/' ? 131245 : 11 };
  };
  let rows: Row[] = [tmp('/run', 391.5 * 1024 ** 2, 1.1 * 1024 ** 2), ...rt.sys.mounts.filter((m) => m.target === '/').map(disk), tmp('/dev/shm', 1.9 * GiB, 0), tmp('/run/lock', 5 * 1024 ** 2, 0),
    ...rt.sys.mounts.filter((m) => m.target !== '/').map(disk), tmp(`/run/user/${rt.identity(rt.user)?.uid ?? 1000}`, 391.5 * 1024 ** 2, 12 * 1024)];
  if (p.operands.length) {
    /* パスを書いたら、そのパスが入っているファイルシステムだけ */
    rows = p.operands.map((o) => {
      const abs = rt.resolvePath(o, ctx.cwd);
      return [...rows].filter((r) => r.target === '/' || abs === r.target || abs.startsWith(r.target + '/')).sort((a, b) => b.target.length - a.target.length)[0];
    });
  }
  const num = (n: number) => (f.has('h') ? human(Math.round(n)) : String(Math.round(n / 1024)));
  const head = f.has('i') ? ['Filesystem', 'Inodes', 'IUsed', 'IFree', 'IUse%', 'Mounted on']
    : ['Filesystem', ...(f.has('T') ? ['Type'] : []), f.has('h') ? 'Size' : '1K-blocks', 'Used', f.has('h') ? 'Avail' : 'Available', 'Use%', 'Mounted on'];
  const table = [head, ...rows.map((r) => (f.has('i')
    ? [r.fs, String(r.inodes), String(r.iused), String(r.inodes - r.iused), `${Math.ceil((r.iused / r.inodes) * 100)}%`, r.target]
    : [r.fs, ...(f.has('T') ? [r.type] : []), num(r.size), num(r.used), num(r.size - r.used), `${Math.ceil((r.used / r.size) * 100)}%`, r.target]))];
  /* GNU df と同じ最小の幅（Filesystem は14、数字は5、Use% は4）で、左の2つは左寄せ、数字は右寄せ */
  const min = (h: string) => (h === 'Filesystem' ? 14 : h === 'Type' ? 4 : h === 'Use%' ? 4 : h === 'Mounted on' ? 0 : 5);
  const w = head.map((h, i) => Math.max(min(h), ...table.map((r) => r[i].length)));
  const left = (h: string) => h === 'Filesystem' || h === 'Type' || h === 'Mounted on';
  return out(ctx, table.map((r) => r.map((v, i) => (left(head[i]) ? v.padEnd(w[i]) : v.padStart(w[i]))).join(' ').trimEnd()).join('\n') + '\n'), 0;
}

/* du: Lifo の du は -sh をまとめて書けず、バイト数を出す。GNU と同じく、4K のブロックに切り上げた量を 1K 単位で出す。
   ディレクトリそのものも4K使う。同じ inode（ハードリンク）は1回だけ数える */
function du(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['d', 'max-depth']);
  const f = p.flags;
  const depthArg = p.values.get('d') ?? p.values.get('max-depth');
  const maxDepth = f.has('s') ? 0 : depthArg !== undefined ? Number(depthArg) : Infinity;
  const show = (bytes: number) => (f.has('h') ? human(bytes) : f.has('m') ? String(Math.ceil(bytes / 1024 ** 2)) : String(Math.ceil(bytes / 1024)));
  const seen = new Set<number>();
  const oneFs = f.has('x') || f.has('one-file-system');
  const fsTargets = new Set([...PSEUDO, ...rt.sys.mounts].map((m) => m.target));
  let code = 0;
  const walk = (shown: string, abs: string, depth: number): number => {
    const m = rt.adapter.meta(abs, false);
    if (!m) return 0;
    if (m.type !== 'directory') {
      if (m.nlink > 1 && seen.has(m.ino)) return 0;
      seen.add(m.ino);
      const bytes = m.type === 'symlink' || m.rdev ? 0 : Math.ceil(m.size / 4096) * 4096;
      if (depth === 0 || (f.has('a') && depth <= maxDepth)) out(ctx, `${show(bytes)}\t${shown}\n`);
      return bytes;
    }
    let total = 4096 + (rt.sys.duExtra?.(abs) ?? 0);
    if (rt.access('list', abs) || rt.access('enter', abs)) {
      ctx.stderr.write(`du: cannot read directory '${shown}': Permission denied\n`);
      code = 1;
    } else {
      for (const e of rt.adapter.entries(abs)) {
        const child = abs === '/' ? `/${e.name}` : `${abs}/${e.name}`;
        if (oneFs && fsTargets.has(child)) continue;   // -x: ほかのファイルシステム（マウント先）には入らない
        total += walk(shown.endsWith('/') ? shown + e.name : `${shown}/${e.name}`, child, depth + 1);
      }
    }
    if (depth <= maxDepth) out(ctx, `${show(total)}\t${shown}\n`);
    return total;
  };
  let sum = 0;
  for (const op of p.operands.length ? p.operands : ['.']) {
    const abs = rt.resolvePath(op, ctx.cwd);
    if (!rt.adapter.meta(abs, false)) { code = fail(ctx, `du: cannot access '${op}': No such file or directory`); continue; }
    sum += walk(op, abs, 0);
  }
  if (f.has('c')) out(ctx, `${show(sum)}\ttotal\n`);
  return code;
}

export function registerDisks(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('du', async (ctx) => du(rt, ctx));
  a.define('lsblk', async (ctx) => lsblk(rt, ctx));
  a.define('fdisk', (ctx) => Promise.resolve(fdisk(rt, ctx)));
  /* blkid /dev/sdb1 のように書けば、その装置だけ。フォーマットしていない装置は何も出さずに 2 で終わる */
  a.define('blkid', async (ctx) => {
    const { operands } = parse(ctx.args);
    const list = rt.sys.disks.filter((d) => d.fstype && (!operands.length || operands.includes(`/dev/${d.name}`)));
    if (list.length) out(ctx, list.map((d) => `/dev/${d.name}: ${d.label ? `LABEL="${d.label}" ` : ''}UUID="${d.uuid}" ${/^(ext|xfs)/.test(d.fstype!) ? 'BLOCK_SIZE="4096" ' : ''}TYPE="${d.fstype}"`).join('\n') + '\n');
    return list.length ? 0 : 2;
  });
  a.define('mkfs', async (ctx) => mkfs(rt, ctx));
  for (const t of ['ext4', 'ext3', 'ext2', 'xfs', 'vfat']) a.define(`mkfs.${t}`, async (ctx) => mkfs(rt, ctx, t));
  a.define('mkfs.fat', async (ctx) => mkfs(rt, ctx, 'vfat'));
  a.define('mount', async (ctx) => mount(rt, ctx));
  /* mke2fs は ext 系を作る mkfs（-t が無ければ ext2） */
  a.define('mke2fs', async (ctx) => mkfs(rt, ctx));
  a.define('sync', async () => 0);
  /* findmnt: つないでいるものを、つなぎ先の木の形で。場所か装置を書けば、それだけ。-l は木にしない、-t で種類 */
  a.define('findmnt', async (ctx) => {
    const p = parse(ctx.args, ['t', 'o']);
    /* --verify: /etc/fstab の書き方を確かめる（つながっているかは見ない） */
    if (p.flags.has('verify')) {
      const lines: string[] = [];
      let n = 0;
      for (const [spec, target] of fstab(rt)) {
        const e: string[] = [];
        if (rt.adapter.meta(target)?.type !== 'directory') e.push(`   [E] target does not exist`);
        if (!/^[^/\s]+:\//.test(spec) && !dev(rt, spec)) e.push(`   [E] unreachable source: ${spec}: No such file or directory`);
        if (e.length) { lines.push(target, ...e); n += e.length; }
      }
      if (!n) return out(ctx, 'Success, no errors or warnings detected\n'), 0;
      return out(ctx, `${lines.join('\n')}\n\n0 parse errors, ${n} error${n > 1 ? 's' : ''}, 0 warnings\n`), 1;
    }
    const type = p.values.get('t');
    let list = [...PSEUDO, ...rt.sys.mounts].filter((m) => !type || type.split(',').includes(m.fstype)).sort((a2, b) => a2.target.localeCompare(b.target));
    const want = p.operands[0];
    if (want) {
      const w = want.startsWith('/dev/') || want.startsWith('LABEL=') || want.startsWith('UUID=') ? want : rt.resolvePath(want, ctx.cwd);
      list = list.filter((m) => m.target === w || m.source === w || (w.startsWith('LABEL=') && m.source === `/dev/${rt.sys.disks.find((d) => d.label === w.slice(6))?.name}`));
      if (!list.length) return 1;
    }
    const parent = (m: Mount) => list.filter((x) => x !== m && (m.target.startsWith(x.target === '/' ? '/' : x.target + '/'))).sort((a2, b) => b.target.length - a2.target.length)[0];
    const depth = (m: Mount): number => { const pa = parent(m); return pa ? depth(pa) + 1 : 0; };
    const tree = !p.flags.has('l') && !want && !type;
    /* 木の枝: 自分のあとに同じ親の兄弟が続くなら ├─、最後なら └─。祖先に続きがあれば │ */
    const more = (m: Mount) => list.slice(list.indexOf(m) + 1).some((x) => parent(x) === parent(m));
    const rows = list.map((m) => {
      let pre = '';
      if (tree && depth(m) > 0) {
        pre = more(m) ? '├─' : '└─';
        for (let a2 = parent(m); a2 && depth(a2) > 0; a2 = parent(a2)) pre = (more(a2) ? '│ ' : '  ') + pre;
      }
      return [pre + m.target, m.source, m.fstype, m.options];
    });
    const w0 = Math.max(6, ...rows.map((r) => r[0].length)), w1 = Math.max(6, ...rows.map((r) => r[1].length)), w2 = Math.max(6, ...rows.map((r) => r[2].length));
    return out(ctx, [['TARGET', 'SOURCE', 'FSTYPE', 'OPTIONS'], ...rows].map((r) => `${r[0].padEnd(w0)} ${r[1].padEnd(w1)} ${r[2].padEnd(w2)} ${r[3]}`).join('\n') + '\n'), 0;
  });
  a.define('umount', async (ctx) => umount(rt, ctx));
  a.define('df', async (ctx) => df(rt, ctx));
}
