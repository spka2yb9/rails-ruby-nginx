import type { VirtualProvider, Stat, Dirent } from '../types.js';
import { VFSError, ErrorCode } from '../types.js';
import { encode } from '../../../utils/encoding.js';

const DEVICES: Readonly<Record<string, number>> = { null: 3, zero: 5, random: 8, urandom: 9 };
const DEVICE_NAMES = Object.keys(DEVICES);

/* /dev。プロセス置換 <(cmd) の結果は /dev/fd/63 などに置く (読むだけのファイル) */
export class DevProvider implements VirtualProvider {
  readonly fds = new Map<string, string>();

  private name(subpath: string): string {
    return subpath.startsWith('/') ? subpath.slice(1) : subpath;
  }

  readFile(subpath: string): Uint8Array {
    return encode(this.readFileString(subpath));
  }

  readFileString(subpath: string): string {
    const name = this.name(subpath);
    switch (name) {
      case 'null':
        return '';
      case 'zero':
        return '\0'.repeat(1024);
      case 'random':
      case 'urandom': {
        const buf = new Uint8Array(256);
        crypto.getRandomValues(buf);
        return Array.from(buf).map((b) => String.fromCharCode(b)).join('');
      }
    }
    const fd = this.fds.get(name);
    if (fd !== undefined) return fd;
    throw new VFSError(ErrorCode.ENOENT, `'/dev${subpath}': no such file or directory`);
  }

  writeFile(subpath: string): void {
    if (this.name(subpath) === 'null') return;
    throw new VFSError(ErrorCode.EINVAL, `'/dev${subpath}': cannot write to device`);
  }

  exists(subpath: string): boolean {
    const name = this.name(subpath);
    return subpath === '/' || name === 'fd' || DEVICE_NAMES.includes(name) || this.fds.has(name);
  }

  stat(subpath: string): Stat {
    if (!this.exists(subpath)) {
      throw new VFSError(ErrorCode.ENOENT, `'/dev${subpath}': no such file or directory`);
    }
    if (subpath === '/' || this.name(subpath) === 'fd') {
      return { type: 'directory', size: DEVICE_NAMES.length, ctime: 0, mtime: 0, mode: 0o755 };
    }
    const name = this.name(subpath);
    const rdev = Object.hasOwn(DEVICES, name) ? { kind: 'c' as const, major: 1, minor: DEVICES[name] } : undefined;
    return { type: 'file', size: 0, ctime: 0, mtime: 0, mode: rdev ? 0o666 : 0o444, rdev };
  }

  readdir(subpath: string): Dirent[] {
    if (subpath === '/') return [...DEVICE_NAMES, 'fd'].map((name) => ({ name, type: name === 'fd' ? 'directory' as const : 'file' as const }));
    if (this.name(subpath) === 'fd') return [...this.fds.keys()].map((k) => ({ name: k.slice(3), type: 'file' as const }));
    throw new VFSError(ErrorCode.ENOTDIR, `'/dev${subpath}': not a directory`);
  }
}
