/* ディスクの管理（第11章）: fdisk の対話モード / partprobe / fsck・e2fsck / tune2fs・e2label・dumpe2fs / xfs_repair・xfs_admin / mkswap・swapon・swapoff
   ------------------------------------------------------------------
   fdisk は、画面からでもパイプからでも答えを読む（printf 'g\nn\n...' | sudo fdisk /dev/sdb）。w で書き込むまでは何も変わらない。
   壊れたファイルシステム（Disk.errors）は、マウントするとカーネルが警告し、fsck が直す。
   swap は rt.sys.swaps。free・/proc/swaps・lsblk の [SWAP] はここを見る。起動のときは /etc/fstab の swap の行を使う */
import { now as clockNow } from '../clock';
import type { LinuxRuntime } from '../runtime';
import type { Disk } from '../sys';
import { dev, diskIdOf, diskReport, DOS_ID, fstabSwaps, lastSector, partsOf, PTYPES, sizeText, uuid } from './disks';
import { readLine } from './script';
import { fail, out, parse, type Ctx } from './util';

type Reader = { read(): Promise<string | null> };
const isRoot = (rt: LinuxRuntime) => rt.identity()?.uid === 0;
const busy = (rt: LinuxRuntime, d: Disk) => rt.sys.mounts.some((m) => m.source === `/dev/${d.name}`) || rt.sys.swaps.some((w) => w.name === `/dev/${d.name}`);

/* 答えを1行読む。パイプから来ていればそこから（答えも画面に書いて見やすくする）、画面なら打ってもらう */
function asker(rt: LinuxRuntime, ctx: Ctx): (prompt: string) => Promise<string | null> {
  const stdin = ctx.stdin as unknown as Reader | undefined;
  if (stdin && typeof stdin.read === 'function') {
    return async (prompt) => {
      const line = await readLine(stdin);
      ctx.stdout.write(prompt + (line ?? '\n'));
      return line === null ? null : line.replace(/\n$/, '');
    };
  }
  return (prompt) => rt.readLine(ctx, prompt, true);
}

/* ---- fdisk ---- */
interface Slot { num: number; start: number; sectors: number; ptype: string }
const GPT_NUMBERS: Record<string, string> = { 1: 'EFI System', 4: 'BIOS boot', 19: 'Linux swap', 20: 'Linux filesystem' };
const HELP = `
Help:

  Generic
   d   delete a partition
   l   list known partition types
   n   add a new partition
   p   print the partition table
   t   change a partition type

  Misc
   m   print this menu

  Save & Exit
   w   write table to disk and exit
   q   quit without saving changes

  Create a new label
   g   create a new empty GPT partition table
   o   create a new empty MBR (DOS) partition table

`;

/* 大きさの書き方: +5G、+500M、+2048（セクタ）、20971486（最後のセクタ） */
function lastOf(answer: string, start: number): number | null {
  const m = /^\+?(\d+)\s*([KMGT])?(i?B)?$/i.exec(answer.trim());
  if (!m) return null;
  if (!answer.trim().startsWith('+')) return m[2] ? null : Number(m[1]);
  const n = Number(m[1]);
  const bytes = m[2] ? n * 1024 ** ' KMGT'.indexOf(m[2].toUpperCase()) : n * 512;
  return start + Math.floor(bytes / 512) - 1;
}

