/* メール（第70回）: Postfix（MTA）と mail（MUA）。/var/mail・/etc/aliases と newaliases・~/.forward・mailq
   ------------------------------------------------------------------
   このサーバーの中の人あて（node・root・node@lab）は /var/mail/名前 に届ける。/etc/aliases は newaliases で読み込んだものだけが効く。
   外の相手（@example.com など）は、外へ出られないので送れずにキューに残る（mailq で見える）。
   ponytail: SMTP の会話はしない（25 番で待っているだけ）。届けるのは一瞬で、送った順に届く */
import { now as clockNow } from '../clock';
import type { Command } from '../lifoAdapter';
import type { LinuxRuntime } from '../runtime';
import { formatDate, logTime } from '../sys';
import { fail, out, parse, type Ctx } from './util';

export const MAIN_CF = `# See /usr/share/postfix/main.cf.dist for a commented, more complete version

smtpd_banner = $myhostname ESMTP $mail_name (Ubuntu)
biff = no
append_dot_mydomain = no
readme_directory = no
compatibility_level = 3.6

myhostname = lab
alias_maps = hash:/etc/aliases
alias_database = hash:/etc/aliases
myorigin = /etc/mailname
mydestination = $myhostname, lab, localhost.localdomain, localhost
relayhost =
mynetworks = 127.0.0.0/8 [::ffff:127.0.0.0]/104 [::1]/128
mailbox_size_limit = 0
recipient_delimiter = +
inet_interfaces = loopback-only
inet_protocols = all
`;
export const ALIASES = '# See man 5 aliases for format\npostmaster:    root\n';

const running = (rt: LinuxRuntime) => rt.sys.services.get('postfix')?.active === 'active';
const qid = () => [...crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();

/* /etc/aliases を読む（newaliases のときだけ。書き換えただけでは効かない） */
export function loadAliases(rt: LinuxRuntime): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const raw of (rt.adapter.peek('/etc/aliases') ?? '').split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([^:\s]+)\s*:\s*(.+)$/.exec(line);
    if (m) map[m[1].toLowerCase()] = m[2].split(',').map((x) => x.trim()).filter(Boolean);
  }
  return map;
}

function mailLog(rt: LinuxRuntime, prog: string, msg: string): void {
  const pid = 4000 + (rt.sys.mail.seq++ % 900);
  rt.sys.log(`postfix/${prog}`, msg, { pid, unit: 'postfix@-.service' });
  rt.adapter.put('/var/log/mail.log', (rt.adapter.peek('/var/log/mail.log') ?? '') + `${logTime(clockNow(), rt.sys.timezone)} ${rt.hostname} postfix/${prog}[${pid}]: ${msg}\n`);
  rt.adapter.setMeta('/var/log/mail.log', { owner: 'syslog', group: 'adm', mode: 0o640 });
}

const localDomain = (rt: LinuxRuntime, addr: string) => !addr.includes('@') || ['lab', rt.hostname, 'localhost', 'localhost.localdomain'].includes(addr.split('@')[1].toLowerCase());

interface Msg { from: string; subject: string; body: string; to: string[] }

