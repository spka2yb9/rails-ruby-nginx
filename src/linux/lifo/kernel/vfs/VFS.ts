/* メモリ上のファイルシステム。シンボリックリンク、仮想マウント、変更可能な時計を扱う。
   Linux 教材は FilePolicy で操作の権限と新規ファイルの属性を決める。 */
import { resolve, dirname, basename } from '../../utils/path.js';
import { encode, decode } from '../../utils/encoding.js';
import { getMimeType } from '../../utils/mime.js';
import { VFSError, ErrorCode } from './types.js';
import type { INode, Stat, Dirent, FileType, VirtualProvider } from './types.js';

interface MountEntry {
  path: string;            // normalised absolute path, e.g. "/dev"
  provider: VirtualProvider;
}

export type Operation = 'read' | 'write' | 'create' | 'delete' | 'list' | 'enter';

export interface FilePolicy {
  creator(): { owner: string; group: string; umask: number };
  guard(op: Operation, path: string): string | null;
  active(): boolean;
}

export type DirectoryTree = Pick<INode, 'children' | 'owner' | 'group' | 'mode'>;

export class VFS {
  private root: INode;
  /** Mount table -- kept sorted longest-prefix-first so that the first match is the most specific. */
  private mounts: MountEntry[] = [];
  /** これから作るファイルとディレクトリの持ち主。開始状態のシステムのファイルは root。学習者が動かすあいだは learner で、
   *  sudo が中のコマンドを動かすあいだだけ root (ponytail: VFS に 1 つなので、そのあいだに並んで動くパイプラインの別の段が作ったものも root になる) */
  owner = 'root';
  private policy?: FilePolicy;
  private nextIno = 131073;

  /** ファイルの時刻 (ls -l、stat)。シミュレーターの時計に合わせられるよう差し替えられる */
  constructor(private now: () => number = Date.now) {
    this.root = this.createNode('directory', '');
    this.root.ino = 2;
  }

  setPolicy(policy: FilePolicy): void {
    this.policy = policy;
  }

  getRoot(): INode {
    return this.root;
  }

  mountPaths(): string[] {
    return this.mounts.map((entry) => entry.path);
  }

  mount(path: string, provider: VirtualProvider): void {
    const abs = this.toAbsolute(path);
    this.mounts = [...this.mounts.filter((m) => m.path !== abs), { path: abs, provider }].sort((a, b) => b.path.length - a.path.length);
  }

  getProvider(path: string, follow = true): { provider: VirtualProvider; subpath: string } | null {
    const abs = this.canonical(path, follow);
    for (const entry of this.mounts) {
      if (abs === entry.path || abs.startsWith(entry.path + '/')) {
        const subpath = abs === entry.path ? '/' : abs.slice(entry.path.length);
        return { provider: entry.provider, subpath };
      }
    }
    return null;
  }

  private readOnly(path: string): VFSError {
    return new VFSError(ErrorCode.EINVAL, `'${path}': read-only virtual filesystem`);
  }

  private createNode(type: FileType, name: string, parent?: INode): INode {
    const now = this.now();
    const creator = this.policy?.creator();
    const inheritsGroup = parent && (parent.mode & 0o2000);
    const mode = type === 'symlink' ? 0o777 : (type === 'directory' ? 0o777 : 0o666) & ~(creator?.umask ?? 0o022);
    return {
      type,
      name,
      data: new Uint8Array(0),
      children: new Map(),
      ctime: now,
      mtime: now,
      mode: mode | (inheritsGroup && type === 'directory' ? 0o2000 : 0),
      owner: creator?.owner ?? this.owner,
      group: inheritsGroup ? parent.group : creator?.group ?? this.owner,
      ino: this.nextIno++,
    };
  }

  private check(op: Operation, path: string, shown = path): void {
    const policy = this.policy;
    const reason = policy?.active() ? policy.guard(op, path) : null;
    if (!reason) return;
    const code = reason === 'operation not permitted' ? ErrorCode.EPERM : ErrorCode.EACCES;
    throw new VFSError(code, shown, reason[0].toUpperCase() + reason.slice(1));
  }

  effectiveOwner(): { owner: string; group: string } {
    return this.policy?.creator() ?? { owner: this.owner, group: this.owner };
  }

