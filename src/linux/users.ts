/* ユーザーとグループ。/etc/passwd と /etc/group が正本で、ここはその読み書きだけ */

export interface User {
  name: string;
  uid: number;
  gid: number;
  gecos: string;
  home: string;
  shell: string;
}

export interface Group {
  name: string;
  gid: number;
  members: string[];
}

export interface Identity {
  name: string;
  uid: number;
  gid: number;
  group: string;      // 主グループ
  groups: string[];   // 主グループを含む、所属しているグループすべて
}

const lines = (text: string) => text.split('\n').filter((l) => l.trim() && !l.startsWith('#'));

export function parsePasswd(text: string): User[] {
  return lines(text).map((l) => {
    const [name, , uid, gid, gecos = '', home = '', shell = ''] = l.split(':');
    return { name, uid: Number(uid), gid: Number(gid), gecos, home, shell };
  });
}

export function parseGroup(text: string): Group[] {
  return lines(text).map((l) => {
    const [name, , gid, members = ''] = l.split(':');
    return { name, gid: Number(gid), members: members.split(',').filter(Boolean) };
  });
}

export const formatPasswd = (users: User[]) =>
  users.map((u) => [u.name, 'x', u.uid, u.gid, u.gecos, u.home, u.shell].join(':')).join('\n') + '\n';

export const formatGroup = (groups: Group[]) =>
  groups.map((g) => [g.name, 'x', g.gid, g.members.join(',')].join(':')).join('\n') + '\n';

export function identityOf(name: string, users: User[], groups: Group[]): Identity | null {
  const u = users.find((x) => x.name === name);
  if (!u) return null;
  const primary = groups.find((g) => g.gid === u.gid);
  const extra = groups.filter((g) => g.members.includes(name) && g.gid !== u.gid);
  const group = primary?.name ?? String(u.gid);
  return { name, uid: u.uid, gid: u.gid, group, groups: [group, ...extra.map((g) => g.name)] };
}

/* 空いている番号。一般ユーザーは 1000 から */
export const nextId = (used: number[], from = 1000) => {
  let n = from;
  while (used.includes(n)) n++;
  return n;
};