/* 1通を、それぞれの宛先へ届ける（別名 → ~/.forward → /var/mail） */
function deliver(rt: LinuxRuntime, m: Msg, id = qid()): void {
  const now = clockNow();
  const size = new TextEncoder().encode(m.body).length + 400;
  mailLog(rt, 'pickup', `${id}: uid=${rt.identity()?.uid ?? 0} from=<${m.from}>`);
  mailLog(rt, 'qmgr', `${id}: from=<${m.from}>, size=${size}, nrcpt=${m.to.length} (queue active)`);
  const remote: string[] = [];
  const expand = (addr: string, seen: Set<string>): Array<{ user: string; orig: string }> => {
    if (!localDomain(rt, addr)) { remote.push(addr); return []; }
    const local = addr.split('@')[0].toLowerCase();
    if (seen.has(local)) return [{ user: local, orig: addr }];
    seen.add(local);
    const alias = rt.sys.mail.aliases[local];
    if (alias) return alias.flatMap((a) => expand(a, seen));
    /* ~/.forward: そのユーザーあてを、書いてある宛先へ回す */
    const info = rt.userInfo(local);
    const fwd = info ? rt.adapter.peek(`${info.home}/.forward`) : null;
    if (fwd?.trim()) return fwd.split(/[\s,]+/).filter(Boolean).flatMap((a) => (a.replace(/^\\/, '') === local ? [{ user: local, orig: addr }] : expand(a, seen)));
    return [{ user: local, orig: addr }];
  };
  for (const to of m.to) {
    for (const { user, orig } of expand(to, new Set())) {
      const info = rt.userInfo(user);
      if (!info) {
        mailLog(rt, 'local', `${id}: to=<${user}@${rt.hostname}>, relay=local, delay=0.01, status=bounced (unknown user: "${user}")`);
        if (m.from !== 'MAILER-DAEMON') deliver(rt, { from: 'MAILER-DAEMON', subject: 'Undelivered Mail Returned to Sender', body: `This is the mail system at host ${rt.hostname}.\n\nI'm sorry to have to inform you that your message could not\nbe delivered to one or more recipients.\n\n<${user}@${rt.hostname}> (expanded from <${orig}>): unknown user: "${user}"\n`, to: [m.from.split('@')[0]] });
        continue;
      }
      const box = `/var/mail/${user}`;
      const date = formatDate(now, rt.sys.timezone, '%a, %e %b %Y %T %z (%Z)');
      const text = `From ${m.from}  ${formatDate(now, rt.sys.timezone, '%a %b %e %T %Y')}\nReturn-Path: <${m.from}>\nX-Original-To: ${orig}\nDelivered-To: ${user}@${rt.hostname}\nReceived: by ${rt.hostname} (Postfix, from userid ${rt.identity()?.uid ?? 0})\n\tid ${id}; ${date}\nSubject: ${m.subject}\nTo: ${m.to.join(', ')}\nDate: ${date}\nMessage-Id: <${formatDate(now, 'UTC', '%Y%m%d%H%M%S')}.${id}@${rt.hostname}>\nFrom: ${m.from}\n\n${m.body}${m.body.endsWith('\n') ? '' : '\n'}\n`;
      rt.adapter.put(box, (rt.adapter.peek(box) ?? '') + text);
      rt.adapter.setMeta(box, { owner: user, group: 'mail', mode: 0o660 });
      mailLog(rt, 'local', `${id}: to=<${user}@${rt.hostname}>, orig_to=<${orig}>, relay=local, delay=0.02, delays=0.01/0.01/0/0, dsn=2.0.0, status=sent (delivered to mailbox)`);
    }
  }
  if (remote.length) {
    /* 外へは出られない。キューに残して、あとで送り直す（ずっと送れない） */
    const host = remote[0].split('@')[1];
    const reason = `connect to ${host}[${rt.sys.dns[host] ?? '203.0.113.25'}]:25: Connection timed out`;
    rt.sys.mail.queue.push({ id, from: m.from, to: remote, size, t: now, reason });
    for (const r of remote) mailLog(rt, 'smtp', `${id}: to=<${r}>, relay=none, delay=30, delays=0.01/0.01/30/0, dsn=4.4.1, status=deferred (${reason})`);
  } else mailLog(rt, 'qmgr', `${id}: removed`);
}

/* mbox を1通ずつに分ける */
const split = (text: string) => text.split(/^(?=From \S+ {2})/m).filter((x) => x.startsWith('From '));
const header = (msg: string, name: string) => new RegExp(`^${name}: (.*)$`, 'mi').exec(msg.split('\n\n')[0])?.[1] ?? '';

