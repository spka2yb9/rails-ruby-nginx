/* パッケージとサービスの定義（データだけ）
   ------------------------------------------------------------------
   インストールすると files / links が VFS に置かれ、commands が使えるようになり、
   services のユニットファイルが置かれる（Ubuntu は入れた直後に起動して有効にする）。 */
import type { Distro } from './sys';
import { ALIASES, MAIN_CF } from './commands/mail';

export interface ServiceDef {
  unit: string;
  description: string;
  exec: string;
  docs?: string;
  procs: Array<{ user: string; command: string; cpu?: number; mem?: number; rss?: number; hup?: 'reload' }>;
  ports?: Array<{ proto: 'tcp' | 'udp'; addr: string; port: number }>;
  sockets?: string[];            // 待ち受ける UNIX ソケット（/run/puma/puma.sock など）
  started?: string[];            // 起動したときにサービス自身がジャーナルへ書く行
  check?: 'nginx';               // 起動前に設定ファイルを検査する（nginx -t と同じ）
  /* 動いている間だけ置くロックファイル。止める（TERM）と後片付けして消すが、kill -9 だと残り、次の起動が失敗する */
  lock?: string;
  stopped?: string[];            // TERM で止まるときにサービス自身がジャーナルへ書く行（kill -9 では書けない）
  /* ---- 実践運用コースのサービス（自作アプリ・ミドルウェア） ---- */
  user?: string;                 // User=（unit ファイルに書く）
  envFile?: string;              // EnvironmentFile=
  extra?: string;                // [Service] に足す行（LimitNOFILE= など）
  restart?: 'always' | 'on-failure' | 'no';
  vendor?: boolean;              // パッケージのユニット（/usr/lib/systemd/system に置く）。書かなければ管理者が置いたもの（/etc/systemd/system）
  /* 起動する前に設定を確かめる。だめならサービスが書くエラーの行（起動に失敗する） */
  preflight?: (rt: import('./runtime').LinuxRuntime) => string[] | null;
  /* 起動したあと（メインの PID が決まったあと）。開いたファイルなどを持たせる */
  onStart?: (rt: import('./runtime').LinuxRuntime, pid: number) => void;
  /* Type=oneshot（動いて終わる）。run の戻り値が終了コード（0 で成功。行はサービス自身が rt.log で書く）。remain: RemainAfterExit=yes */
  oneshot?: { run?: (rt: import('./runtime').LinuxRuntime, pid: number) => number; remain?: boolean };
  /* このサービスを動かす <unit>.timer。next: その時刻のあとで、次に動く時刻（OnCalendar・RandomizedDelaySec を決める側が計算する） */
  timer?: { description: string; next: (after: number) => number };
}

export interface Pkg {
  name: string;
  version: string;
  summary: string;
  kb: number;
  files?: Record<string, string>;
  links?: Record<string, string>;
  commands?: string[];
  services?: ServiceDef[];
  config?: string[];             // purge で消える設定ファイルのディレクトリ
  upgrade?: string;              // apt update / dnf check-update で見つかる新しい版
}

const NGINX_CONF = `user www-data;
worker_processes auto;
pid /run/nginx.pid;

events {
	worker_connections 768;
}

http {
	sendfile on;
	default_type application/octet-stream;

	access_log /var/log/nginx/access.log;
	error_log /var/log/nginx/error.log;

	include /etc/nginx/sites-enabled/*;
}
`;

const NGINX_SITE = `server {
	listen 80 default_server;
	listen [::]:80 default_server;

	root /var/www/html;
	index index.html index.nginx-debian.html;

	server_name _;

	location / {
		try_files $uri $uri/ =404;
	}
}
`;

const page = (title: string, body: string) =>
  `<!DOCTYPE html>\n<html>\n<head>\n<title>${title}</title>\n</head>\n<body>\n<h1>${title}</h1>\n<p>${body}</p>\n</body>\n</html>\n`;

const nginxService = (user: string): ServiceDef => ({
  unit: 'nginx', description: 'A high performance web server and a reverse proxy server', exec: '/usr/sbin/nginx -g \'daemon on; master_process on;\'',
  docs: 'man:nginx(8)', check: 'nginx',
  procs: [
    { user: 'root', command: 'nginx: master process /usr/sbin/nginx -g daemon on; master_process on;', rss: 1720, hup: 'reload' },
    { user, command: 'nginx: worker process', rss: 5480 },
    { user, command: 'nginx: worker process', rss: 5480 },
  ],
  ports: [{ proto: 'tcp', addr: '0.0.0.0', port: 80 }, { proto: 'tcp', addr: '[::]', port: 80 }],
});