export async function interactiveFdisk(rt: LinuxRuntime, ctx: Ctx, d: Disk): Promise<number> {
  const ask = asker(rt, ctx);
  const say = (t: string) => ctx.stdout.write(t);
  let table = d.table, diskId = d.diskId;
  let slots: Slot[] = partsOf(rt, d).map((p) => ({ num: Number(p.name.slice(d.name.length)), start: p.start!, sectors: p.sectors!, ptype: p.ptype ?? '' }));
  const inUse = partsOf(rt, d).some((p) => busy(rt, p));
  const view = () => [...slots].sort((a, b) => a.num - b.num).map((x) => ({ name: `${d.name}${x.num}`, kind: 'part', size: x.sectors * 512, start: x.start, sectors: x.sectors, ptype: x.ptype }) as Disk);
  const fresh = (t: 'gpt' | 'dos') => { table = t; diskId = diskIdOf(t, d.name + clockNow()); slots = []; };

  say('\nWelcome to fdisk (util-linux 2.39.3).\nChanges will remain in memory only, until you decide to write them.\nBe careful before using the write command.\n\n');
  if (inUse) say("This disk is currently in use - repartitioning is probably a bad idea.\nIt's recommended to umount all file systems, and swapoff all swap\npartitions on this disk.\n\n");
  if (!table) {
    fresh('dos');
    say(`Device does not contain a recognized partition table.\nCreated a new DOS (MBR) disklabel with disk identifier ${diskId}.\n\n`);
  }

  /* 空いているセクタの区間（2048 から、区切りの最後まで） */
  const gaps = () => {
    const out: Array<[number, number]> = [];
    let at = 2048;
    for (const x of [...slots].sort((a, b) => a.start - b.start)) {
      if (x.start > at) out.push([at, x.start - 1]);
      at = Math.max(at, x.start + x.sectors);
    }
    const last = lastSector({ ...d, table });
    if (at <= last) out.push([at, last]);
    return out.filter(([a, b]) => b - a + 1 >= 2048);
  };
  /* 番号を選ぶ（空いている番号か、使っている番号） */
  /* 新しい番号は「1-128」、今あるものから選ぶときは「1,2」と見せる */
  const pick = async (label: string, choices: number[], dflt: number, range = false): Promise<number | null> => {
    for (;;) {
      const a = await ask(`${label} (${range ? `${choices[0]}-${choices.at(-1)}` : choices.join(',')}, default ${dflt}): `);
      if (a === null) return null;
      if (!a.trim()) return dflt;
      if (choices.includes(Number(a))) return Number(a);
      say('Value out of range.\n');
    }
  };

  const add = async () => {
    const max = table === 'gpt' ? 128 : 4;
    const free = gaps();
    const unused = Array.from({ length: max }, (_, i) => i + 1).filter((n) => !slots.some((x) => x.num === n));
    if (!free.length || !unused.length) { say(table === 'dos' && !unused.length ? 'The maximum number of partitions has been created.\n\n' : 'No free sectors available.\n\n'); return true; }
    if (table === 'dos') {
      const kind = await ask(`Partition type\n   p   primary (${slots.length} primary, 0 extended, ${4 - slots.length} free)\n   e   extended (container for logical partitions)\nSelect (default p): `);
      if (kind === null) return false;
      if (kind.trim() === 'e') { say('\x1b[2m[学習環境] 拡張パーティションは作れません。基本パーティション（p）を使ってください\x1b[0m\n\n'); return true; }
    }
    const num = await pick('Partition number', unused, unused[0], true);
    if (num === null) return false;
    const lo = free[0][0], hi = free.at(-1)![1];
    let start = lo;
    for (;;) {
      const a = await ask(`First sector (${lo}-${hi}, default ${lo}): `);
      if (a === null) return false;
      start = a.trim() ? Number(a) : lo;
      if (Number.isInteger(start) && free.some(([x, y]) => start >= x && start <= y)) break;
      say('Value out of range.\n');
    }
    const gapEnd = free.find(([x, y]) => start >= x && start <= y)![1];
    const dflt = gapEnd === lastSector({ ...d, table }) ? Math.max(start, Math.floor((gapEnd + 1) / 2048) * 2048 - 1) : gapEnd;
    let end = dflt;
    for (;;) {
      const a = await ask(`Last sector, +/-sectors or +/-size{K,M,G,T,P} (${start}-${gapEnd}, default ${dflt}): `);
      if (a === null) return false;
      const v = a.trim() ? lastOf(a, start) : dflt;
      if (v !== null && v >= start && v <= gapEnd) { end = v; break; }
      say('Value out of range.\n');
    }
    const ptype = PTYPES[table!].linux;
    slots.push({ num, start, sectors: end - start + 1, ptype });
    say(`\nCreated a new partition ${num} of type '${ptype}' and of size ${sizeText((end - start + 1) * 512)}.\n\n`);
    return true;
  };

  const choose = async (): Promise<number | null> => {
    if (!slots.length) { say('No partition is defined yet!\n\n'); return null; }
    const nums = slots.map((x) => x.num).sort((a, b) => a - b);
    if (nums.length === 1) { say(`Selected partition ${nums[0]}\n`); return nums[0]; }
    return pick('Partition number', nums, nums.at(-1)!);
  };

  const listTypes = () => say(table === 'gpt'
    ? '  1 EFI System                     C12A7328-F81F-11D2-BA4B-00A0C93EC93B\n  4 BIOS boot                      21686148-6449-6E6F-744E-656564454649\n 19 Linux swap                     0657FD6D-A4AB-43C4-84E5-0933C84B4F4F\n 20 Linux filesystem               0FC63DAF-8483-4772-8E79-3D69D8477DE4\n\nAliases:\n   linux          - 0FC63DAF-8483-4772-8E79-3D69D8477DE4\n   swap           - 0657FD6D-A4AB-43C4-84E5-0933C84B4F4F\n   uefi           - C12A7328-F81F-11D2-BA4B-00A0C93EC93B\n   lvm            - E6D6D379-F507-44C2-A23C-238F2A3DF928\n\n'
    : ' 82  Linux swap / So  83  Linux            8e  Linux LVM        ef  EFI (FAT-12/16/\n fd  Linux raid auto\n\nAliases:\n   linux          - 83\n   swap           - 82\n   lvm            - 8e\n   uefi           - EF\n\n');

  const retype = async () => {
    const num = await choose();
    if (num === null) return slots.length > 0;
    const slot = slots.find((x) => x.num === num)!;
    for (;;) {
      const a = await ask('Partition type or alias (type L to list all): ');
      if (a === null) return false;
      const v = a.trim();
      if (v === 'L' || v === 'l') { listTypes(); continue; }
      const next = PTYPES[table!][v.toLowerCase()] ?? (table === 'gpt' ? GPT_NUMBERS[v] : Object.entries(DOS_ID).find(([, id]) => id === v.toLowerCase())?.[0]);
      if (!next) { say(`Failed to parse '${v}' partition type.\n`); continue; }
      say(`\nChanged type of partition '${slot.ptype}' to '${next}'.\n\n`);
      slot.ptype = next;
      return true;
    }
  };

  const write = () => {
    if (inUse) {
      say('The partition table has been altered.\nCalling ioctl() to re-read partition table.\nRe-reading the partition table failed.: Device or resource busy\n\nThe kernel still uses the old table. The new table will be used at the next reboot or after you run partprobe(8) or partx(8).\n\nSyncing disks.\n');
      say('\x1b[2m[学習環境] 使っているディスクの区切りは書き換えられません。umount・swapoff してからやり直してください\x1b[0m\n');
      return 0;
    }
    /* 同じ番号で、同じ場所・同じ大きさのパーティションは、中身（ファイルシステム）を残す */
    const old = partsOf(rt, d);
    const next = view().map((p) => {
      const same = old.find((o) => o.name === p.name && o.start === p.start && o.sectors === p.sectors);
      return same ? { ...same, ptype: p.ptype } : { ...p, usb: d.usb };
    });
    const at = rt.sys.disks.indexOf(d);
    rt.sys.disks = rt.sys.disks.filter((x) => !old.includes(x));
    rt.sys.disks.splice(at + 1, 0, ...next);
    d.table = table;
    d.diskId = diskId;
    rt.log('kernel', ` ${d.name}:${next.map((p) => ` ${p.name}`).join('')}`);
    say('The partition table has been altered.\nCalling ioctl() to re-read partition table.\nSyncing disks.\n\n');
    return 0;
  };

  for (;;) {
    const cmd = await ask('Command (m for help): ');
    if (cmd === null) { say('\n'); return 0; }   // 入力が尽きたら、書かずに終わる
    const c = cmd.trim();
    if (!c) continue;
    let going = true;
    switch (c) {
      case 'm': say(HELP); break;
      case 'p': say(`\n${diskReport(d, view(), table, diskId)}\n`); break;
      case 'g': fresh('gpt'); say(`Created a new GPT disklabel (GUID: ${diskId}).\n\n`); break;
      case 'o': fresh('dos'); say(`Created a new DOS (MBR) disklabel with disk identifier ${diskId}.\n\n`); break;
      case 'n': going = await add(); break;
      case 'd': {
        const num = await choose();
        if (num === null) { going = slots.length > 0; break; }
        slots = slots.filter((x) => x.num !== num);
        say(`\nPartition ${num} has been deleted.\n\n`);
        break;
      }
      case 't': going = await retype(); break;
      case 'l': listTypes(); break;
      case 'w': return write();
      case 'q': return 0;
      default: say(/^[FvixIOMGs]$/.test(c) ? '\x1b[2m[学習環境] この命令は使えません\x1b[0m\n\n' : `${c}: unknown command\n\n`);
    }
    if (!going) { say('\n'); return 0; }
  }
}