async function mail(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['s', 'a', 'c', 'b', 'r', 'f']);
  const me = rt.effectiveUser;
  /* 送る: mail -s 件名 宛先。本文は標準入力から */
  if (p.operands.length) {
    const body = ctx.stdin ? (await ctx.stdin.readAll()) ?? '' : null;
    if (body === null) return fail(ctx, '\x1b[2m[学習環境] 本文は、echo "本文" | mail -s 件名 宛先 のようにパイプで渡してください（本物は、本文を打って Ctrl+D で送ります）\x1b[0m');
    const to = [...p.operands, ...(p.values.get('c') ?? '').split(',').filter(Boolean)];
    deliver(rt, { from: `${me}@${rt.hostname}`, subject: p.values.get('s') ?? '', body, to });
    return 0;
  }
  /* 読む */
  const box = p.values.get('f') ? rt.resolvePath(p.values.get('f')!, ctx.cwd) : `/var/mail/${me}`;
  if (p.values.get('f') && rt.access('read', box)) return fail(ctx, `mail: Cannot open mailbox ${box}: Permission denied`, 1);
  const msgs = split(rt.adapter.peek(box) ?? '');
  if (!msgs.length) return fail(ctx, `No mail for ${me}`, 1);
  const line = (m: string, i: number, cur: boolean) => {
    const lines = m.split('\n').length;
    const from = (header(m, 'From') || m.split(' ')[1]).replace(/^.*<([^>]+)>.*$/, '$1');
    const date = /^From \S+ {2}(\w{3} \w{3} [ \d]\d \d\d:\d\d)/.exec(m)?.[1] ?? '';
    return `${cur ? '>' : ' '}N ${String(i + 1).padStart(3)} ${from.slice(0, 18).padEnd(18)} ${date.slice(4)}  ${`${lines}/${new TextEncoder().encode(m).length}`.padEnd(8)} ${header(m, 'Subject')}`;
  };
  const list = `"${box}": ${msgs.length} message${msgs.length > 1 ? 's' : ''} ${msgs.length} new\n${msgs.map((m, i) => line(m, i, i === 0)).join('\n')}\n`;
  if (p.flags.has('H')) return out(ctx, msgs.map((m, i) => line(m, i, i === 0)).join('\n') + '\n'), 0;
  if (p.flags.has('p')) return out(ctx, msgs.join('')), 0;
  out(ctx, list);
  if (!rt.isInteractive()) return 0;
  /* ? のあとに番号で読む、d 番号で消す、q で終わる */
  let kept = [...msgs];
  for (;;) {
    const cmd = (await rt.readLine(ctx, '? ', true))?.trim();
    if (cmd === undefined || cmd === null || cmd === 'q' || cmd === 'x') break;
    const del = /^d\s*(\d+)?$/.exec(cmd);
    if (del) { const n = Number(del[1] ?? 1) - 1; if (kept[n]) kept = kept.filter((_, i) => i !== n); continue; }
    const n = /^\d+$/.test(cmd) ? Number(cmd) - 1 : cmd === '' || cmd === 'p' ? 0 : -1;
    if (kept[n]) out(ctx, `Message ${n + 1}:\n${kept[n].replace(/^From .*\n/, '')}`);
    else if (cmd === 'h') out(ctx, kept.map((m, i) => line(m, i, i === 0)).join('\n') + '\n');
    else out(ctx, cmd === '?' ? 'd 番号: 消す / 番号: 読む / h: 一覧 / q: 終わる\n' : `Unknown command: ${cmd}\n`);
  }
  if (kept.length !== msgs.length) rt.adapter.put(box, kept.join(''));
  out(ctx, `Held ${kept.length} message${kept.length === 1 ? '' : 's'} in ${box}\n`);
  return 0;
}

function mailq(rt: LinuxRuntime, ctx: Ctx): number {
  if (!running(rt)) return fail(ctx, 'postqueue: fatal: Queue report unavailable - mail system is down', 69);
  const q = rt.sys.mail.queue;
  if (!q.length) return out(ctx, 'Mail queue is empty\n'), 0;
  const rows = q.map((m) => `${m.id.padEnd(12)}  ${String(m.size).padStart(6)} ${formatDate(m.t, rt.sys.timezone, '%a %b %e %T')}  ${m.from}\n(${m.reason})\n${m.to.map((t) => `                                         ${t}`).join('\n')}\n`);
  return out(ctx, `-Queue ID-  --Size-- ----Arrival Time---- -Sender/Recipient-------\n${rows.join('\n')}\n-- ${Math.ceil(q.reduce((n, m) => n + m.size, 0) / 1024)} Kbytes in ${q.length} Request${q.length > 1 ? 's' : ''}.\n`), 0;
}

