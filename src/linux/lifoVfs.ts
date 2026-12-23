/* 教材のファイル属性、ブロックデバイス、/proc・/sys を仮想ファイルシステムに載せる */
import { now as clockNow } from './clock';
import type { DirectoryTree, FilePolicy, INode, Operation, Stat, VFS, VirtualProvider } from './lifo/kernel/vfs';
import { VFSError } from './lifo/kernel/vfs';

export type Op = Operation;
export type Hooks = FilePolicy;
export type Tree = DirectoryTree;

export interface Meta {
  type: 'file' | 'directory' | 'symlink';
  mode: number;
  owner: string;
  group: string;
  ino: number;
  nlink: number;
  size: number;
  mtime: number;
  target?: string;
  rdev?: { kind: 'b' | 'c'; major: number; minor: number };
}

export function install(vfs: VFS, hooks: Hooks): void {
  vfs.setPolicy(hooks);
}

const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/';
const baseOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const join = (path: string, name: string) => path === '/' ? `/${name}` : `${path}/${name}`;

function toMeta(vfs: VFS, node: INode): Meta {
  let nlink = 1;
  if (node.type === 'directory') {
    nlink = 2 + [...node.children.values()].filter((child) => child.type === 'directory').length;
  } else if (node.type === 'file') {
    let count = 0;
    const visit = (dir: INode) => dir.children.forEach((child) => {
      if (child === node) count++;
      if (child.type === 'directory') visit(child);
    });
    visit(vfs.getRoot());
    nlink = Math.max(1, count);
  }
  return {
    type: node.type,
    mode: node.mode & 0o7777,
    owner: node.owner,
    group: node.group,
    ino: node.ino,
    nlink,
    size: node.type === 'directory' ? 4096 : node.type === 'symlink' ? new TextEncoder().encode(node.target).length : node.data.length + (node.pad ?? 0),
    mtime: node.mtime,
    target: node.target,
  };
}

export interface Device {
  name: string;
  kind: 'b' | 'c';
  major: number;
  minor: number;
  group: string;
  mode: number;
}

const deviceLists = new WeakMap<VFS, () => Device[]>();
const extraDevices = (vfs: VFS) => deviceLists.get(vfs)?.() ?? [];

export function setDevices(vfs: VFS, list: () => Device[]): void {
  const mounted = vfs.getProvider('/dev')?.provider;
  const configured = deviceLists.has(vfs);
  deviceLists.set(vfs, list);
  if (!mounted || configured) return;

  const extra = (sub: string) => extraDevices(vfs).find((device) => sub === `/${device.name}`);
  const children = (sub: string) => {
    const base = sub === '/' ? '/' : sub + '/';
    const seen = new Map<string, 'file' | 'directory'>();
    for (const device of extraDevices(vfs)) {
      const full = `/${device.name}`;
      if (!full.startsWith(base)) continue;
      const [name, ...rest] = full.slice(base.length).split('/');
      if (!seen.has(name)) seen.set(name, rest.length ? 'directory' : 'file');
    }
    return [...seen].map(([name, type]) => ({ name, type }));
  };
  const existsAsDir = (sub: string) => sub !== '/' && children(sub).length > 0;
  const provider: VirtualProvider = {
    exists: (sub) => mounted.exists(sub) || !!extra(sub) || existsAsDir(sub),
    stat: (sub) => {
      const device = extra(sub);
      if (device) {
        const { kind, major, minor, mode, group } = device;
        return { type: 'file', size: 0, ctime: 0, mtime: 0, mode, group, rdev: { kind, major, minor } };
      }
      if (!mounted.exists(sub) && existsAsDir(sub)) return { type: 'directory', size: 0, ctime: 0, mtime: 0, mode: 0o755 };
      return mounted.stat(sub);
    },
    readdir: (sub) => {
      const entries = children(sub);
      if (!mounted.exists(sub) && entries.length) return entries;
      const base = mounted.readdir(sub);
      return [...base, ...entries.filter((entry) => !base.some((device) => device.name === entry.name))];
    },
    readFile: (sub) => extra(sub) ? new Uint8Array(0) : mounted.readFile(sub),
    readFileString: (sub) => extra(sub) ? '' : mounted.readFileString(sub),
    writeFile: mounted.writeFile?.bind(mounted),
  };
  vfs.mount('/dev', provider);
}