/* ---- fsck ---- */
const inodesOf = (d: Disk) => Math.floor(d.size / 16384);
const blocksOf = (d: Disk) => Math.floor(d.size / 4096);
const usedBlocks = (d: Disk) => 16384 + Math.floor(blocksOf(d) / 64);
const summary = (d: Disk) => `/dev/${d.name}: ${d.errors === false && d.checked ? 12 : 11}/${inodesOf(d)} files (0.0% non-contiguous), ${usedBlocks(d)}/${blocksOf(d)} blocks`;

async function e2fsck(rt: LinuxRuntime, ctx: Ctx, name: string, wrapper: boolean): Promise<number> {
  const p = parse(ctx.args);
  const f = p.flags;
  const spec = p.operands[0];
  const say = (t: string) => ctx.stdout.write(t);
  if (wrapper) say('fsck from util-linux 2.39.3\n');
  if (!spec) return fail(ctx, `Usage: ${name} [-panyrcdfktvDFV] [-b superblock] [-B blocksize]\n\t\t[-l|-L bad_blocks_file] [-C fd] [-j external_journal]\n\t\t[-E extended-options] [-z undo_file] device`, 16);
  const d = dev(rt, spec);
  const shown = d ? `/dev/${d.name}` : spec;
  if (!isRoot(rt)) return fail(ctx, `${name === 'fsck' ? 'fsck.ext4' : name}: Permission denied while trying to open ${shown}\nYou must have r/w access to the filesystem or be root`, 8);
  if (!d) return fail(ctx, `${name === 'fsck' ? 'fsck.ext2' : name}: No such file or directory while trying to open ${spec}\nPossibly non-existent device?`, 8);
  /* fsck は、ファイルシステムの種類に合わせて、中身を調べるコマンドを選ぶ */
  if (wrapper && d.fstype === 'xfs') return out(ctx, 'If you wish to check the consistency of an XFS filesystem or\nrepair a damaged filesystem, see xfs_repair(8).\n'), 0;
  if (wrapper && d.fstype === 'vfat') return out(ctx, `fsck.fat 4.2 (2021-01-31)\n${shown}: 3 files, 12/${Math.floor(d.size / 4096)} clusters\n`), 0;
  if (!d.fstype?.startsWith('ext')) {
    return fail(ctx, `e2fsck 1.47.0 (5-Feb-2023)\next2fs_open2: Bad magic number in super-block\n${name === 'fsck' ? 'fsck.ext2' : name}: Superblock invalid, trying backup blocks....\n${name === 'fsck' ? 'fsck.ext2' : name}: Bad magic number in super-block while trying to open ${shown}\n\nThe superblock could not be read or does not describe a valid ext2/ext3/ext4\nfilesystem.${d.fstype ? `\n\n${shown} contains ${d.fstype === 'swap' ? 'a swap' : `a ${d.fstype} file system`}` : ''}`, 8);
  }
  if (!f.has('p') && !f.has('a')) say('e2fsck 1.47.0 (5-Feb-2023)\n');
  const on = rt.sys.mounts.find((m) => m.source === shown);
  if (on) return fail(ctx, `${shown} is mounted.\ne2fsck: Cannot continue, aborting.\n\n`, 8);
  if (!d.errors && !f.has('f')) return out(ctx, `${shown}: clean, ${summary(d).split(': ')[1].replace(' (0.0% non-contiguous)', '')}\n`), 0;
  /* 壊れている。-p（起動のときの自動の点検）は、安全に直せないものは直さずに止まる */
  if (d.errors && (f.has('p') || f.has('a'))) {
    return fail(ctx, `${shown}: Inode 13 has an invalid extent node (blk 21813248, lblk 0)\n\n\n${shown}: UNEXPECTED INCONSISTENCY; RUN fsck MANUALLY.\n\t(i.e., without -a or -p options)`, 4);
  }
  const auto = f.has('y') ? 'yes' : f.has('n') ? 'no' : null;
  if (d.errors && !auto && !rt.isInteractive()) return fail(ctx, 'e2fsck: need terminal for interactive repairs', 8);
  const ask = asker(rt, ctx);
  let refused = false;
  const q = async (text: string) => {
    if (auto) { say(`${text}? ${auto}\n\n`); if (auto === 'no') refused = true; return; }
    const a = await ask(`${text}<y>? `);
    if (a !== null && /^n/i.test(a.trim())) refused = true;
    say('\n');
  };
  if (d.errors && !f.has('f')) say(`${shown} contains a file system with errors, check forced.\n`);
  say('Pass 1: Checking inodes, blocks, and sizes\n');
  if (d.errors) await q('Inode 13 has an invalid extent\n\t(logical block 0, invalid physical block 21813248, len 1)\nClear');
  say('Pass 2: Checking directory structure\nPass 3: Checking directory connectivity\nPass 4: Checking reference counts\nPass 5: Checking group summary information\n');
  if (d.errors) {
    await q('Block bitmap differences:  -21813248\nFix');
    await q(`Free blocks count wrong (${blocksOf(d) - usedBlocks(d) - 1}, counted=${blocksOf(d) - usedBlocks(d)}).\nFix`);
  }
  const fixed = d.errors && !refused && auto !== 'no';
  const had = d.errors;
  if (fixed) { d.errors = false; d.checked = clockNow(); d.mounts = 0; }
  if (had && !fixed) return out(ctx, `\n${shown}: ********** WARNING: Filesystem still has errors **********\n\n${summary(d)}\n`), 4;
  if (!had) d.checked = clockNow();
  say(had ? `\n${shown}: ***** FILE SYSTEM WAS MODIFIED *****\n${summary(d)}\n` : `${summary(d)}\n`);
  return had ? 1 : 0;
}

