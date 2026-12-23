/* LVM（第67回）: pvcreate・vgcreate・lvcreate・lvextend と、表示（pvs・vgs・lvs・*display）、resize2fs・xfs_growfs
   ------------------------------------------------------------------
   物理ボリューム（PV）はディスクやパーティションに印を付けたもの、ボリュームグループ（VG）は PV を束ねた大きな箱、
   論理ボリューム（LV）は箱から切り出したディスク。LV は /dev/VG/LV（= /dev/mapper/VG-LV）で、ふつうのディスクと同じく mkfs・mount できる。
   ponytail: 1つの LV は、空いているところを PV の順に使う（ストライプ・ミラー・スナップショットは無い） */
import type { LinuxRuntime } from '../runtime';
import type { Disk, LogicalVolume, VolumeGroup } from '../sys';
import { dev } from './disks';
import { fail, out, parse, type Ctx } from './util';

const PE = 4 * 1024 ** 2;
const GiB = 1024 ** 3;
const say = (ctx: Ctx, s: string) => out(ctx, s.split('\n').map((l) => (l ? `  ${l}` : l)).join('\n') + '\n');
const warnRoot = (ctx: Ctx) => fail(ctx, '  WARNING: Running as a non-root user. Functionality may be unavailable.\n  /run/lock/lvm/P_global:aux: open failed: Permission denied', 5);
/* 5.00g・<5.00g（エクステントの切れ目で割り切れないときは < を付ける。本物の LVM と同じ） */
const gsize = (bytes: number, exact = true) => {
  if (bytes === 0) return '0 '; const g = bytes / GiB; const r = Math.round(g * 100) / 100; return `${!exact && r > g ? '<' : ''}${(r > g && !exact ? Math.floor(g * 100) / 100 + 0.01 : r).toFixed(2)}g`; };