/* /proc・/sys の内容は、参照した時点の仮想マシンから作る */
export type VFile = string | { text: string; mode: number };
export interface VTree { [name: string]: VFile | VTree }
const isVFile = (node: VFile | VTree): node is VFile =>
  typeof node === 'string' || (typeof node.text === 'string' && typeof node.mode === 'number');

export function mountVirtual(vfs: VFS, path: string, build: () => VTree, write?: (sub: string, text: string) => boolean): void {
  let cache: VTree | null = null;
  const find = (sub: string): VFile | VTree | undefined => {
    if (!cache) {
      cache = build();
      queueMicrotask(() => { cache = null; });
    }
    let node: VFile | VTree = cache;
    for (const segment of sub.split('/').filter(Boolean)) {
      if (isVFile(node) || !Object.hasOwn(node, segment)) return undefined;
      node = node[segment];
    }
    return node;
  };
  const missing = (sub: string) => new VFSError('ENOENT', path + sub);
  const readText = (sub: string) => {
    const node = find(sub);
    if (node === undefined) throw missing(sub);
    if (!isVFile(node)) throw new VFSError('EISDIR', path + sub);
    return typeof node === 'string' ? node : node.text;
  };
  vfs.mount(path, {
    exists: (sub) => find(sub) !== undefined,
    stat: (sub): Stat => {
      const node = find(sub);
      if (node === undefined) throw missing(sub);
      const now = clockNow();
      if (!isVFile(node)) return { type: 'directory', size: 0, ctime: now, mtime: now, mode: 0o555 };
      return { type: 'file', size: 0, ctime: now, mtime: now, mode: typeof node === 'string' ? 0o444 : node.mode };
    },
    readdir: (sub) => {
      const node = find(sub);
      if (node === undefined) throw missing(sub);
      if (isVFile(node)) throw new VFSError('ENOTDIR', path + sub);
      return Object.entries(node).map(([name, entry]) => ({ name, type: isVFile(entry) ? 'file' : 'directory' }));
    },
    readFileString: readText,
    readFile: (sub) => new TextEncoder().encode(readText(sub)),
    writeFile: (sub, content) => {
      const node = find(sub);
      const text = typeof content === 'string' ? content : new TextDecoder().decode(content);
      if (node === undefined || !isVFile(node) || !write?.(sub, text)) throw new VFSError('EACCES', path + sub);
    },
  });
}

function providerMeta(vfs: VFS, abs: string): Meta | null {
  const mount = vfs.getProvider(abs, false);
  if (!mount) return null;
  try {
    const { type, size, mode, mtime, owner = 'root', group = 'root', rdev } = mount.provider.stat(mount.subpath);
    return { type, mode, owner, group, rdev, ino: 1, nlink: type === 'directory' ? 2 : 1, size, mtime: mtime || clockNow() };
  } catch {
    return null;
  }
}

export function meta(vfs: VFS, path: string, follow = true): Meta | null {
  try {
    const abs = vfs.canonical(path, follow);
    return providerMeta(vfs, abs) ?? toMeta(vfs, vfs.resolveNode(abs, follow));
  } catch {
    return null;
  }
}

/* ls 用。ディレクトリの中のシンボリックリンクはリンク自身の属性を返す */
export function entries(vfs: VFS, path: string): Array<{ name: string; meta: Meta }> {
  const abs = vfs.canonical(path);
  const mount = vfs.getProvider(abs);
  if (mount) {
    return mount.provider.readdir(mount.subpath).flatMap(({ name }) => {
      const entry = providerMeta(vfs, join(abs, name));
      return entry ? [{ name, meta: entry }] : [];
    });
  }
  const node = vfs.resolveNode(abs);
  if (node.type !== 'directory') throw new VFSError('ENOTDIR', path);

  const list = [...node.children].map(([name, child]) => ({ name, meta: toMeta(vfs, child) }));
  for (const path of vfs.mountPaths()) {
    if (parentOf(path) !== abs || node.children.has(baseOf(path))) continue;
    const entry = providerMeta(vfs, path);
    if (entry) list.push({ name: baseOf(path), meta: entry });
  }
  return list;
}

