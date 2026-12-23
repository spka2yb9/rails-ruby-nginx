/* 仮想Linuxの初期状態（Ubuntu 24.04 をまねる）
   ------------------------------------------------------------------
   教材の env.files はこの上に重なる（同じパスなら教材が勝つ）。 */
import type { Distro } from './sys';
import { formatGroup, formatPasswd, type Group, type User } from './users';

export interface ExtraUser {
  name: string;
  groups?: string[];   // 主グループ以外に入れるグループ
}

const SKEL = {
  '.bashrc': '# ~/.bashrc: 対話シェルが起動するたびに読まれる\nalias ll=\'ls -alF\'\nalias la=\'ls -A\'\n',
  '.profile': '# ~/.profile: executed by the command interpreter for login shells.\n# ログインしたときに読まれる。~/.bash_profile か ~/.bash_login があると、こちらは読まれない\n\n# if running bash\nif [ -n "$BASH_VERSION" ]; then\n    # include .bashrc if it exists\n    if [ -f "$HOME/.bashrc" ]; then\n\t. "$HOME/.bashrc"\n    fi\nfi\n\n# set PATH so it includes user\'s private bin if it exists\nif [ -d "$HOME/bin" ] ; then\n    PATH="$HOME/bin:$PATH"\nfi\n',
  '.bash_logout': '# ~/.bash_logout: ログアウトしたときに読まれる\n',
};

const SYSTEM_USERS: User[] = [
  { name: 'root', uid: 0, gid: 0, gecos: 'root', home: '/root', shell: '/bin/bash' },
  { name: 'daemon', uid: 1, gid: 1, gecos: 'daemon', home: '/usr/sbin', shell: '/usr/sbin/nologin' },
  { name: 'bin', uid: 2, gid: 2, gecos: 'bin', home: '/bin', shell: '/usr/sbin/nologin' },
  { name: 'sys', uid: 3, gid: 3, gecos: 'sys', home: '/dev', shell: '/usr/sbin/nologin' },
  { name: 'www-data', uid: 33, gid: 33, gecos: 'www-data', home: '/var/www', shell: '/usr/sbin/nologin' },
  { name: 'nobody', uid: 65534, gid: 65534, gecos: 'nobody', home: '/nonexistent', shell: '/usr/sbin/nologin' },
  { name: 'syslog', uid: 102, gid: 102, gecos: '', home: '/nonexistent', shell: '/usr/sbin/nologin' },
  { name: 'sshd', uid: 104, gid: 65534, gecos: '', home: '/run/sshd', shell: '/usr/sbin/nologin' },
  { name: 'systemd-resolve', uid: 991, gid: 991, gecos: 'systemd Resolver', home: '/', shell: '/usr/sbin/nologin' },
];

const SYSTEM_GROUPS: Group[] = [
  { name: 'root', gid: 0, members: [] },
  { name: 'daemon', gid: 1, members: [] },
  { name: 'bin', gid: 2, members: [] },
  { name: 'sys', gid: 3, members: [] },
  { name: 'adm', gid: 4, members: ['syslog'] },
  { name: 'sudo', gid: 27, members: [] },
  { name: 'www-data', gid: 33, members: [] },
  { name: 'shadow', gid: 42, members: [] },
  { name: 'users', gid: 100, members: [] },
  { name: 'syslog', gid: 102, members: [] },
  { name: 'crontab', gid: 105, members: [] },
  { name: 'systemd-resolve', gid: 991, members: [] },
  { name: 'nogroup', gid: 65534, members: [] },
];

/* 教材のユーザー（既定は node）。Ubuntu の最初のユーザーと同じく sudo と adm に入っている。
   RHEL 系では sudo の代わりに wheel に入る */