/* ---- ext の名札と設定: tune2fs / e2label / dumpe2fs ---- */
function extDisk(rt: LinuxRuntime, ctx: Ctx, prog: string, spec: string | undefined): Disk | number {
  if (!spec) return fail(ctx, `Usage: ${prog} device`, 1);
  const d = dev(rt, spec);
  if (!isRoot(rt)) return fail(ctx, `${prog} 1.47.0 (5-Feb-2023)\n${prog}: Permission denied while trying to open ${spec}\nCouldn't find valid filesystem superblock.`, 1);
  if (!d) return fail(ctx, `${prog}: No such file or directory while trying to open ${spec}\nCouldn't find valid filesystem superblock.`, 1);
  if (!d.fstype?.startsWith('ext')) return fail(ctx, `${prog}: Bad magic number in super-block while trying to open ${spec}${d.fstype ? `\n${spec} contains a ${d.fstype} file system` : ''}`, 1);
  return d;
}
const when = (rt: LinuxRuntime, t: number) => new Date(t).toLocaleString('en-US', { timeZone: rt.sys.timezone, weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', year: 'numeric', hourCycle: 'h23' })
  .replace(/^(\w+), (\w+) (\d+), (\d+), (.*)$/, (_, w, mo, dd, y, t2) => `${w} ${mo} ${String(dd).padStart(2)} ${t2} ${y}`);
function superblock(rt: LinuxRuntime, d: Disk): string {
  const made = rt.sys.bootTime - 20 * 86400e3;
  const rows: Array<[string, string]> = [
    ['Filesystem volume name', d.label ?? '<none>'], ['Last mounted on', d.lastOn ?? '<not available>'], ['Filesystem UUID', d.uuid ?? ''],
    ['Filesystem magic number', '0xEF53'], ['Filesystem revision #', '1 (dynamic)'],
    ['Filesystem features', 'has_journal ext_attr resize_inode dir_index filetype needs_recovery extent 64bit flex_bg sparse_super large_file huge_file dir_nlink extra_isize metadata_csum'],
    ['Default mount options', 'user_xattr acl'], ['Filesystem state', d.errors ? 'clean with errors' : 'clean'], ['Errors behavior', 'Continue'], ['Filesystem OS type', 'Linux'],
    ['Inode count', String(inodesOf(d))], ['Block count', String(blocksOf(d))], ['Free blocks', String(blocksOf(d) - usedBlocks(d))], ['Free inodes', String(inodesOf(d) - 11)],
    ['Block size', '4096'], ['Filesystem created', when(rt, made)], ['Last mount time', when(rt, rt.sys.bootTime + 3000)], ['Last write time', when(rt, rt.sys.bootTime + 3000)],
    ['Mount count', String(d.mounts ?? 0)], ['Maximum mount count', '-1'], ['Last checked', when(rt, d.checked ?? made)], ['Check interval', '0 (<none>)'],
  ];
  return rows.map(([k, v]) => `${`${k}:`.padEnd(26)}${v}`).join('\n') + '\n';
}

function tune2fs(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['L', 'c']);
  const d = extDisk(rt, ctx, 'tune2fs', p.operands[0]);
  if (typeof d === 'number') return d;
  let text = 'tune2fs 1.47.0 (5-Feb-2023)\n';
  if (p.values.has('L')) d.label = p.values.get('L')!.slice(0, 16) || undefined;
  if (p.values.has('c')) text += `Setting maximal mount count to ${p.values.get('c')}\n`;
  if (p.flags.has('l')) text += superblock(rt, d);
  return out(ctx, text), 0;
}

function e2label(rt: LinuxRuntime, ctx: Ctx): number {
  const [spec, label] = parse(ctx.args).operands;
  const d = extDisk(rt, ctx, 'e2label', spec);
  if (typeof d === 'number') return d;
  if (label === undefined) return out(ctx, `${d.label ?? ''}\n`), 0;
  if (label.length > 16) ctx.stderr.write(`Warning: label too long, truncating.\n`);
  d.label = label.slice(0, 16) || undefined;
  return 0;
}

/* ---- XFS ---- */
function xfsDisk(rt: LinuxRuntime, ctx: Ctx, prog: string, spec: string | undefined): Disk | number {
  if (!spec) return fail(ctx, `Usage: ${prog} [-lu] [-L label] device`, 1);
  const d = dev(rt, spec);
  if (!isRoot(rt)) return fail(ctx, `${prog}: cannot open ${spec}: Permission denied`, 1);
  if (!d) return fail(ctx, `${prog}: ${spec}: No such file or directory`, 1);
  if (d.fstype !== 'xfs') return fail(ctx, `${prog}: ${spec} is not a valid XFS filesystem (unexpected SB magic number 0x00000000)`, 1);
  return d;
}
function xfsRepair(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  const d = xfsDisk(rt, ctx, 'xfs_repair', p.operands[0]);
  if (typeof d === 'number') return d;
  if (rt.sys.mounts.some((m) => m.source === `/dev/${d.name}`)) return fail(ctx, `xfs_repair: /dev/${d.name} contains a mounted filesystem\nxfs_repair: /dev/${d.name} contains a mounted and writable filesystem\n\nfatal error -- couldn't initialize XFS library`, 1);
  const dry = p.flags.has('n');
  if (!dry) { d.errors = false; d.checked = clockNow(); }
  return out(ctx, `Phase 1 - find and verify superblock...\nPhase 2 - using internal log\n        - zero log...\n        - scan filesystem freespace and inode maps...\n        - found root inode chunk\nPhase 3 - for each AG...\n        - scan and clear agi unlinked lists...\n        - process known inodes and perform inode discovery...\n        - process newly discovered inodes...\nPhase 4 - check for duplicate blocks...\nPhase 5 - rebuild AG headers and trees...\nPhase 6 - check inode connectivity...\n        - resetting contents of realtime bitmap and summary inodes\n        - traversing filesystem ...\n        - traversal finished ...\nPhase 7 - verify and correct link counts...\n${dry ? 'No modify flag set, skipping filesystem flush and exiting.\n' : 'done\n'}`), 0;
}
function xfsAdmin(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['L']);
  const d = xfsDisk(rt, ctx, 'xfs_admin', p.operands[0]);
  if (typeof d === 'number') return d;
  if (p.flags.has('l')) return out(ctx, `label = "${d.label ?? ''}"\n`), 0;
  if (p.flags.has('u')) return out(ctx, `UUID = ${d.uuid}\n`), 0;
  if (p.values.has('L')) {
    if (rt.sys.mounts.some((m) => m.source === `/dev/${d.name}`)) return fail(ctx, `xfs_admin: /dev/${d.name} contains a mounted filesystem`, 1);
    d.label = p.values.get('L')!.slice(0, 12) || undefined;
    return out(ctx, `writing all SBs\nnew label = "${d.label ?? ''}"\n`), 0;
  }
  return fail(ctx, 'Usage: xfs_admin [-lu] [-L label] device', 1);
}

