/* パーミッションの規則。VFS からは読み書きのたびに guard() が呼ばれる */
import type { Meta, Op } from './lifoAdapter';
import type { Identity } from './users';

const R = 4, W = 2, X = 1;

/* want は 4（読む）・2（書く）・1（実行・ディレクトリに入る）の和 */
export function allowed(m: Meta, id: Identity, want: number): boolean {
  if (id.uid === 0) return want !== X || m.type === 'directory' || (m.mode & 0o111) !== 0;
  const shift = m.owner === id.name ? 6 : id.groups.includes(m.group) ? 3 : 0;
  return ((m.mode >> shift) & want) === want;   // 書き込み＋実行のように複数要るときは全部
}

const DENIED = 'permission denied';
const parentOf = (abs: string) => abs.slice(0, abs.lastIndexOf('/')) || '/';

/* 拒否するなら理由を返す。meta は「シンボリックリンクを辿るか」を選べる参照関数 */
export function guard(op: Op, abs: string, id: Identity, meta: (p: string, follow?: boolean) => Meta | null): string | null {
  if (id.uid === 0) return null;
  /* 途中のディレクトリには、すべて「入る」権限（x）が要る */
  const parts = abs.split('/').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const m = meta('/' + parts.slice(0, i).join('/'));
    if (m && !allowed(m, id, X)) return DENIED;
  }

  const self = meta(abs);
  const parent = meta(parentOf(abs));
  switch (op) {
    case 'read': return self && !allowed(self, id, R) ? DENIED : null;
    case 'enter': return self && !allowed(self, id, X) ? DENIED : null;
    case 'list': return self && !allowed(self, id, R) ? DENIED : null;
    case 'write': return self && !allowed(self, id, W) ? DENIED : null;
    case 'create': return parent && !allowed(parent, id, W | X) ? DENIED : null;
    case 'delete': {
      if (parent && !allowed(parent, id, W)) return DENIED;
      /* スティッキービット（/tmp など）: 消せるのは持ち主とディレクトリの持ち主だけ */
      const target = meta(abs, false);
      if (parent && parent.mode & 0o1000 && target && target.owner !== id.name && parent.owner !== id.name) return 'operation not permitted';
      return null;
    }
  }
}

/* ls -l の先頭10文字 */
export function modeString(m: Meta): string {
  const type = m.rdev?.kind ?? (m.type === 'directory' ? 'd' : m.type === 'symlink' ? 'l' : '-');
  const bits = (shift: number, special: boolean, ch: string) => {
    const v = (m.mode >> shift) & 7;
    const x = v & 1 ? (special ? ch : 'x') : special ? ch.toUpperCase() : '-';
    return (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + x;
  };
  return type + bits(6, !!(m.mode & 0o4000), 's') + bits(3, !!(m.mode & 0o2000), 's') + bits(0, !!(m.mode & 0o1000), 't');
}

/* chmod のモード指定を解釈する。数値（640, 4755）と記号（u+x,g-w,o=r,a+X,+t）の両方 */
export function applyMode(spec: string, current: number, isDir: boolean, umask = 0o022): number | null {
  if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8);
  let mode = current;
  for (const clause of spec.split(',')) {
    const m = /^([ugoa]*)([+\-=])([rwxXst]*)$/.exec(clause);
    if (!m) return null;
    const [, who, op, what] = m;
    /* 誰も書かなければ a と同じ。ただし umask で落とされるビットは足さない（GNU chmod と同じ） */
    const mask = who ? 0 : umask;
    const targets = (who || 'a').replace('a', 'ugo');
    let bits = 0;
    for (const t of new Set(targets)) {
      const shift = t === 'u' ? 6 : t === 'g' ? 3 : 0;
      let v = 0;
      if (what.includes('r')) v |= R;
      if (what.includes('w')) v |= W;
      if (what.includes('x') || (what.includes('X') && (isDir || current & 0o111))) v |= X;
      bits |= v << shift;
      if (what.includes('s') && t === 'u') bits |= 0o4000;
      if (what.includes('s') && t === 'g') bits |= 0o2000;
    }
    if (what.includes('t')) bits |= 0o1000;
    bits &= ~mask;
    if (op === '+') mode |= bits;
    else if (op === '-') mode &= ~bits;
    else {
      let clear = 0;
      for (const t of new Set(targets)) clear |= 7 << (t === 'u' ? 6 : t === 'g' ? 3 : 0);
      mode = (mode & ~clear) | bits;
    }
  }
  return mode;
}