const unix = (name: string, version: string, summary: string, kb: number) => ({ name, version, summary, kb });

export const CATALOG: Record<Distro, { base: Pkg[]; extra: Pkg[] }> = {
  ubuntu: {
    base: [
      unix('bash', '5.2.21-2ubuntu4', 'GNU Bourne Again SHell', 1864),
      unix('coreutils', '9.4-3ubuntu6', 'GNU core utilities', 7196),
      { ...unix('cron', '3.0pl1-184ubuntu2', 'process scheduling daemon', 226), services: [{
        unit: 'cron', description: 'Regular background program processing daemon', exec: '/usr/sbin/cron -f -P', docs: 'man:cron(8)',
        procs: [{ user: 'root', command: '/usr/sbin/cron -f -P', rss: 2700 }], started: ['(CRON) INFO (pidfile fd = 3)', '(CRON) INFO (Running @reboot jobs)'],
      }] },
      { ...unix('curl', '8.5.0-2ubuntu10.4', 'command line tool for transferring data with URL syntax', 526), upgrade: '8.5.0-2ubuntu10.6' },
      unix('iproute2', '6.1.0-1ubuntu6', 'networking and traffic control tools', 3496),
      unix('iputils-ping', '3:20240117-1build1', 'Tools to test the reachability of network hosts', 118),
      unix('bind9-dnsutils', '1:9.18.28-0ubuntu0.24.04.1', 'Clients provided with BIND 9', 606),
      unix('less', '590-2ubuntu2.1', 'pager program similar to more', 340),
      { ...unix('openssh-server', '1:9.6p1-3ubuntu13.5', 'secure shell (SSH) server, for secure access from remote machines', 2031), upgrade: '1:9.6p1-3ubuntu13.8', services: [{
        unit: 'ssh', description: 'OpenBSD Secure Shell server', exec: '/usr/sbin/sshd -D', docs: 'man:sshd(8) man:sshd_config(5)',
        procs: [{ user: 'root', command: 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', rss: 8948, hup: 'reload' }],
        ports: [{ proto: 'tcp', addr: '0.0.0.0', port: 22 }, { proto: 'tcp', addr: '[::]', port: 22 }],
        started: ['Server listening on 0.0.0.0 port 22.', 'Server listening on :: port 22.'],
      }] },
      unix('passwd', '1:4.13+dfsg1-4ubuntu3', 'change and administer password and group data', 2795),
      unix('procps', '2:4.0.4-4ubuntu3', '/proc file system utilities', 1581),
      { ...unix('rsyslog', '8.2312.0-3ubuntu9', 'reliable system and kernel logging daemon', 1764), services: [{
        unit: 'rsyslog', description: 'System Logging Service', exec: '/usr/sbin/rsyslogd -n -iNONE', docs: 'man:rsyslogd(8)',
        procs: [{ user: 'syslog', command: '/usr/sbin/rsyslogd -n -iNONE', rss: 6200, hup: 'reload' }],
      }] },
      { ...unix('sudo', '1.9.15p5-3ubuntu5', 'Provide limited super user privileges to specific users', 3696), upgrade: '1.9.15p5-3ubuntu5.24.04.1' },
      { ...unix('systemd', '255.4-1ubuntu8.4', 'system and service manager', 16464), services: [{
        unit: 'systemd-resolved', description: 'Network Name Resolution', exec: '/usr/lib/systemd/systemd-resolved', docs: 'man:systemd-resolved.service(8)',
        procs: [{ user: 'systemd-resolve', command: '/usr/lib/systemd/systemd-resolved', rss: 12800 }],
        ports: [{ proto: 'udp', addr: '127.0.0.53', port: 53 }, { proto: 'tcp', addr: '127.0.0.53', port: 53 }],
      }] },
      { ...unix('systemd-timesyncd', '255.4-1ubuntu8.4', 'minimalistic service to synchronize local time with NTP servers', 210),
        config: ['/etc/systemd/timesyncd.conf.d'],
        files: { '/etc/systemd/timesyncd.conf': '#  This file is part of systemd.\n#\n# See timesyncd.conf(5) for details.\n\n[Time]\n#NTP=\n#FallbackNTP=ntp.ubuntu.com\n#RootDistanceMaxSec=5\n#PollIntervalMinSec=32\n#PollIntervalMaxSec=2048\n' },
        services: [{
          unit: 'systemd-timesyncd', description: 'Network Time Synchronization', exec: '/usr/lib/systemd/systemd-timesyncd', docs: 'man:systemd-timesyncd.service(8)',
          procs: [{ user: 'systemd-timesync', command: '/usr/lib/systemd/systemd-timesyncd', rss: 7200 }],
          /* 起動したときの「Contacted time server …」は、設定（NTP=）を読んで systemd.ts の timeSyncStarted が書く */
        }] },
      unix('tar', '1.35+dfsg-3build1', 'GNU version of the tar archiving utility', 2988),
      unix('vim-tiny', '2:9.1.0016-1ubuntu7.3', 'Vi IMproved - enhanced vi editor - compact version', 1717),
    ],
    extra: [
      {
        ...unix('nginx', '1.24.0-2ubuntu7.1', 'small, powerful, scalable web/proxy server', 1419),
        commands: ['nginx'], config: ['/etc/nginx'],
        files: {
          '/etc/nginx/nginx.conf': NGINX_CONF,
          '/etc/nginx/sites-available/default': NGINX_SITE,
          '/var/www/html/index.nginx-debian.html': page('Welcome to nginx!', 'If you see this page, the nginx web server is successfully installed and working.'),
          '/var/log/nginx/access.log': '', '/var/log/nginx/error.log': '',
        },
        links: { '/etc/nginx/sites-enabled/default': '/etc/nginx/sites-available/default' },
        services: [nginxService('www-data')],
      },
      {
        ...unix('apache2', '2.4.58-1ubuntu8.4', 'Apache HTTP Server', 465),
        commands: ['apache2ctl'], config: ['/etc/apache2'],
        files: {
          '/etc/apache2/apache2.conf': '# Apache2 の設定\nIncludeOptional sites-enabled/*.conf\nInclude ports.conf\n',
          '/etc/apache2/ports.conf': 'Listen 80\n',
          '/var/www/html/index.html': page('Apache2 Ubuntu Default Page: It works', 'This is the default welcome page used to test the correct operation of the Apache2 server.'),
        },
        services: [{
          unit: 'apache2', description: 'The Apache HTTP Server', exec: '/usr/sbin/apachectl start', docs: 'https://httpd.apache.org/docs/2.4/',
          procs: [{ user: 'root', command: '/usr/sbin/apache2 -k start', rss: 5100, hup: 'reload' }, { user: 'www-data', command: '/usr/sbin/apache2 -k start', rss: 4300 }],
          ports: [{ proto: 'tcp', addr: '*', port: 80 }],
        }],
      },
      { ...unix('tree', '2.1.1-2', 'displays an indented directory tree, in color', 111), commands: ['tree'] },
      { ...unix('sl', '5.02-1', 'Correct you if you type `sl\' by mistake', 58), commands: ['sl'] },
      { ...unix('cowsay', '3.03+dfsg2-8', 'configurable talking cow', 94), commands: ['cowsay'] },
      { ...unix('at', '3.2.5-2.1ubuntu3', 'Delayed job execution and batch processing', 154), commands: ['at', 'atq', 'atrm'], files: { '/etc/at.deny': 'alias\nbackup\nbin\ndaemon\nftp\ngames\ngnats\nguest\nirc\nlp\nmail\nman\nnobody\noperator\nproxy\nqmaild\nqmaill\nqmailp\nqmailq\nqmailr\nqmails\nsync\nsys\nwww-data\n' }, services: [{
        unit: 'atd', description: 'Deferred execution scheduler', exec: '/usr/sbin/atd -f', docs: 'man:atd(8)', procs: [{ user: 'daemon', command: '/usr/sbin/atd -f', rss: 2300 }],
      }] },
      { ...unix('htop', '3.3.0-4build1', 'interactive processes viewer', 434), commands: ['htop'] },
      { ...unix('git', '1:2.43.0-1ubuntu7.1', 'fast, scalable, distributed revision control system', 22604), commands: ['git'] },
      { ...unix('net-tools', '2.10-0.1ubuntu4', 'NET-3 networking toolkit', 800), commands: ['ifconfig', 'netstat', 'route'] },
      { ...unix('nmap', '7.94+git20230807.3be01efb1+dfsg-3build2', 'The Network Mapper', 4585), commands: ['nmap'] },
      { ...unix('traceroute', '1:2.1.5-1', 'Traces the route taken by packets over an IPv4/IPv6 network', 158), commands: ['traceroute'] },
      { ...unix('x11-apps', '7.7+11build3', 'X applications', 2468), commands: ['xeyes', 'xclock', 'xlogo'] },
      { ...unix('postfix', '3.8.6-1build2', 'High-performance mail transport agent', 4228), commands: ['sendmail', 'mailq', 'newaliases', 'postalias', 'postqueue', 'postsuper', 'postconf'], config: ['/etc/postfix'],
        files: { '/etc/postfix/main.cf': MAIN_CF, '/etc/aliases': ALIASES, '/etc/aliases.db': 'hash database of /etc/aliases (1 entries)\n', '/etc/mailname': 'lab\n' },
        services: [{ unit: 'postfix', description: 'Postfix Mail Transport Agent', exec: '/usr/lib/postfix/sbin/master -w', docs: 'man:master(8) man:postfix(1)',
          procs: [{ user: 'root', command: '/usr/lib/postfix/sbin/master -w', rss: 4600 }, { user: 'postfix', command: 'qmgr -l -t unix -u', rss: 7300 }, { user: 'postfix', command: 'pickup -l -t unix -u -c', rss: 7200 }],
          ports: [{ proto: 'tcp', addr: '127.0.0.1', port: 25 }, { proto: 'tcp', addr: '[::1]', port: 25 }] }] },
      { ...unix('mailutils', '1:3.17-1.1build3', 'GNU mailutils utilities for handling mail', 1860), commands: ['mail', 'mailx'] },
      { ...unix('cups', '2.4.7-1.2ubuntu7.3', 'Common UNIX Printing System(tm) - PPD/driver support, web interface', 1422), commands: ['lp', 'lpr', 'lpq', 'lprm', 'cancel', 'lpstat', 'lpadmin', 'cupsenable', 'cupsdisable', 'cupsaccept', 'cupsreject', 'lpinfo'], config: ['/etc/cups'],
        services: [{ unit: 'cups', description: 'CUPS Scheduler', exec: '/usr/sbin/cupsd -l', docs: 'man:cupsd(8)', procs: [{ user: 'root', command: '/usr/sbin/cupsd -l', rss: 13600 }], ports: [{ proto: 'tcp', addr: '127.0.0.1', port: 631 }, { proto: 'tcp', addr: '[::1]', port: 631 }] }] },
      { ...unix('plocate', '1.1.19-2ubuntu2', 'much faster locate', 412), commands: ['locate', 'plocate', 'updatedb'],
        files: { '/etc/updatedb.conf': 'PRUNE_BIND_MOUNTS="yes"\n# PRUNENAMES=".git .bzr .hg .svn"\nPRUNEPATHS="/tmp /var/spool /media /var/lib/os-prober /var/lib/ceph /home/.ecryptfs /var/lib/schroot"\nPRUNEFS="NFS afs autofs binfmt_misc ceph cgroup cgroup2 cifs coda configfs debugfs devpts devtmpfs fusectl hugetlbfs iso9660 mqueue nfs nfs4 proc pstore securityfs smbfs sysfs tmpfs tracefs udev udf usbfs"\n' } },
      /* 番外編「kill -9 は最後の手段」の、架空のデータベース（博士のプリン在庫） */
      {
        ...unix('pudding-db', '1.0.3-1', 'pudding inventory database (fictional)', 42),
        files: { '/etc/pudding-db.conf': '# 博士のプリン在庫データベース\ndata=/var/lib/pudding/pudding.db\nlock=/var/lib/pudding/pudding.lock\n', '/var/lib/pudding/pudding.db': 'プリン 3\n' },
        services: [{
          unit: 'pudding-db', description: 'Pudding inventory database', exec: '/usr/sbin/pudding-db --config /etc/pudding-db.conf',
          procs: [{ user: 'root', command: '/usr/sbin/pudding-db --config /etc/pudding-db.conf', rss: 3100 }],
          lock: '/var/lib/pudding/pudding.lock',
          started: ['Loaded /var/lib/pudding/pudding.db: 3 puddings.', 'Ready.'],
          stopped: ['Received SIGTERM. Writing /var/lib/pudding/pudding.db ...', 'Removed lock file. Bye.'],
        }],
      },
    ],
  },
  rhel: {
    base: [
      unix('bash', '5.1.8-9.el9', 'The GNU Bourne Again shell', 7738),
      unix('coreutils', '8.32-36.el9', 'A set of basic GNU tools commonly used in shell scripts', 5976),
      { ...unix('cronie', '1.5.7-11.el9', 'Cron daemon for executing programs at set times', 290), services: [{
        unit: 'crond', description: 'Command Scheduler', exec: '/usr/sbin/crond -n', procs: [{ user: 'root', command: '/usr/sbin/crond -n', rss: 3400 }],
      }] },
      { ...unix('curl', '7.76.1-31.el9', 'A utility for getting files from remote servers (FTP, HTTP, and others)', 698), upgrade: '7.76.1-31.el9_4.1' },
      unix('iproute', '6.2.0-6.el9_4', 'Advanced IP routing and network device configuration tools', 2317),
      unix('less', '590-4.el9_4', 'A text file browser similar to more, but better', 368),
      { ...unix('openssh-server', '8.7p1-43.el9', 'An open source SSH server daemon', 1109), upgrade: '8.7p1-43.el9_4.3', services: [{
        unit: 'sshd', description: 'OpenSSH server daemon', exec: '/usr/sbin/sshd -D $OPTIONS', docs: 'man:sshd(8) man:sshd_config(5)',
        procs: [{ user: 'root', command: 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', rss: 8900, hup: 'reload' }],
        ports: [{ proto: 'tcp', addr: '0.0.0.0', port: 22 }, { proto: 'tcp', addr: '[::]', port: 22 }],
        started: ['Server listening on 0.0.0.0 port 22.', 'Server listening on :: port 22.'],
      }] },
      unix('passwd', '0.80-12.el9', 'An utility for setting or changing passwords using PAM', 435),
      unix('procps-ng', '3.3.17-14.el9', 'System and process monitoring utilities', 993),
      { ...unix('rsyslog', '8.2310.0-4.el9', 'Enhanced system logging and kernel message trapping daemon', 2560), services: [{
        unit: 'rsyslog', description: 'System Logging Service', exec: '/usr/sbin/rsyslogd -n', procs: [{ user: 'root', command: '/usr/sbin/rsyslogd -n', rss: 6100, hup: 'reload' }],
      }] },
      { ...unix('sudo', '1.9.5p2-10.el9_3', 'Allows restricted root access for specified users', 4934), upgrade: '1.9.5p2-10.el9_4.2' },
      unix('systemd', '252-32.el9_4', 'System and Service Manager', 14124),
      { ...unix('chrony', '4.5-1.el9', 'An NTP client/server', 663), commands: ['chronyc'], config: ['/etc/chrony.d'],
        files: { '/etc/chrony.conf': '# Use public servers from the pool.ntp.org project.\n# Please consider joining the pool (https://www.pool.ntp.org/join.html).\npool 2.rocky.pool.ntp.org iburst\n\n# Record the rate at which the system clock gains/losses time.\ndriftfile /var/lib/chrony/drift\n\n# Allow the system clock to be stepped in the first three updates\n# if its offset is larger than 1 second.\nmakestep 1.0 3\n\n# Enable kernel synchronization of the real-time clock (RTC).\nrtcsync\n\n# Specify directory for log files.\nlogdir /var/log/chrony\n' },
        services: [{
          unit: 'chronyd', description: 'NTP client/server', exec: '/usr/sbin/chronyd $OPTIONS', docs: 'man:chronyd(8) man:chrony.conf(5)',
          procs: [{ user: 'chrony', command: '/usr/sbin/chronyd -F 2', rss: 4100 }],   // 「Selected source …」は timeSyncStarted が書く
        }] },
      unix('tar', '1.34-6.el9_4', 'GNU file archiving program', 3055),
      unix('vim-minimal', '8.2.2637-20.el9_1', 'A minimal version of the VIM editor', 1488),
    ],
    extra: [
      {
        ...unix('nginx', '1:1.20.1-16.el9_4.1', 'A high performance web server and reverse proxy server', 142),
        commands: ['nginx'], config: ['/etc/nginx'],
        files: {
          '/etc/nginx/nginx.conf': NGINX_CONF.replace('user www-data;', 'user nginx;').replace('include /etc/nginx/sites-enabled/*;', 'include /etc/nginx/conf.d/*.conf;'),
          '/etc/nginx/conf.d/default.conf': NGINX_SITE.replace('/var/www/html', '/usr/share/nginx/html').replace('index.html index.nginx-debian.html', 'index.html'),
          '/usr/share/nginx/html/index.html': page('Welcome to nginx on Rocky Linux!', 'This page is used to test the proper operation of the nginx HTTP server after it has been installed.'),
          '/var/log/nginx/access.log': '', '/var/log/nginx/error.log': '',
        },
        services: [nginxService('nginx')],
      },
      {
        ...unix('httpd', '2.4.62-1.el9', 'Apache HTTP Server', 62),
        commands: ['httpd', 'apachectl'], config: ['/etc/httpd'],
        files: {
          '/etc/httpd/conf/httpd.conf': '# Apache HTTP Server の設定\nListen 80\nDocumentRoot "/var/www/html"\n',
          '/usr/share/httpd/noindex/index.html': page('HTTP Server Test Page', 'This page is used to test the proper operation of an HTTP server after it has been installed on a Rocky Linux system.'),
        },
        services: [{
          unit: 'httpd', description: 'The Apache HTTP Server', exec: '/usr/sbin/httpd $OPTIONS -DFOREGROUND', docs: 'man:httpd.service(8)',
          procs: [{ user: 'root', command: '/usr/sbin/httpd -DFOREGROUND', rss: 11400, hup: 'reload' }, { user: 'apache', command: '/usr/sbin/httpd -DFOREGROUND', rss: 7200 }],
          ports: [{ proto: 'tcp', addr: '*', port: 80 }],
        }],
      },
      { ...unix('tree', '1.8.0-10.el9', 'File system tree viewer', 113), commands: ['tree'] },
      { ...unix('at', '3.1.23-11.el9', 'Job spooling tools', 131), commands: ['at', 'atq', 'atrm'], services: [{
        unit: 'atd', description: 'Deferred execution scheduler', exec: '/usr/sbin/atd -f $OPTS', docs: 'man:atd(8)', procs: [{ user: 'root', command: '/usr/sbin/atd -f', rss: 2300 }],
      }] },
      { ...unix('git', '2.43.5-1.el9_4', 'Fast Version Control System', 81), commands: ['git'] },
      { ...unix('net-tools', '2.0-0.64.20160912git.el9', 'Basic networking tools', 942), commands: ['ifconfig', 'netstat', 'route'] },
      { ...unix('nmap', '3:7.92-1.el9', 'Network exploration tool and security scanner', 6053), commands: ['nmap'] },
      { ...unix('traceroute', '3:2.1.1-1.el9', 'Traces the route taken by packets over an IPv4/IPv6 network', 150), commands: ['traceroute'] },
    ],
  },
};

/* nginx -t と同じ検査。セミコロンの付け忘れと、波かっこの数の食い違いだけを見る（1行に書いた if (…) { return 404; } も読む） */
export function checkNginx(text: string, path: string): string | null {
  let depth = 0, last = 0;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/#.*/, '').trim();
    if (!line) continue;
    last = i + 1;
    /* 引用符の外の { ; } で区切って、ひとつずつ見る */
    for (const raw of line.match(/(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^"'{};])*(?:[{};]|$)/g) ?? []) {
      const part = raw.trim();
      if (!part) continue;
      if (part.endsWith('{')) { depth++; continue; }
      if (part === '}') {
        if (--depth < 0) return `nginx: [emerg] unexpected "}" in ${path}:${i + 1}`;
        continue;
      }
      if (!part.endsWith(';')) return `nginx: [emerg] directive "${part.split(/\s+/)[0]}" is not terminated by ";" in ${path}:${i + 1}`;
    }
  }
  return depth > 0 ? `nginx: [emerg] unexpected end of file, expecting "}" in ${path}:${last}` : null;
}