  canAccess(op: 'read' | 'write' | 'enter', path: string): boolean {
    try {
      const stat = this.stat(path);
      if (op === 'enter' && stat.type !== 'directory' && !(stat.mode & 0o111)) return false;
      return !this.policy?.guard(op, this.canonical(path));
    } catch {
      return false;
    }
  }

  private walk(parts: string[]): INode | undefined {
    let node: INode | undefined = this.root;
    for (const part of parts) node = node?.type === 'directory' ? node.children.get(part) : undefined;
    return node;
  }

  /** シンボリックリンクをたどった本当の絶対パス。followLast が false なら最後の名前はたどらない (lstat、readlink、unlink、rename) */
  canonical(path: string, followLast = true): string {
    const todo = path.split('/').filter(Boolean);
    const done: string[] = [];
    let hops = 0;
    while (todo.length) {
      const part = todo.shift()!;
      if (part === '.') continue;
      if (part === '..') {
        done.pop();
        continue;
      }
      const node = this.walk(done)?.children.get(part);
      if (node?.type === 'symlink' && (todo.length || followLast)) {
        if (++hops > 40) throw new VFSError(ErrorCode.ELOOP, `'${path}': too many levels of symbolic links`);
        const target = node.target ?? '';
        if (target.startsWith('/')) done.length = 0;
        todo.unshift(...target.split('/').filter(Boolean));
        continue;
      }
      done.push(part);
    }
    return '/' + done.join('/');
  }

  resolveNode(path: string, follow = true): INode {
    const abs = this.canonical(path, follow);
    if (abs === '/') return this.root;

    let node = this.root;
    for (const part of abs.split('/').filter(Boolean)) {
      if (node.type !== 'directory') {
        throw new VFSError(ErrorCode.ENOTDIR, `'${path}': not a directory`);
      }
      const child = node.children.get(part);
      if (!child) {
        throw new VFSError(ErrorCode.ENOENT, `'${path}': no such file or directory`);
      }
      node = child;
    }
    return node;
  }

  /** follow: 最後の名前がリンクなら、その先の親 (書き込みはリンクの先に書く) */
  private resolveParent(path: string, follow = false): { parent: INode; name: string } {
    const abs = this.canonical(path, follow);
    const dir = dirname(abs);
    const parent = this.resolveNode(dir);
    if (parent.type !== 'directory') {
      throw new VFSError(ErrorCode.ENOTDIR, `'${dir}': not a directory`);
    }
    return { parent, name: basename(abs) };
  }

  private toAbsolute(path: string): string {
    return resolve('/', path);
  }

  /** path のディレクトリを、other の同じパスのディレクトリそのものにする。中のファイルを 2 つの VFS で共有する
   *  (Terraform の 2 つ目の端末が、1 つ目の端末の作業域を見る。11-2)。other にそのディレクトリが無ければ何もしない */
  share(path: string, other: VFS): void {
    let node: INode;
    try {
      node = other.resolveNode(path);
    } catch {
      return;
    }
    if (node.type !== 'directory') return;
    const dir = dirname(this.toAbsolute(path));
    if (!this.exists(dir)) this.mkdir(dir, { recursive: true });
    const { parent, name } = this.resolveParent(path);
    parent.children.set(name, node);
  }

  // ─── File operations ───

  readFile(path: string): Uint8Array {
    this.check('read', this.canonical(path), path);
    const vp = this.getProvider(path);
    if (vp) return vp.provider.readFile(vp.subpath);

    const node = this.resolveNode(path);
    if (node.type === 'directory') {
      throw new VFSError(ErrorCode.EISDIR, `'${path}': is a directory`);
    }
    return node.data;
  }

  readFileString(path: string): string {
    const vp = this.getProvider(path);
    if (vp) {
      this.check('read', this.canonical(path), path);
      return vp.provider.readFileString(vp.subpath);
    }
    return decode(this.readFile(path));
  }

