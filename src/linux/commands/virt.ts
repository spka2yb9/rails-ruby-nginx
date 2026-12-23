/* 仮想化とクラウド（第69回）: systemd-detect-virt・/etc/machine-id・systemd-machine-id-setup・cloud-init
   ------------------------------------------------------------------
   このサーバーは KVM の仮想マシン。クラウドで借りたときに cloud-init が最初の設定（名前・ユーザー・鍵・パッケージ）をした */
import type { LinuxRuntime } from '../runtime';
import { formatDate } from '../sys';
import { fail, out, type Ctx } from './util';

export const MACHINE_ID = '5f1c6a0d2b3e4f5a8b9c0d1e2f3a4b5c';

const USER_DATA = (host: string, user: string) => `#cloud-config
hostname: ${host}
timezone: Asia/Tokyo
users:
  - name: ${user}
    groups: [adm, sudo]
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    ssh_authorized_keys:
      - ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHakaseLaptopKey0000000000000000000000000 node@laptop
package_update: true
`;

export function bootVirt(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.put('/etc/machine-id', `${MACHINE_ID}\n`);
  a.setMeta('/etc/machine-id', { mode: 0o444 });
  a.mkdirp('/var/lib/dbus');
  if (!a.meta('/var/lib/dbus/machine-id', false)) a.symlink('/etc/machine-id', '/var/lib/dbus/machine-id');
  a.mkdirp('/etc/cloud/cloud.cfg.d');
  a.put('/etc/cloud/cloud.cfg', '# The top level settings are used as module\n# and base configuration.\n\n# A set of users which may be applied and/or used by various modules\nusers:\n   - default\n\n# If this is set, \'root\' will not be able to ssh in and they\n# will get a message to login instead as the default $user\ndisable_root: true\n\n# The modules that run in the \'init\' stage\ncloud_init_modules:\n - seed_random\n - bootcmd\n - write_files\n - growpart\n - resizefs\n - set_hostname\n - update_hostname\n - users_groups\n - ssh\n\ncloud_config_modules:\n - locale\n - timezone\n - runcmd\n\ncloud_final_modules:\n - package_update_upgrade_install\n - scripts_user\n - final_message\n');
  a.put('/etc/cloud/cloud.cfg.d/90_dpkg.cfg', '# to update this file, run dpkg-reconfigure cloud-init\ndatasource_list: [ NoCloud, ConfigDrive, OpenStack, Ec2, None ]\n');
  a.mkdirp('/var/lib/cloud/instance');
  a.put('/var/lib/cloud/instance/user-data.txt', USER_DATA(rt.hostname, rt.user));
  a.setMeta('/var/lib/cloud/instance/user-data.txt', { mode: 0o600 });
  const t = (dt: number) => formatDate(rt.sys.bootTime + dt, 'UTC', '%F %T,000');
  a.put('/var/log/cloud-init.log', `${t(3200)} - util.py[DEBUG]: Cloud-init v. 24.2-0ubuntu1~24.04.2 running 'init-local' at ${formatDate(rt.sys.bootTime + 3200, 'UTC', '%a, %d %b %Y %T')} +0000.\n${t(5100)} - cc_set_hostname.py[DEBUG]: Setting the hostname to ${rt.hostname}\n${t(5300)} - cc_users_groups.py[DEBUG]: Creating user ${rt.user}\n${t(9800)} - cc_final_message.py[WARNING]: Used fallback datasource\n`);
  a.put('/var/log/cloud-init-output.log', `Cloud-init v. 24.2-0ubuntu1~24.04.2 finished at ${formatDate(rt.sys.bootTime + 9800, 'UTC', '%a, %d %b %Y %T')} +0000. Datasource DataSourceNoCloud [seed=/dev/sr0].  Up 9.80 seconds\n`);
  a.setMeta('/var/log/cloud-init.log', { group: 'adm', mode: 0o640 });
  a.setMeta('/var/log/cloud-init-output.log', { group: 'adm', mode: 0o640 });
}