/* ---- swap ---- */
/* 起動のとき: /etc/fstab の swap の行を順に使う（/swap.img は Ubuntu が最初から作っている 2GiB のファイル） */
export function bootSwaps(rt: LinuxRuntime): void {
  rt.sys.swaps = [];
  for (const spec of fstabSwaps(rt)) activate(rt, spec);
}
const nextPrio = (rt: LinuxRuntime) => Math.min(-1, ...rt.sys.swaps.map((w) => w.prio)) - 1;
/* 使いはじめる。だめなら swapon のエラー文 */
function activate(rt: LinuxRuntime, spec: string): string | null {
  if (spec === '/swap.img') {
    if (!rt.adapter.meta('/swap.img')) return `swapon: cannot open /swap.img: No such file or directory`;
    if (rt.sys.swaps.some((w) => w.name === '/swap.img')) return 'swapon: /swap.img: swapon failed: Device or resource busy';
    rt.sys.swaps.push({ name: '/swap.img', type: 'file', size: 2097148, prio: nextPrio(rt) });
    return null;
  }
  const d = dev(rt, spec);
  if (!d) return `swapon: cannot find the device for ${spec}`;
  const name = `/dev/${d.name}`;
  if (d.fstype !== 'swap') return `swapon: ${name}: read swap header failed`;
  if (rt.sys.swaps.some((w) => w.name === name)) return `swapon: ${name}: swapon failed: Device or resource busy`;
  const size = Math.floor((d.size - 4096) / 1024);
  const prio = nextPrio(rt);
  rt.sys.swaps.push({ name, type: 'partition', size, prio });
  rt.log('kernel', `Adding ${size}k swap on ${name}.  Priority:${prio} extents:1 across:${size}k FS`);
  return null;
}
export const swapTotal = (rt: LinuxRuntime) => rt.sys.swaps.reduce((t, w) => t + w.size, 0);