export function systemFiles(user: string, hostname: string, extra: ExtraUser[], distro: Distro = 'ubuntu'): Record<string, string> {
  const users = SYSTEM_USERS.map((u) => ({ ...u }));
  const groups = SYSTEM_GROUPS.map((g) => ({ ...g, members: [...g.members] }));
  /* 時刻合わせのデーモンのユーザー（Ubuntu は systemd-timesyncd、RHEL 系は chronyd） */
  const [tsName, tsId, tsGecos] = distro === 'rhel' ? ['chrony', 994, 'chrony system user'] : ['systemd-timesync', 992, 'systemd Time Synchronization'];
  users.splice(users.length, 0, { name: tsName, uid: tsId, gid: tsId, gecos: tsGecos, home: distro === 'rhel' ? '/var/lib/chrony' : '/', shell: '/usr/sbin/nologin' });
  groups.splice(groups.length - 1, 0, { name: tsName, gid: tsId, members: [] });
  if (distro === 'rhel') groups.push({ name: 'wheel', gid: 10, members: [] });
  const admin = distro === 'rhel' ? ['wheel'] : ['adm', 'sudo', 'users'];
  /* extra にログインする人自身（node）を書くと、既定のグループに足される（users: [{ name: 'node', groups: ['dev'] }]） */
  const self = extra.find((u) => u.name === user)?.groups ?? [];
  const people = [{ name: user, groups: [...admin, ...self] }, ...extra.filter((u) => u.name !== user)].filter((u) => u.name !== 'root');
  people.forEach((p, i) => {
    const id = 1000 + i;
    users.push({ name: p.name, uid: id, gid: id, gecos: '', home: `/home/${p.name}`, shell: '/bin/bash' });
    groups.push({ name: p.name, gid: id, members: [] });
  });
  /* 無いグループ（dev など）は、groupadd したのと同じく、あとの番号で作る */
  for (const p of people) {
    for (const g of p.groups ?? []) {
      let group = groups.find((x) => x.name === g);
      if (!group) groups.push(group = { name: g, gid: 1000 + people.length + groups.filter((x) => x.gid >= 1000 + people.length && x.gid < 60000).length, members: [] });
      group.members.push(p.name);
    }
  }

  const files: Record<string, string> = {
    '/etc/passwd': formatPasswd(users),
    '/etc/group': formatGroup(groups),
    /* Ubuntu の root にはパスワードが無い（su - では入れず、sudo を使う）。RHEL 系の root にはある */
    '/etc/shadow': users.map((u) => `${u.name}:${(u.uid >= 1000 && u.uid !== 65534) || (u.uid === 0 && distro === 'rhel') ? '$y$j9T$lab$Z2VuZXJhdGVk' : '*'}:20361:0:99999:7:::`).join('\n') + '\n',
    '/etc/hostname': hostname + '\n',
    /* useradd・passwd が使う決まり（抜き出し）。UID の範囲、パスワードの期限、ホームを作るか */
    '/etc/login.defs': '#\n# /etc/login.defs - Configuration control definitions for the login package.\n#\n# Password aging controls:\n#\n#\tPASS_MAX_DAYS\tMaximum number of days a password may be used.\n#\tPASS_MIN_DAYS\tMinimum number of days allowed between password changes.\n#\tPASS_WARN_AGE\tNumber of days warning given before a password expires.\n#\nPASS_MAX_DAYS\t99999\nPASS_MIN_DAYS\t0\nPASS_WARN_AGE\t7\n\n#\n# Min/max values for automatic uid selection in useradd(8)\n#\nUID_MIN\t\t\t 1000\nUID_MAX\t\t\t60000\nSYS_UID_MIN\t\t  100\nSYS_UID_MAX\t\t  999\nGID_MIN\t\t\t 1000\nGID_MAX\t\t\t60000\n\n# The permission mask is initialized to this value.\nUMASK\t\t022\n\n# If defined, this command is run when removing a user.\n#USERDEL_CMD\t/usr/sbin/userdel_local\n\n# Enable "syslog" logging of su activity - in addition to sulog file logging.\nSYSLOG_SU_ENAB\t\tyes\n\n# This enables userdel to remove user groups if no members exist.\nUSERGROUPS_ENAB yes\n\nENCRYPT_METHOD YESCRYPT\n',
    '/etc/default/useradd': '# Default values for useradd(8)\n#\n# The SHELL variable specifies the default login shell on your\n# system.\n# Similar to DSHELL in adduser. However, we use "sh" here because\n# useradd is a low level utility and should be as general\n# as possible\nSHELL=/bin/sh\n#\n# The default group for users\n# 100=users on Debian systems\n# Same as USERS_GID in adduser\n# This argument is used when the -n flag is specified.\n# The default behavior (when -n and -g are not specified) is to create a\n# primary user group with the same name as the user being added to the\n# system.\n# GROUP=100\n#\n# The default home directory. Same as DHOME for adduser\n# HOME=/home\n#\n# The number of days after a password expires until the account\n# is permanently disabled\n# INACTIVE=-1\n#\n# The default expire date\n# EXPIRE=\n#\n# The SKEL variable specifies the directory containing "skeletal" user\n# files; in other words, files such as a sample .profile that will be\n# copied to the new user\'s home directory when it is created.\n# SKEL=/etc/skel\n',
    '/etc/hosts': `127.0.0.1 localhost\n127.0.1.1 ${hostname}\n\n::1     ip6-localhost ip6-loopback\n`,
    '/etc/os-release': distro === 'rhel'
      ? 'NAME="Rocky Linux"\nVERSION="9.4 (Blue Onyx)"\nID="rocky"\nID_LIKE="rhel centos fedora"\nVERSION_ID="9.4"\nPRETTY_NAME="Rocky Linux 9.4 (Blue Onyx)"\n'
      : 'PRETTY_NAME="Ubuntu 24.04.1 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nVERSION="24.04.1 LTS (Noble Numbat)"\nID=ubuntu\nID_LIKE=debian\n',
    '/etc/sudoers': distro === 'rhel'
      ? '## Allow root to run any commands anywhere\nroot\tALL=(ALL) \tALL\n\n## Allows people in group wheel to run all commands\n%wheel\tALL=(ALL)\tALL\n'
      : '#\n# This file MUST be edited with the \'visudo\' command as root.\n#\nDefaults\tenv_reset\nDefaults\tsecure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\n\n'
        + '# User privilege specification\nroot\tALL=(ALL:ALL) ALL\n\n# Allow members of group sudo to execute any command\n%sudo\tALL=(ALL:ALL) ALL\n',
    '/etc/shells': '/bin/sh\n/bin/bash\n/usr/bin/bash\n',
    '/etc/environment': 'PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\n',
    /* Lifo は起動時にこれを読む。Ubuntu では PATH は /etc/environment から来るが、ここで同じ値にしておく */
    '/etc/profile': '# /etc/profile: system-wide .profile file for the Bourne shell (sh(1))\n# and Bourne compatible shells (bash(1), ksh(1), ash(1), ...).\n# ログインしたときに、すべてのユーザーについて読まれる\n\nexport PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\n\nif [ -f /etc/bash.bashrc ]; then\n  . /etc/bash.bashrc\nfi\n\nif [ -d /etc/profile.d ]; then\n  for i in /etc/profile.d/*.sh; do\n    if [ -r $i ]; then\n      . $i\n    fi\n  done\n  unset i\nfi\n',
    '/etc/bash.bashrc': '# System-wide .bashrc file for interactive bash(1) shells.\n# すべてのユーザーの対話シェルで読まれる（ユーザーごとの ~/.bashrc より先に）\n',
    '/etc/profile.d/01-locale-fix.sh': '# Make sure the locale variables are set to valid values.\n# ロケールの設定が正しいか確かめる（中身は省略）\n',
    '/etc/profile.d/bash_completion.sh': '# Check for interactive bash and that we haven\'t already been sourced.\n# Tab で補完するしかけを読み込む（中身は省略）\n',
    '/root/.bashrc': SKEL['.bashrc'],
  };
  for (const [name, body] of Object.entries(SKEL)) {
    files[`/etc/skel/${name}`] = body;
    for (const p of people) files[`/home/${p.name}/${name}`] = body;
  }
  return files;
}