/* hostnamectl などが見る、今のマシン ID */
export const machineId = (rt: LinuxRuntime) => (rt.adapter.peek('/etc/machine-id') ?? '').trim();

async function cloudInit(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const [sub, ...rest] = ctx.args;
  if (sub === '--version' || sub === '-v') return out(ctx, '/usr/bin/cloud-init 24.2-0ubuntu1~24.04.2\n'), 0;
  if (sub === 'status') {
    const done = !!rt.adapter.meta('/var/lib/cloud/instance', false);
    const status = done ? 'done' : 'not started';
    if (!rest.includes('--long')) return out(ctx, `status: ${status}\n`), 0;
    return out(ctx, `status: ${status}\nextended_status: ${status}\nboot_status_code: enabled-by-generator\nlast_update: ${formatDate(rt.sys.bootTime + 9800, 'UTC', '%a, %d %b %Y %T')} +0000\ndetail:\nDataSourceNoCloud [seed=/dev/sr0]\nerrors: []\nrecoverable_errors: {}\n`), 0;
  }
  if (sub === 'query') {
    if (rest[0] !== 'userdata') return fail(ctx, '\x1b[2m[学習環境] cloud-init query は userdata だけ見られます\x1b[0m');
    if (rt.identity()?.uid !== 0) return fail(ctx, 'Unable to read /var/lib/cloud/instance/user-data.txt: Permission denied', 1);
    const t = rt.adapter.peek('/var/lib/cloud/instance/user-data.txt');
    return t === null ? fail(ctx, 'Undefined userdata', 1) : (out(ctx, t), 0);
  }
  /* clean: 「もう済んだ」の印を消す。次に起動すると、初めての起動と同じく最初の設定をやり直す（ひな形の仮想マシンを作るときに使う） */
  if (sub === 'clean') {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'Error:\nclean requires root privileges', 1);
    const rm = (p: string) => {
      if (rt.adapter.meta(p, false)?.type === 'directory') { for (const e of rt.adapter.entries(p)) rm(`${p}/${e.name}`); ctx.vfs.rmdir(p); } else ctx.vfs.unlink(p);
    };
    rt.adapter.privileged(() => { try { rm('/var/lib/cloud/instance'); } catch { /* 無ければそのまま */ } });
    if (rest.includes('--logs')) rt.adapter.privileged(() => { for (const f of ['/var/log/cloud-init.log', '/var/log/cloud-init-output.log']) try { ctx.vfs.unlink(f); } catch { /* */ } });
    return 0;
  }
  return fail(ctx, 'usage: /usr/bin/cloud-init [-h] [--version] [--debug] [--force] [--all-stages]\n                           {init,modules,single,query,features,analyze,devel,collect-logs,clean,status,schema} ...', 2);
}

export function registerVirt(rt: LinuxRuntime): void {
  const a = rt.adapter;
  /* 仮想マシンの中か、コンテナの中か。-c はコンテナだけ見る（ここはコンテナではないので none） */
  a.define('systemd-detect-virt', async (ctx) => {
    const c = ctx.args.some((x) => x === '-c' || x === '--container');
    const q = ctx.args.some((x) => x === '-q' || x === '--quiet');
    if (c) { if (!q) out(ctx, 'none\n'); return 1; }
    if (!q) out(ctx, 'kvm\n');
    return 0;
  });
  /* マシン ID が無い（空の）ときだけ、新しく作る */
  a.define('systemd-machine-id-setup', async (ctx) => {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'Failed to open /etc/machine-id: Permission denied', 1);
    if (/^[0-9a-f]{32}$/.test(machineId(rt))) return 0;
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    rt.adapter.put('/etc/machine-id', `${id}\n`);
    rt.adapter.setMeta('/etc/machine-id', { owner: 'root', group: 'root', mode: 0o444 });
    return out(ctx, 'Initializing machine ID from random generator.\n'), 0;
  });
  a.define('cloud-init', (ctx) => cloudInit(rt, ctx));
  a.define('cloud-id', async (ctx) => (out(ctx, 'nocloud\n'), 0));
}