function mkswap(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['L']);
  const spec = p.operands[0];
  if (!spec) return fail(ctx, 'mkswap: error: Nowhere to set up swap on?\nTry \'mkswap --help\' for more information.', 1);
  const d = dev(rt, spec);
  if (!d) {
    if (rt.adapter.meta(rt.resolvePath(spec, ctx.cwd))?.type === 'file') return fail(ctx, '\x1b[2m[学習環境] swap ファイルは作れません（大きなファイルを作れないため）。swap 用のパーティションを使ってください\x1b[0m', 1);
    return fail(ctx, `mkswap: cannot open ${spec}: No such file or directory`, 1);
  }
  if (!isRoot(rt)) return fail(ctx, `mkswap: cannot open ${spec}: Permission denied`, 1);
  if (busy(rt, d)) return fail(ctx, `mkswap: error: ${spec} is mounted; will not make swapspace`, 1);
  if (d.kind === 'disk' && partsOf(rt, d).length) return fail(ctx, `mkswap: error: ${spec}: probing initialization failed: Device or resource busy`, 1);
  d.fstype = 'swap';
  d.uuid = uuid(`swap${d.name}${clockNow()}`);
  d.label = p.values.get('L');
  d.tree = undefined;
  const bytes = d.size - 4096;
  return out(ctx, `Setting up swapspace version 1, size = ${sizeText(bytes)} (${bytes} bytes)\n${d.label ? `LABEL=${d.label}, ` : 'no label, '}UUID=${d.uuid}\n`), 0;
}