export function mailCommands(rt: LinuxRuntime): Record<string, Command> {
  const newaliases: Command = async (ctx) => {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'postalias: fatal: open /etc/aliases.db: Permission denied', 75);
    rt.sys.mail.aliases = loadAliases(rt);
    rt.adapter.put('/etc/aliases.db', `hash database of /etc/aliases (${Object.keys(rt.sys.mail.aliases).length} entries)\n`);
    return 0;
  };
  return {
    mail: (ctx) => mail(rt, ctx),
    mailx: (ctx) => mail(rt, ctx),
    mailq: async (ctx) => mailq(rt, ctx),
    newaliases,
    postalias: newaliases,
    /* sendmail: 互換のコマンド。-bp は mailq、-bi は newaliases、宛先を書けば本文を標準入力から送る（件名は Subject: の行） */
    sendmail: async (ctx) => {
      if (ctx.args.includes('-bp')) return mailq(rt, ctx);
      if (ctx.args.includes('-bi')) return newaliases(ctx);
      const text = (await ctx.stdin?.readAll()) ?? '';
      const [head, ...rest] = text.split(/\n\n/);
      const hasHead = /^[\w-]+: /m.test(head);
      const to = ctx.args.includes('-t') ? (/^To: (.*)$/mi.exec(head)?.[1] ?? '').split(',').map((x) => x.trim()).filter(Boolean) : ctx.args.filter((a) => !a.startsWith('-'));
      if (!to.length) return fail(ctx, 'sendmail: fatal: No recipient addresses found in message header', 64);
      deliver(rt, { from: `${rt.effectiveUser}@${rt.hostname}`, subject: hasHead ? /^Subject: (.*)$/mi.exec(head)?.[1] ?? '' : '', body: hasHead ? rest.join('\n\n') : text, to });
      return 0;
    },
    postqueue: async (ctx) => {
      if (ctx.args.includes('-p')) return mailq(rt, ctx);
      if (ctx.args.includes('-f')) { for (const m of rt.sys.mail.queue) for (const r of m.to) mailLog(rt, 'smtp', `${m.id}: to=<${r}>, relay=none, delay=60, dsn=4.4.1, status=deferred (${m.reason})`); return 0; }
      return fail(ctx, 'usage: postqueue -f | postqueue -i queueid | postqueue -j | postqueue -p | postqueue -s site', 64);
    },
    /* postsuper -d ALL（または キューID）: キューに残ったものを消す */
    postsuper: async (ctx) => {
      if (rt.identity()?.uid !== 0) return fail(ctx, 'postsuper: fatal: use of this command is reserved for the superuser', 1);
      const i = ctx.args.indexOf('-d');
      if (i < 0) return fail(ctx, '\x1b[2m[学習環境] postsuper は -d ALL か -d キューID だけ使えます\x1b[0m');
      const which = ctx.args[i + 1] ?? '';
      const gone = rt.sys.mail.queue.filter((m) => which === 'ALL' || m.id === which);
      rt.sys.mail.queue = rt.sys.mail.queue.filter((m) => !gone.includes(m));
      for (const m of gone) mailLog(rt, 'postsuper', `${m.id}: removed`);
      ctx.stderr.write(`postsuper: Deleted: ${gone.length} message${gone.length === 1 ? '' : 's'}\n`);
      return 0;
    },
    /* postconf 名前: main.cf の設定を見る（-n は書き換えたものだけ） */
    postconf: async (ctx) => {
      const conf = (rt.adapter.peek('/etc/postfix/main.cf') ?? '').split('\n').filter((l) => /^\w+ =/.test(l));
      const names = ctx.args.filter((a) => !a.startsWith('-'));
      if (!names.length) return out(ctx, conf.join('\n') + '\n'), 0;
      let code = 0;
      for (const n of names) { const hit = conf.find((l) => l.startsWith(`${n} =`)); if (hit) out(ctx, hit + '\n'); else code = fail(ctx, `postconf: warning: ${n}: unknown parameter`, 0); }
      return code;
    },
  };
}
