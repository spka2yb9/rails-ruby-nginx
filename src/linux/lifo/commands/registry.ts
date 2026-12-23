/* コマンドの登録。Lifo の registry.ts から、ネットワーク系・Node 系・pkg などを外し、コマンドのパス (which / type が出す) を足した */
import type { Command } from './types.js';

export class CommandRegistry {
  private commands = new Map<string, Command>();
  private lazy = new Map<string, () => Promise<{ default: Command }>>();
  private paths = new Map<string, string>();
  /** 打てるか (入っていないパッケージのコマンドは、登録されていても which / type / command -v に出ない) */
  available: (name: string) => boolean = () => true;

  register(name: string, command: Command, path?: string): void {
    this.commands.set(name, command);
    this.lazy.delete(name);
    if (path) this.paths.set(name, path);
  }

  registerLazy(name: string, loader: () => Promise<{ default: Command }>): void {
    this.lazy.set(name, loader);
  }

  unregister(name: string): void {
    this.commands.delete(name);
    this.lazy.delete(name);
    this.paths.delete(name);
  }

  async resolve(name: string): Promise<Command | undefined> {
    const cmd = this.commands.get(name);
    if (cmd) return cmd;

    const loader = this.lazy.get(name);
    if (loader) {
      const mod = await loader();
      this.commands.set(name, mod.default);
      this.lazy.delete(name);
      return mod.default;
    }

    return undefined;
  }

  has(name: string): boolean {
    return this.commands.has(name) || this.lazy.has(name);
  }

  /** which / type に出すパス */
  pathOf(name: string): string {
    return this.paths.get(name) ?? `/usr/bin/${name}`;
  }

  list(): string[] {
    const names = new Set([...this.commands.keys(), ...this.lazy.keys()]);
    return [...names].sort();
  }
}

export function createDefaultRegistry(): CommandRegistry {
  const registry = new CommandRegistry();

  // File system
  registry.registerLazy('ls', () => import('./fs/ls.js'));
  registry.registerLazy('cat', () => import('./fs/cat.js'));
  registry.registerLazy('mkdir', () => import('./fs/mkdir.js'));
  registry.registerLazy('rm', () => import('./fs/rm.js'));
  registry.registerLazy('cp', () => import('./fs/cp.js'));
  registry.registerLazy('mv', () => import('./fs/mv.js'));
  registry.registerLazy('touch', () => import('./fs/touch.js'));
  registry.registerLazy('find', () => import('./fs/find.js'));
  registry.registerLazy('tree', () => import('./fs/tree.js'));
  registry.registerLazy('stat', () => import('./fs/stat.js'));
  registry.registerLazy('ln', () => import('./fs/ln.js'));
  registry.registerLazy('readlink', () => import('./fs/readlink.js'));
  registry.registerLazy('du', () => import('./fs/du.js'));
  registry.registerLazy('df', () => import('./fs/df.js'));
  registry.registerLazy('chmod', () => import('./fs/chmod.js'));
  registry.registerLazy('file', () => import('./fs/file.js'));
  registry.registerLazy('rmdir', () => import('./fs/rmdir.js'));
  registry.registerLazy('realpath', () => import('./fs/realpath.js'));
  registry.registerLazy('basename', () => import('./fs/basename.js'));
  registry.registerLazy('dirname', () => import('./fs/dirname.js'));
  registry.registerLazy('mktemp', () => import('./fs/mktemp.js'));
  registry.registerLazy('chown', () => import('./fs/chown.js'));

  // Text processing
  registry.registerLazy('grep', () => import('./text/grep.js'));
  registry.registerLazy('head', () => import('./text/head.js'));
  registry.registerLazy('tail', () => import('./text/tail.js'));
  registry.registerLazy('wc', () => import('./text/wc.js'));
  registry.registerLazy('sort', () => import('./text/sort.js'));
  registry.registerLazy('uniq', () => import('./text/uniq.js'));
  registry.registerLazy('cut', () => import('./text/cut.js'));
  registry.registerLazy('tr', () => import('./text/tr.js'));
  registry.registerLazy('sed', () => import('./text/sed.js'));
  registry.registerLazy('awk', () => import('./text/awk.js'));
  registry.registerLazy('diff', () => import('./text/diff.js'));
  registry.registerLazy('nl', () => import('./text/nl.js'));
  registry.registerLazy('rev', () => import('./text/rev.js'));
  registry.registerLazy('tac', () => import('./text/tac.js'));
  registry.registerLazy('seq', () => import('./text/seq.js'));
  registry.registerLazy('base64', () => import('./text/base64.js'));
  registry.registerLazy('strings', () => import('./text/strings.js'));
  registry.registerLazy('less', () => import('./text/less.js'));

  // I/O utilities
  registry.registerLazy('tee', () => import('./io/tee.js'));
  registry.registerLazy('xargs', () => import('./io/xargs.js'));
  registry.registerLazy('yes', () => import('./io/yes.js'));

  // System
  registry.registerLazy('env', () => import('./system/env.js'));
  registry.registerLazy('uname', () => import('./system/uname.js'));
  registry.registerLazy('uptime', () => import('./system/uptime.js'));
  registry.registerLazy('whoami', () => import('./system/whoami.js'));
  registry.registerLazy('hostname', () => import('./system/hostname.js'));
  registry.registerLazy('free', () => import('./system/free.js'));
  registry.registerLazy('sha256sum', () => import('./system/sha256sum.js'));

  // Archive
  registry.registerLazy('tar', () => import('./archive/tar.js'));
  registry.registerLazy('gzip', () => import('./archive/gzip.js'));
  registry.registerLazy('gunzip', () => import('./archive/gunzip.js'));
  registry.registerLazy('zip', () => import('./archive/zip.js'));
  registry.registerLazy('unzip', () => import('./archive/unzip.js'));

  return registry;
}