function swapon(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  const show = () => {
    if (!rt.sys.swaps.length) return 0;
    const rows = [['NAME', 'TYPE', 'SIZE', 'USED', 'PRIO'], ...rt.sys.swaps.map((w) => [w.name, w.type, `${Number((w.size / 1048576).toFixed(1))}G`, '0B', String(w.prio)])];
    const width = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
    return out(ctx, rows.map((r) => r.map((v, i) => (i < 2 ? v.padEnd(width[i]) : v.padStart(width[i]))).join(' ')).join('\n') + '\n'), 0;
  };
  if (p.flags.has('show') || (!p.operands.length && !p.flags.has('a') && !p.flags.has('s'))) return show();
  if (p.flags.has('s')) return out(ctx, swapsText(rt)), 0;
  if (!isRoot(rt)) return fail(ctx, `swapon: ${p.operands[0] ?? '-a'}: swapon failed: Operation not permitted`, 32);
  if (p.flags.has('a')) {
    for (const spec of fstabSwaps(rt)) {
      const d = spec === '/swap.img' ? undefined : dev(rt, spec);
      if (rt.sys.swaps.some((w) => w.name === spec || (d && w.name === `/dev/${d.name}`))) continue;
      const err = activate(rt, spec);
      if (err) ctx.stderr.write(err + '\n');
    }
    return 0;
  }
  let code = 0;
  for (const spec of p.operands) { const err = activate(rt, spec); if (err) code = fail(ctx, err, 255); }
  return code;
}

function swapoff(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  if (!isRoot(rt)) return fail(ctx, `swapoff: ${p.operands[0] ?? '-a'}: swapoff failed: Operation not permitted`, 32);
  if (p.flags.has('a')) { rt.sys.swaps = []; return 0; }
  let code = 0;
  for (const spec of p.operands) {
    const d = spec === '/swap.img' ? undefined : dev(rt, spec);
    const name = d ? `/dev/${d.name}` : spec;
    if (!rt.sys.swaps.some((w) => w.name === name)) { code = fail(ctx, `swapoff: ${spec}: swapoff failed: Invalid argument`, 4); continue; }
    rt.sys.swaps = rt.sys.swaps.filter((w) => w.name !== name);
  }
  return code;
}

/* /proc/swaps と swapon -s */
export function swapsText(rt: LinuxRuntime): string {
  return 'Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n'
    + rt.sys.swaps.map((w) => `${w.name.padEnd(40)}${w.type}\t${w.type === 'file' ? '\t' : ''}${w.size}\t\t0\t\t${w.prio}\n`).join('');
}