  writeFile(path: string, content: string | Uint8Array): void {
    const vp = this.getProvider(path);
    if (vp) {
      if (!vp.provider.writeFile) throw this.readOnly(path);
      vp.provider.writeFile(vp.subpath, content);
      return;
    }

    const data = typeof content === 'string' ? encode(content) : content;
    const { parent, name } = this.resolveParent(path, true);
    const existing = parent.children.get(name);
    this.check(existing ? 'write' : 'create', this.canonical(path), path);

    if (existing) {
      if (existing.type === 'directory') {
        throw new VFSError(ErrorCode.EISDIR, `'${path}': is a directory`);
      }
      existing.data = data;
      existing.pad = 0;
      existing.mtime = this.now();
      existing.mime = getMimeType(name);
    } else {
      const node = this.createNode('file', name, parent);
      node.data = data;
      node.mime = getMimeType(name);
      parent.children.set(name, node);
    }
  }

  appendFile(path: string, content: string | Uint8Array): void {
    const vp = this.getProvider(path);
    if (vp) {
      if (!vp.provider.writeFile) throw this.readOnly(path);
      vp.provider.writeFile(vp.subpath, content);
      return;
    }
    const data = typeof content === 'string' ? encode(content) : content;
    let node: INode;
    try {
      node = this.resolveNode(path);
    } catch (e) {
      if (e instanceof VFSError && e.code === 'ENOENT') return this.writeFile(path, data);
      throw e;
    }
    if (node.type === 'directory') {
      throw new VFSError(ErrorCode.EISDIR, `'${path}': is a directory`);
    }
    this.check('write', this.canonical(path), path);
    const merged = new Uint8Array(node.data.length + data.length);
    merged.set(node.data, 0);
    merged.set(data, node.data.length);
    node.data = merged;
    node.mtime = this.now();
  }

  exists(path: string): boolean {
    try {
      const vp = this.getProvider(path);
      if (vp) return vp.provider.exists(vp.subpath);
      this.resolveNode(path);
      return true;
    } catch {
      return false;
    }
  }

  stat(path: string): Stat {
    const vp = this.getProvider(path);
    if (vp) return vp.provider.stat(vp.subpath);

    const node = this.resolveNode(path);
    const stat: Stat = {
      type: node.type,
      size: node.type === 'file' ? node.data.length + (node.pad ?? 0) : 4096,
      ctime: node.ctime,
      mtime: node.mtime,
      mode: node.mode,
      owner: node.owner,
      group: node.group,
    };
    if (node.mime) stat.mime = node.mime;
    return stat;
  }

  /** 持ち主を変える (recursive: 中のものも) */
  chown(path: string, owner: string, recursive = false): void {
    if (this.getProvider(path)) throw this.readOnly(path);
    const set = (node: INode) => {
      node.owner = owner;
      if (recursive) node.children.forEach(set);
    };
    set(this.resolveNode(path));
  }

  /** stat と同じだが、最後の名前がリンクならリンクそのもの (type: 'symlink'、大きさは指す先の文字列の長さ) */
  lstat(path: string): Stat {
    const vp = this.getProvider(path, false);
    if (vp) return vp.provider.stat(vp.subpath);
    const node = this.resolveNode(path, false);
    if (node.type !== 'symlink') return this.stat(path);
    return { type: 'symlink', size: encode(node.target ?? '').length, ctime: node.ctime, mtime: node.mtime, mode: node.mode, owner: node.owner, group: node.group };
  }

  /** リンクの指す先 (書いたとおり)。リンクでなければ EINVAL */
  readlink(path: string): string {
    const node = this.resolveNode(path, false);
    if (node.type !== 'symlink') throw new VFSError(ErrorCode.EINVAL, `'${path}': not a symbolic link`);
    return node.target ?? '';
  }

  /** ln -s target path。path がすでにあれば EEXIST */
  symlink(target: string, path: string): void {
    if (this.getProvider(path, false)) throw this.readOnly(path);
    const { parent, name } = this.resolveParent(path);
    this.check('create', this.canonical(path, false), path);
    if (parent.children.has(name)) throw new VFSError(ErrorCode.EEXIST, `'${path}': file exists`);
    const node = this.createNode('symlink', name, parent);
    node.target = target;
    parent.children.set(name, node);
  }

  /** リンクをすべてたどった絶対パス (realpath、readlink -f)。無ければ ENOENT */
  realpath(path: string): string {
    const abs = this.canonical(path);
    const vp = this.getProvider(abs);
    if (vp) {
      vp.provider.stat(vp.subpath);
      return abs;
    }
    this.resolveNode(abs);
    return abs;
  }