/* SUID が付いている（誰が実行しても root として動く）コマンド */
export const SETUID = ['passwd', 'sudo', 'su', 'chsh', 'newgrp', 'gpasswd', 'mount', 'umount'];

/* 起動時、ファイルの持ち主とモードの既定値。home の中はその人のもの、それ以外は root のもの */
export function defaultMeta(abs: string, type: 'file' | 'directory', users: User[], groupOf: (gid: number) => string) {
  const home = /^\/home\/([^/]+)/.exec(abs);
  const owner = home && users.find((u) => u.name === home[1]);
  if (owner) {
    return { owner: owner.name, group: groupOf(owner.gid), mode: abs === `/home/${owner.name}` ? 0o750 : undefined };
  }
  const special: Record<string, { group?: string; mode: number }> = {
    '/root': { mode: 0o700 },
    '/tmp': { mode: 0o1777 },
    '/var/tmp': { mode: 0o1777 },
    '/etc/shadow': { group: 'shadow', mode: 0o640 },
    '/etc/sudoers': { mode: 0o440 },
  };
  const s = special[abs];
  if (s) return { owner: 'root', group: s.group ?? 'root', mode: s.mode };
  if (type === 'file' && /^\/usr\/s?bin\//.test(abs)) {
    return { owner: 'root', group: 'root', mode: SETUID.includes(abs.slice(abs.lastIndexOf('/') + 1)) ? 0o4755 : 0o755 };
  }
  return { owner: 'root', group: 'root' };
}