/* parted ディスク print / parted -l（見るだけ。区切るのは fdisk で） */
function parted(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  const [spec, cmd = 'print'] = p.operands;
  const list = p.flags.has('l') ? rt.sys.disks.filter((d) => d.kind === 'disk') : [dev(rt, spec ?? '')].filter((d): d is Disk => !!d);
  if (!p.flags.has('l') && !spec) return fail(ctx, '\x1b[2m[学習環境] 対話モードの parted は使えません。parted ディスク print か、parted -l と打ってください\x1b[0m', 1);
  if (!isRoot(rt)) return fail(ctx, `Error: Error opening ${spec ?? '/dev/sda'}: Permission denied`, 1);
  if (!list.length) return fail(ctx, `Error: Could not stat device ${spec} - No such file or directory.`, 1);
  if (cmd !== 'print') return fail(ctx, '\x1b[2m[学習環境] parted で使えるのは print だけです。区切るのは fdisk で\x1b[0m', 1);
  /* parted の大きさ: 10 以上になる一番大きい単位（1049kB・5370MB・10.7GB）。100 未満は小数1桁 */
  const gb = (b: number) => {
    const units = ['B', 'kB', 'MB', 'GB', 'TB'];
    let i = units.length - 1;
    while (i > 0 && b / 1000 ** i < 10) i--;
    const v = b / 1000 ** i;
    return `${v >= 100 ? Math.round(v) : v.toFixed(1)}${units[i]}`;
  };
  const fsName = (d: Disk) => (d.fstype === 'swap' ? 'linux-swap(v1)' : d.fstype === 'vfat' ? 'fat32' : d.fstype ?? '');
  let text = '';
  for (const d of list) {
    text += `Model: ${d.usb ? 'SanDisk Ultra (scsi)' : 'QEMU QEMU HARDDISK (scsi)'}\nDisk /dev/${d.name}: ${gb(d.size)}\nSector size (logical/physical): 512B/512B\n`;
    if (!d.table) { text += 'Error: /dev/' + d.name + ': unrecognised disk label\n\n'; continue; }
    text += `Partition Table: ${d.table === 'dos' ? 'msdos' : 'gpt'}\nDisk Flags: \n\nNumber  Start   End     Size    File system     Name  Flags\n`;
    for (const x of partsOf(rt, d)) {
      const s0 = x.start! * 512, e0 = (x.start! + x.sectors!) * 512;
      const flag = x.ptype?.includes('swap') ? 'swap' : x.ptype === 'EFI System' ? 'boot, esp' : x.ptype === 'BIOS boot' ? 'bios_grub' : '';
      text += ` ${x.name.slice(d.name.length).padEnd(6)} ${gb(s0).padEnd(7)} ${gb(e0).padEnd(7)} ${gb(e0 - s0).padEnd(7)} ${fsName(x).padEnd(15)} ${''.padEnd(5)} ${flag}`.trimEnd() + '\n';
    }
    text += '\n';
  }
  return out(ctx, text), 0;
}

export function registerStorage(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('parted', async (ctx) => parted(rt, ctx));
  a.define('partprobe', async (ctx) => (isRoot(rt) ? 0 : fail(ctx, `Error: Error opening ${ctx.args[0] ?? '/dev/sda'}: Permission denied`)));
  a.define('fsck', (ctx) => e2fsck(rt, ctx, 'fsck', true));
  for (const n of ['e2fsck', 'fsck.ext4', 'fsck.ext3', 'fsck.ext2']) a.define(n, (ctx) => e2fsck(rt, ctx, n, false));
  a.define('tune2fs', async (ctx) => tune2fs(rt, ctx));
  a.define('e2label', async (ctx) => e2label(rt, ctx));
  a.define('dumpe2fs', async (ctx) => {
    const p = parse(ctx.args);
    const d = extDisk(rt, ctx, 'dumpe2fs', p.operands[0]);
    if (typeof d === 'number') return d;
    return out(ctx, `dumpe2fs 1.47.0 (5-Feb-2023)\n${superblock(rt, d)}`), 0;
  });
  a.define('xfs_repair', async (ctx) => xfsRepair(rt, ctx));
  a.define('xfs_admin', async (ctx) => xfsAdmin(rt, ctx));
  a.define('mkswap', async (ctx) => mkswap(rt, ctx));
  a.define('swapon', async (ctx) => swapon(rt, ctx));
  a.define('swapoff', async (ctx) => swapoff(rt, ctx));
}