  sameFile(a: string, b: string): boolean {
    try {
      const first = this.realpath(a);
      const second = this.realpath(b);
      return first === second || this.resolveNode(first) === this.resolveNode(second);
    } catch {
      return false;
    }
  }

  chmod(path: string, mode: number): void {
    if (this.getProvider(path)) throw this.readOnly(path);
    const node = this.resolveNode(path);
    node.mode = mode & 0o7777;
    node.ctime = this.now();
  }

  unlink(path: string): void {
    if (this.getProvider(path, false)) throw this.readOnly(path);

    this.check('delete', this.canonical(path, false), path);
    const { parent, name } = this.resolveParent(path);
    const node = parent.children.get(name);
    if (!node) {
      throw new VFSError(ErrorCode.ENOENT, `'${path}': no such file or directory`);
    }
    if (node.type === 'directory') {
      throw new VFSError(ErrorCode.EISDIR, `'${path}': is a directory`);
    }
    parent.children.delete(name);
  }

  rename(oldPath: string, newPath: string): void {
    if (this.getProvider(oldPath, false)) throw new VFSError(ErrorCode.EINVAL, `'${oldPath}': cannot rename across mount boundaries`);
    if (this.getProvider(newPath, false)) throw new VFSError(ErrorCode.EINVAL, `'${newPath}': cannot rename across mount boundaries`);
    const source = this.canonical(oldPath, false);
    const destination = this.canonical(newPath, false);
    this.check('delete', source, oldPath);
    this.check('create', destination, newPath);
    if (destination.startsWith(source + '/')) throw new VFSError(ErrorCode.EINVAL, newPath, 'Invalid argument');

    const { parent: oldParent, name: oldName } = this.resolveParent(oldPath);
    const node = oldParent.children.get(oldName);
    if (!node) {
      throw new VFSError(ErrorCode.ENOENT, `'${oldPath}': no such file or directory`);
    }
    const { parent: newParent, name: newName } = this.resolveParent(newPath);
    const replacement = newParent.children.get(newName);
    if (replacement === node) return;
    if (replacement) {
      this.check('delete', destination, newPath);
      if (replacement.type === 'directory') {
        if (node.type !== 'directory') throw new VFSError(ErrorCode.EISDIR, newPath);
        if (replacement.children.size) throw new VFSError(ErrorCode.ENOTEMPTY, newPath);
      } else if (node.type === 'directory') {
        throw new VFSError(ErrorCode.ENOTDIR, newPath);
      }
    }
    node.mtime = this.now();
    oldParent.children.delete(oldName);
    newParent.children.set(newName, node);
  }

  copyFile(src: string, dest: string): void {
    this.writeFile(dest, new Uint8Array(this.readFile(src)));
  }

  hardlink(existing: string, path: string): void {
    const node = this.resolveNode(existing);
    if (node.type === 'directory') throw new VFSError(ErrorCode.EPERM, existing);
    if (this.getProvider(path, false)) throw this.readOnly(path);
    const { parent, name } = this.resolveParent(path);
    this.check('create', this.canonical(path, false), path);
    if (parent.children.has(name)) throw new VFSError(ErrorCode.EEXIST, path);
    parent.children.set(name, node);
  }

  emptyTree(lostFound: boolean): DirectoryTree {
    const children = new Map<string, INode>();
    if (lostFound) {
      const node = this.createNode('directory', 'lost+found');
      Object.assign(node, { owner: 'root', group: 'root', mode: 0o700 });
      children.set('lost+found', node);
    }
    return { children, owner: 'root', group: 'root', mode: 0o755 };
  }

  swapTree(path: string, tree: DirectoryTree): DirectoryTree {
    const node = this.resolveNode(path);
    const { children, owner, group, mode } = node;
    Object.assign(node, tree);
    return { children, owner, group, mode };
  }

  touch(path: string): void {
    try {
      this.check('write', this.canonical(path), path);
      this.resolveNode(path).mtime = this.now();
    } catch (e) {
      if (e instanceof VFSError && e.code === 'ENOENT') this.writeFile(path, '');
      else throw e;
    }
  }

  // ─── Directory operations ───