const pvExtents = (d: Disk) => Math.floor(d.size / PE) - 1;
const usedOn = (rt: LinuxRuntime, pv: string) => rt.sys.lvs.reduce((n, l) => n + l.on.filter((o) => o.pv === pv).reduce((m, o) => m + o.extents, 0), 0);
const vgOf = (rt: LinuxRuntime, pv: string) => rt.sys.vgs.find((v) => v.pvs.includes(pv));
const vgExtents = (rt: LinuxRuntime, vg: VolumeGroup) => vg.pvs.reduce((n, pv) => n + pvExtents(dev(rt, pv)!), 0);
const vgFree = (rt: LinuxRuntime, vg: VolumeGroup) => vg.pvs.reduce((n, pv) => n + pvExtents(dev(rt, pv)!) - usedOn(rt, pv), 0);
const lvDisk = (rt: LinuxRuntime, lv: LogicalVolume) => rt.sys.disks.find((d) => d.name === `mapper/${lv.vg}-${lv.name}`)!;
const uuid = () => Array.from({ length: 7 }, (_, i) => [...crypto.getRandomValues(new Uint8Array(i === 1 || i === 5 ? 4 : i === 6 ? 6 : 4))].map((b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[b % 62]).join('')).join('-');
const mounted = (rt: LinuxRuntime, d: Disk) => rt.sys.mounts.find((m) => m.source === `/dev/${d.name}`);

/* /dev/data/web・data/web・/dev/mapper/data-web のどれでも、その LV */
function findLv(rt: LinuxRuntime, spec: string): LogicalVolume | undefined {
  const s = spec.replace(/^\/dev\//, '');
  return rt.sys.lvs.find((l) => s === `${l.vg}/${l.name}` || s === `mapper/${l.vg}-${l.name}`);
}

function pvcreate(rt: LinuxRuntime, ctx: Ctx): number {
  const names = parse(ctx.args).operands;
  if (!names.length) return fail(ctx, '  Please enter a physical volume path.\n  Run `pvcreate --help\' for more information.', 3);
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  let code = 0;
  for (const n of names) {
    const d = dev(rt, n);
    if (!d || d.kind === 'lvm') { code = fail(ctx, `  No device found for ${n}.`, 5); continue; }
    if (d.kind === 'disk' && rt.sys.disks.some((p) => p.kind === 'part' && p.name.startsWith(d.name) && /^\d+$/.test(p.name.slice(d.name.length)))) { code = fail(ctx, `  Cannot use ${n}: device is partitioned`, 5); continue; }
    if (mounted(rt, d)) { code = fail(ctx, `  Can't open ${n} exclusively.  Mounted filesystem?`, 5); continue; }
    if (d.fstype === 'LVM2_member') { code = fail(ctx, `  Can't initialize physical volume "${n}" of volume group "${vgOf(rt, n)?.name ?? ''}" without -ff`, 5); continue; }
    if (d.fstype && !ctx.args.includes('-y') && !ctx.args.includes('-f')) out(ctx, `WARNING: ${d.fstype} signature detected on ${n} at offset 1080. Wipe it? [y/n]: y\n  Wiping ${d.fstype} signature on ${n}.\n`);
    d.fstype = 'LVM2_member';
    d.uuid = uuid();
    d.label = undefined;
    say(ctx, `Physical volume "${n}" successfully created.`);
  }
  return code;
}

function vgcreate(rt: LinuxRuntime, ctx: Ctx, extend: boolean): number {
  const [name, ...pvs] = parse(ctx.args, ['s']).operands;
  const cmd = extend ? 'vgextend' : 'vgcreate';
  if (!name || !pvs.length) return fail(ctx, `  ${extend ? 'Please enter volume group name and physical volume(s)' : 'Please provide volume group name and physical volumes'}\n  Run \`${cmd} --help' for more information.`, 3);
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  const vg = rt.sys.vgs.find((v) => v.name === name);
  if (!extend && vg) return fail(ctx, `  A volume group called ${name} already exists.`, 5);
  if (extend && !vg) return fail(ctx, `  Volume group "${name}" not found\n  Cannot process volume group ${name}`, 5);
  for (const pv of pvs) {
    const d = dev(rt, pv);
    if (!d) return fail(ctx, `  No device found for ${pv}.`, 5);
    if (vgOf(rt, pv)) return fail(ctx, `  Physical volume '${pv}' is already in volume group '${vgOf(rt, pv)!.name}'`, 5);
    /* まだ PV でなければ、pvcreate もしてくれる */
    if (d.fstype !== 'LVM2_member') { if (mounted(rt, d)) return fail(ctx, `  Can't open ${pv} exclusively.  Mounted filesystem?`, 5); d.fstype = 'LVM2_member'; d.uuid = uuid(); say(ctx, `Physical volume "${pv}" successfully created.`); }
  }
  if (extend) { vg!.pvs.push(...pvs); say(ctx, `Volume group "${name}" successfully extended`); return 0; }
  rt.sys.vgs.push({ name, pvs, uuid: uuid() });
  say(ctx, `Volume group "${name}" successfully created`);
  return 0;
}

/* 大きさの書き方: -L 6G・-L +2G・-l 100%FREE・-l +50%FREE。答えはエクステントの数 */
function sizeArg(rt: LinuxRuntime, vg: VolumeGroup, L?: string, l?: string, cur = 0): number | string {
  if (L) {
    const m = /^([+-]?)(\d+(?:\.\d+)?)([kmgtKMGT]?)$/.exec(L);
    if (!m) return `Invalid argument for --size: ${L}`;
    const bytes = Number(m[2]) * ({ '': 1024 ** 2, k: 1024, m: 1024 ** 2, g: GiB, t: 1024 * GiB } as Record<string, number>)[m[3].toLowerCase()];
    const n = Math.ceil(bytes / PE);
    return m[1] === '+' ? cur + n : m[1] === '-' ? cur - n : n;
  }
  if (l) {
    const m = /^([+]?)(\d+)(%FREE|%VG)?$/.exec(l);
    if (!m) return `Invalid argument for --extents: ${l}`;
    const n = m[3] === '%FREE' ? Math.floor((vgFree(rt, vg) * Number(m[2])) / 100) : m[3] === '%VG' ? Math.floor((vgExtents(rt, vg) * Number(m[2])) / 100) : Number(m[2]);
    return m[1] === '+' || m[3] === '%FREE' && cur ? cur + n : n;
  }
  return 'Please specify either size or extents';
}
/* 空いているところを、PV の順に取る */
function allocate(rt: LinuxRuntime, vg: VolumeGroup, need: number): Array<{ pv: string; extents: number }> {
  const got: Array<{ pv: string; extents: number }> = [];
  for (const pv of vg.pvs) {
    if (need <= 0) break;
    const free = pvExtents(dev(rt, pv)!) - usedOn(rt, pv);
    const take = Math.min(free, need);
    if (take > 0) { got.push({ pv, extents: take }); need -= take; }
  }
  return got;
}

function lvcreate(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['L', 'l', 'n', 'size', 'extents', 'name']);
  const vgName = p.operands[0];
  const name = p.values.get('n') ?? p.values.get('name');
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  const vg = rt.sys.vgs.find((v) => v.name === vgName);
  if (!vgName) return fail(ctx, '  Please specify a volume group.', 3);
  if (!vg) return fail(ctx, `  Volume group "${vgName}" not found\n  Cannot process volume group ${vgName}`, 5);
  const lvName = name ?? `lvol${rt.sys.lvs.filter((l) => l.vg === vgName).length}`;
  if (rt.sys.lvs.some((l) => l.vg === vgName && l.name === lvName)) return fail(ctx, `  Logical Volume "${lvName}" already exists in volume group "${vgName}"`, 5);
  const n = sizeArg(rt, vg, p.values.get('L') ?? p.values.get('size'), p.values.get('l') ?? p.values.get('extents'));
  if (typeof n === 'string') return fail(ctx, `  ${n}`, 3);
  if (n > vgFree(rt, vg)) return fail(ctx, `  Volume group "${vgName}" has insufficient free space (${vgFree(rt, vg)} extents): ${n} required.`, 5);
  const lv: LogicalVolume = { vg: vgName, name: lvName, extents: n, on: allocate(rt, vg, n) };
  rt.sys.lvs.push(lv);
  rt.sys.disks.push({ name: `mapper/${vgName}-${lvName}`, size: n * PE, kind: 'lvm' });
  say(ctx, `Logical volume "${lvName}" created.`);
  return 0;
}

/* resize2fs（ext 系）・xfs_growfs（XFS、マウントしたまま広げる）。LV を広げたあと、中のファイルシステムも広げる */
function growFs(rt: LinuxRuntime, ctx: Ctx, d: Disk, shown: string, tool: 'resize2fs' | 'xfs_growfs'): number {
  const blocks = (b: number) => Math.floor(b / 4096);
  const now = d.fsSize ?? d.size;
  if (tool === 'xfs_growfs') {
    if (d.fstype !== 'xfs') return fail(ctx, `xfs_growfs: ${shown} is not a mounted XFS filesystem`, 1);
    out(ctx, `meta-data=/dev/${d.name}${' '.repeat(Math.max(1, 12 - d.name.length))}isize=512    agcount=4, agsize=${blocks(now) / 4} blks\ndata     =                       bsize=4096   blocks=${blocks(now)}, imaxpct=25\n`);
    if (now === d.size) return 0;
    d.fsSize = d.size;
    return out(ctx, `data blocks changed from ${blocks(now)} to ${blocks(d.size)}\n`), 0;
  }
  if (!d.fstype || !/^ext/.test(d.fstype)) return fail(ctx, `resize2fs 1.47.0 (5-Feb-2023)\nresize2fs: Bad magic number in super-block while trying to open ${shown}\nCouldn't find valid filesystem superblock.`, 1);
  if (now === d.size) return out(ctx, `resize2fs 1.47.0 (5-Feb-2023)\nThe filesystem is already ${blocks(now)} (4k) blocks long.  Nothing to do!\n\n`), 0;
  const m = mounted(rt, d);
  d.fsSize = d.size;
  return out(ctx, `resize2fs 1.47.0 (5-Feb-2023)\n${m ? `Filesystem at /dev/${d.name} is mounted on ${m.target}; on-line resizing required\nold_desc_blocks = 1, new_desc_blocks = 1\n` : `Resizing the filesystem on /dev/${d.name} to ${blocks(d.size)} (4k) blocks.\n`}The filesystem on /dev/${d.name} is now ${blocks(d.size)} (4k) blocks long.\n\n`), 0;
}

function lvextend(rt: LinuxRuntime, ctx: Ctx, reduce = false): number {
  const p = parse(ctx.args, ['L', 'l', 'size', 'extents']);
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  const spec = p.operands[0];
  const lv = spec ? findLv(rt, spec) : undefined;
  if (!lv) return fail(ctx, spec ? `  Failed to find logical volume "${spec.replace(/^\/dev\//, '')}"` : '  Please specify a logical volume path.', 5);
  const vg = rt.sys.vgs.find((v) => v.name === lv.vg)!;
  /* 足す PV を書けば、そこから取る */
  for (const pv of p.operands.slice(1)) if (!vg.pvs.includes(pv)) return fail(ctx, `  Physical Volume "${pv}" not found in Volume Group "${vg.name}".`, 5);
  const n = sizeArg(rt, vg, p.values.get('L') ?? p.values.get('size'), p.values.get('l') ?? p.values.get('extents'), lv.extents);
  if (typeof n === 'string') return fail(ctx, `  ${n}`, 3);
  if (!reduce && n <= lv.extents) return fail(ctx, `  New size given (${n} extents) not larger than existing size (${lv.extents} extents)`, 5);
  if (n - lv.extents > vgFree(rt, vg)) return fail(ctx, `  Insufficient free space: ${n - lv.extents} extents needed, but only ${vgFree(rt, vg)} available`, 5);
  const d = lvDisk(rt, lv);
  const from = lv.extents;
  lv.on.push(...allocate(rt, vg, n - lv.extents));
  lv.extents = n;
  d.size = n * PE;
  if (d.fsSize === undefined && d.fstype) d.fsSize = from * PE;
  say(ctx, `Size of logical volume ${lv.vg}/${lv.name} changed from ${(from * PE / GiB).toFixed(2)} GiB (${from} extents) to ${(n * PE / GiB).toFixed(2)} GiB (${n} extents).\nLogical volume ${lv.vg}/${lv.name} successfully resized.`);
  /* -r（--resizefs）なら、中のファイルシステムも一緒に広げる */
  if (p.flags.has('r') || p.flags.has('resizefs')) return growFs(rt, ctx, d, `/dev/${d.name}`, d.fstype === 'xfs' ? 'xfs_growfs' : 'resize2fs');
  return 0;
}

function lvremove(rt: LinuxRuntime, ctx: Ctx): number {
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  const spec = parse(ctx.args).operands[0];
  const lv = spec ? findLv(rt, spec) : undefined;
  if (!lv) return fail(ctx, `  Failed to find logical volume "${(spec ?? '').replace(/^\/dev\//, '')}"`, 5);
  const d = lvDisk(rt, lv);
  if (mounted(rt, d)) return fail(ctx, `  Logical volume ${lv.vg}/${lv.name} contains a filesystem in use.`, 5);
  if (!ctx.args.includes('-y') && !ctx.args.includes('-f')) out(ctx, `Do you really want to remove and DISCARD active logical volume ${lv.vg}/${lv.name}? [y/n]: y\n`);
  rt.sys.lvs = rt.sys.lvs.filter((l) => l !== lv);
  rt.sys.disks = rt.sys.disks.filter((x) => x !== d);
  say(ctx, `Logical volume "${lv.name}" successfully removed.`);
  return 0;
}

/* ---- 表示 ---- */
function table(rows: string[][], right: number[]): string {
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return rows.map((r) => '  ' + r.map((v, i) => (right.includes(i) ? v.padStart(w[i]) : v.padEnd(w[i]))).join(' ').trimEnd()).join('\n') + '\n';
}
function pvs(rt: LinuxRuntime, ctx: Ctx): number {
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  const list = rt.sys.disks.filter((d) => d.fstype === 'LVM2_member');
  if (!list.length) return 0;
  return out(ctx, table([['PV', 'VG', 'Fmt', 'Attr', 'PSize', 'PFree'], ...list.map((d) => {
    const n = `/dev/${d.name}`, vg = vgOf(rt, n), total = pvExtents(d) * PE;
    return [n, vg?.name ?? '', 'lvm2', vg ? 'a--' : '---', gsize(vg ? total : d.size, !vg ? true : false), gsize(vg ? total - usedOn(rt, n) * PE : d.size, !vg ? true : false)];
  })], [4, 5])), 0;
}
function vgs(rt: LinuxRuntime, ctx: Ctx): number {
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  if (!rt.sys.vgs.length) return 0;
  return out(ctx, table([['VG', '#PV', '#LV', '#SN', 'Attr', 'VSize', 'VFree'], ...rt.sys.vgs.map((v) => [v.name, String(v.pvs.length), String(rt.sys.lvs.filter((l) => l.vg === v.name).length), '0', 'wz--n-', gsize(vgExtents(rt, v) * PE, false), gsize(vgFree(rt, v) * PE, false)])], [1, 2, 3, 5, 6])), 0;
}
function lvs(rt: LinuxRuntime, ctx: Ctx): number {
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  if (!rt.sys.lvs.length) return 0;
  return out(ctx, table([['LV', 'VG', 'Attr', 'LSize'], ...rt.sys.lvs.map((l) => [l.name, l.vg, `-wi-a${mounted(rt, lvDisk(rt, l)) ? 'o' : '-'}----`, gsize(l.extents * PE)])], [3]).replace(/\n/, '  Pool Origin Data%  Meta%  Move Log Cpy%Sync Convert\n')), 0;
}
function lvdisplay(rt: LinuxRuntime, ctx: Ctx): number {
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  const spec = parse(ctx.args).operands[0];
  const list = spec ? rt.sys.lvs.filter((l) => l === findLv(rt, spec) || l.vg === spec) : rt.sys.lvs;
  return out(ctx, list.map((l) => `  --- Logical volume ---\n  LV Path                /dev/${l.vg}/${l.name}\n  LV Name                ${l.name}\n  VG Name                ${l.vg}\n  LV Status              available\n  # open                 ${mounted(rt, lvDisk(rt, l)) ? 1 : 0}\n  LV Size                ${(l.extents * PE / GiB).toFixed(2)} GiB\n  Current LE             ${l.extents}\n  Segments               ${l.on.length}\n  Block device           252:${rt.sys.disks.filter((d) => d.kind === 'lvm').indexOf(lvDisk(rt, l))}\n\n`).join('')), 0;
}
function vgdisplay(rt: LinuxRuntime, ctx: Ctx): number {
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  const spec = parse(ctx.args).operands[0];
  const list = spec ? rt.sys.vgs.filter((v) => v.name === spec) : rt.sys.vgs;
  if (spec && !list.length) return fail(ctx, `  Volume group "${spec}" not found`, 5);
  return out(ctx, list.map((v) => { const t = vgExtents(rt, v), f = vgFree(rt, v); return `  --- Volume group ---\n  VG Name               ${v.name}\n  Format                lvm2\n  VG Access             read/write\n  VG Status             resizable\n  Cur LV                ${rt.sys.lvs.filter((l) => l.vg === v.name).length}\n  Cur PV                ${v.pvs.length}\n  VG Size               ${gsize(t * PE, false).replace('g', ' GiB')}\n  PE Size               4.00 MiB\n  Total PE              ${t}\n  Alloc PE / Size       ${t - f} / ${((t - f) * PE / GiB).toFixed(2)} GiB\n  Free  PE / Size       ${f} / ${gsize(f * PE, false).replace('g', ' GiB')}\n  VG UUID               ${v.uuid}\n\n`; }).join('')), 0;
}
function pvdisplay(rt: LinuxRuntime, ctx: Ctx): number {
  if (rt.identity()?.uid !== 0) return warnRoot(ctx);
  const list = rt.sys.disks.filter((d) => d.fstype === 'LVM2_member' && (!ctx.args[0] || `/dev/${d.name}` === ctx.args[0]));
  return out(ctx, list.map((d) => { const n = `/dev/${d.name}`, vg = vgOf(rt, n), t = pvExtents(d), u = usedOn(rt, n); return `  --- Physical volume ---\n  PV Name               ${n}\n  VG Name               ${vg?.name ?? ''}\n  PV Size               ${(d.size / GiB).toFixed(2)} GiB\n  Allocatable           ${vg ? 'yes' : 'NO'}\n  PE Size               ${vg ? '4.00 MiB' : '0'}\n  Total PE              ${vg ? t : 0}\n  Free PE               ${vg ? t - u : 0}\n  Allocated PE          ${u}\n  PV UUID               ${d.uuid}\n\n`; }).join('')), 0;
}

export function registerLvm(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('pvcreate', async (ctx) => pvcreate(rt, ctx));
  a.define('vgcreate', async (ctx) => vgcreate(rt, ctx, false));
  a.define('vgextend', async (ctx) => vgcreate(rt, ctx, true));
  a.define('lvcreate', async (ctx) => lvcreate(rt, ctx));
  a.define('lvextend', async (ctx) => lvextend(rt, ctx));
  a.define('lvresize', async (ctx) => lvextend(rt, ctx, true));
  a.define('lvreduce', async (ctx) => lvextend(rt, ctx, true));
  a.define('lvremove', async (ctx) => lvremove(rt, ctx));
  a.define('pvs', async (ctx) => pvs(rt, ctx));
  a.define('vgs', async (ctx) => vgs(rt, ctx));
  a.define('lvs', async (ctx) => lvs(rt, ctx));
  a.define('pvdisplay', async (ctx) => pvdisplay(rt, ctx));
  a.define('vgdisplay', async (ctx) => vgdisplay(rt, ctx));
  a.define('lvdisplay', async (ctx) => lvdisplay(rt, ctx));
  a.define('resize2fs', async (ctx) => {
    const spec = parse(ctx.args).operands[0];
    if (!spec) return fail(ctx, 'Usage: resize2fs [-d debug_flags] [-f] [-F] [-M] [-P] [-p] device [-b|-s|new_size] [-S RAID-stride] [-z undo_file]', 1);
    if (rt.identity()?.uid !== 0) return fail(ctx, `resize2fs 1.47.0 (5-Feb-2023)\nopen: Permission denied while opening ${spec}`, 1);
    const d = dev(rt, spec);
    if (!d) return fail(ctx, `resize2fs 1.47.0 (5-Feb-2023)\nopen: No such file or directory while opening ${spec}`, 1);
    return growFs(rt, ctx, d, spec, 'resize2fs');
  });
  a.define('xfs_growfs', async (ctx) => {
    const target = parse(ctx.args).operands[0];
    if (rt.identity()?.uid !== 0) return fail(ctx, `xfs_growfs: cannot open ${target}: Permission denied`, 1);
    const m = rt.sys.mounts.find((x) => x.target === rt.resolvePath(target ?? '', ctx.cwd) || x.source === target);
    const d = m ? dev(rt, m.source) : undefined;
    if (!d) return fail(ctx, `xfs_growfs: ${target} is not a mounted XFS filesystem`, 1);
    return growFs(rt, ctx, d, target!, 'xfs_growfs');
  });
}