export function realpath(vfs: VFS, path: string): string | null {
  try { return vfs.realpath(path); } catch { return null; }
}

export function setMeta(vfs: VFS, path: string, patch: { mode?: number; owner?: string; group?: string; mtime?: number }, follow = true): void {
  const node = vfs.resolveNode(path, follow);
  if (patch.mtime !== undefined) node.mtime = patch.mtime;
  if (patch.mode !== undefined) node.mode = patch.mode & 0o7777;
  if (patch.owner !== undefined) node.owner = patch.owner;
  if (patch.group !== undefined) node.group = patch.group;
}

export function hardlink(vfs: VFS, existing: string, linkPath: string): void {
  vfs.hardlink(existing, linkPath);
}

export function symlink(vfs: VFS, to: string, linkPath: string): void {
  vfs.symlink(to, linkPath);
}

export function swapTree(vfs: VFS, path: string, tree: Tree): Tree {
  return vfs.swapTree(path, tree);
}

export function emptyTree(vfs: VFS, lostFound: boolean): Tree {
  return vfs.emptyTree(lostFound);
}

/* 起動時に置いたファイルとディレクトリへ教材の初期属性を設定する */
export function assignDefaults(vfs: VFS, rule: (path: string, type: 'file' | 'directory') => { owner: string; group: string; mode?: number }): void {
  const visit = (path: string, node: INode) => {
    if (node.type === 'symlink') return;
    const { owner, group, mode } = rule(path, node.type);
    node.owner = owner;
    node.group = group;
    if (mode !== undefined) node.mode = mode;
    if (node.type === 'directory') node.children.forEach((child, name) => visit(join(path, name), child));
  };
  visit('/', vfs.getRoot());
}

/* ---- 実践運用コース: ファイルの実体（INode）を直接扱う ----
   プロセスが開いているファイル（削除しても、開いている間は場所を取り続ける）と、中身を持たない見かけの大きさのため */
export type FileNode = INode;

export function inode(vfs: VFS, path: string, follow = true): INode | null {
  try {
    const abs = vfs.canonical(path, follow);
    if (vfs.getProvider(abs)) return null;
    return vfs.resolveNode(abs, follow);
  } catch {
    return null;
  }
}

/* 見かけの大きさを足す（中身は今のまま） */
export function setPad(vfs: VFS, path: string, bytes: number): void {
  const node = vfs.resolveNode(path);
  if (node.type === 'file') node.pad = Math.max(0, Math.round(bytes));
}

export const nodeSize = (node: INode) => (node.type === 'file' ? node.data.length + (node.pad ?? 0) : node.type === 'directory' ? 4096 : 0);

/* path より下のファイルの合計（4K ブロックに切り上げ）と inode の数。skip の場所（別のファイルシステム・/proc など）には入らない。
   同じ INode（ハードリンク）は1回だけ数える */
/* しまってある木（マウントで隠れた中身）の大きさ */
export function treeUsage(tree: Tree): { bytes: number; inodes: number } {
  let bytes = 0, inodes = 0;
  const visit = (node: INode) => { inodes++; bytes += Math.ceil(nodeSize(node) / 4096) * 4096; if (node.type === 'directory') node.children.forEach(visit); };
  tree.children.forEach(visit);
  return { bytes, inodes };
}

export function usage(vfs: VFS, path: string, skip: string[]): { bytes: number; inodes: number; nodes: Set<INode> } {
  const nodes = new Set<INode>();
  let bytes = 0;
  const visit = (p: string, node: INode) => {
    if (nodes.has(node)) return;
    nodes.add(node);
    bytes += Math.ceil(nodeSize(node) / 4096) * 4096;
    if (node.type !== 'directory') return;
    node.children.forEach((child, name) => {
      const cp = join(p, name);
      if (!skip.includes(cp)) visit(cp, child);
    });
  };
  const root = inode(vfs, path);
  if (root) visit(path, root);
  return { bytes, inodes: nodes.size, nodes };
}
