/** symlink はシンボリックリンク。stat はたどった先の種類を返し、symlink を返すのは lstat と readdir だけ */
export type FileType = 'file' | 'directory' | 'symlink';

export interface INode {
  type: FileType;
  name: string;
  data: Uint8Array;         // file content (empty for dirs)
  children: Map<string, INode>;  // dir entries (empty map for files)
  ctime: number;
  mtime: number;
  mode: number;
  /** 持ち主 (ls -l の所有者とグループ)。作ったときの VFS.owner */
  owner: string;
  group: string;
  ino: number;
  mime?: string;            // MIME type (files only, auto-detected)
  target?: string;          // symlink の指す先 (書いたとおりの文字列。相対パスならリンクのあるディレクトリから)
  /** 中身を持たない見かけの大きさ（バイト）。大きなログなどを中身なしで表す。上書きすると 0 に戻る */
  pad?: number;
}

export interface Stat {
  type: FileType;
  size: number;
  ctime: number;
  mtime: number;
  mode: number;
  /** mount したもの (/dev) には無い */
  owner?: string;
  group?: string;
  rdev?: { kind: 'b' | 'c'; major: number; minor: number };
  mime?: string;
}

export interface Dirent {
  name: string;
  type: FileType;
}

export const ErrorCode = {
  ENOENT: 'ENOENT',
  EEXIST: 'EEXIST',
  ENOTDIR: 'ENOTDIR',
  EISDIR: 'EISDIR',
  ENOTEMPTY: 'ENOTEMPTY',
  EINVAL: 'EINVAL',
  ELOOP: 'ELOOP',
  EACCES: 'EACCES',
  EPERM: 'EPERM',
} as const;

export type ErrorCodeType = (typeof ErrorCode)[keyof typeof ErrorCode];

export interface VirtualProvider {
  readFile(subpath: string): Uint8Array;
  readFileString(subpath: string): string;
  writeFile?(subpath: string, content: string | Uint8Array): void;
  exists(subpath: string): boolean;
  stat(subpath: string): Stat;
  readdir(subpath: string): Dirent[];
}

const STRERROR: Record<ErrorCodeType, string> = {
  ENOENT: 'No such file or directory',
  EEXIST: 'File exists',
  ENOTDIR: 'Not a directory',
  EISDIR: 'Is a directory',
  ENOTEMPTY: 'Directory not empty',
  EINVAL: 'Permission denied',
  ELOOP: 'Too many levels of symbolic links',
  EACCES: 'Permission denied',
  EPERM: 'Operation not permitted',
};

/** message は C の strerror と同じ文 (cat: x: No such file or directory と書けるように)。Lifo は "ENOENT: 'パス': ..." だった */
export class VFSError extends Error {
  code: ErrorCodeType;
  /** どのパスで起きたか */
  path: string;

  constructor(code: ErrorCodeType, detail: string, reason?: string) {
    super(reason ?? STRERROR[code]);
    this.code = code;
    this.path = /^'([^']*)'/.exec(detail)?.[1] ?? detail;
    this.name = 'VFSError';
  }
}