  mkdir(path: string, options?: { recursive?: boolean }): void {
    if (this.getProvider(path)) throw this.readOnly(path);

    if (options?.recursive) {
      let current = this.root;
      let currentPath = '';
      for (const part of this.canonical(path).split('/').filter(Boolean)) {
        currentPath += '/' + part;
        let child = current.children.get(part);
        if (!child) {
          this.check('create', currentPath, path);
          child = this.createNode('directory', part, current);
          current.children.set(part, child);
        } else if (child.type !== 'directory') {
          throw new VFSError(ErrorCode.ENOTDIR, `'${part}': not a directory`);
        }
        current = child;
      }
      return;
    }

    const { parent, name } = this.resolveParent(path);
    this.check('create', this.canonical(path, false), path);
    if (parent.children.has(name)) {
      throw new VFSError(ErrorCode.EEXIST, `'${path}': file exists`);
    }
    parent.children.set(name, this.createNode('directory', name, parent));
  }

  rmdir(path: string): void {
    if (this.getProvider(path, false)) throw this.readOnly(path);

    this.check('delete', this.canonical(path, false), path);
    const { parent, name } = this.resolveParent(path);
    const node = parent.children.get(name);
    if (!node) {
      throw new VFSError(ErrorCode.ENOENT, `'${path}': no such file or directory`);
    }
    if (node.type !== 'directory') {
      throw new VFSError(ErrorCode.ENOTDIR, `'${path}': not a directory`);
    }
    if (node.children.size > 0) {
      throw new VFSError(ErrorCode.ENOTEMPTY, `'${path}': directory not empty`);
    }
    parent.children.delete(name);
  }

  readdir(path: string): Dirent[] {
    const abs = this.canonical(path);
    this.check('list', abs, path);
    const vp = this.getProvider(path);
    if (vp) return vp.provider.readdir(vp.subpath);

    const node = this.resolveNode(path);
    if (node.type !== 'directory') {
      throw new VFSError(ErrorCode.ENOTDIR, `'${path}': not a directory`);
    }
    const entries: Dirent[] = Array.from(node.children, ([name, child]) => ({ name, type: child.type }));

    // Mount points that are direct children of this directory (/dev under /)
    const prefix = abs === '/' ? '/' : abs + '/';
    for (const mount of this.mounts) {
      if (!mount.path.startsWith(prefix)) continue;
      const candidate = mount.path.slice(prefix.length).split('/')[0];
      if (candidate && !entries.some((e) => e.name === candidate)) entries.push({ name: candidate, type: 'directory' });
    }
    return entries;
  }

  /** ls -l 用。リンクはリンクそのものの情報 (lstat) */
  readdirStat(path: string): Array<Dirent & Stat> {
    const abs = this.canonical(path);
    return this.readdir(path).map((d) => ({ ...this.lstat(abs === '/' ? `/${d.name}` : `${abs}/${d.name}`), ...d }));
  }

  /** すべてのファイルとディレクトリとシンボリックリンク (mount したものは除く。リンクは link に指す先)。学習者の PC の状態を残すのに使う */
  snapshot(): Map<string, { dir: boolean; mode: number; owner: string; data?: Uint8Array; link?: string }> {
    const out = new Map<string, { dir: boolean; mode: number; owner: string; data?: Uint8Array; link?: string }>();
    const walk = (node: INode, path: string) => {
      for (const [name, child] of node.children) {
        const p = path === '/' ? `/${name}` : `${path}/${name}`;
        if (this.getProvider(p, false)) continue;
        out.set(p, child.type === 'directory' ? { dir: true, mode: child.mode, owner: child.owner } : child.type === 'symlink' ? { dir: false, mode: child.mode, owner: child.owner, link: child.target ?? '' } : { dir: false, mode: child.mode, owner: child.owner, data: child.data });
        if (child.type === 'directory') walk(child, p);
      }
    };
    walk(this.root, '/');
    return out;
  }

  /** Recursively remove a directory and all its contents. */
  rmdirRecursive(path: string): void {
    const node = this.resolveNode(path, false);
    if (node.type !== 'directory') {
      throw new VFSError(ErrorCode.ENOTDIR, `'${path}': not a directory`);
    }
    const abs = this.canonical(path, false);
    for (const [name, child] of [...node.children]) {
      const childPath = abs === '/' ? `/${name}` : `${abs}/${name}`;
      if (child.type === 'directory') this.rmdirRecursive(childPath);
      else this.unlink(childPath);
    }
    this.rmdir(abs);
  }
}
