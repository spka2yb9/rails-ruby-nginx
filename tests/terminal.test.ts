import { expect, it } from 'vitest'
import { createLab } from '../src/labs/terminal'
import { check, commands, curl, instruction, publish, rollback, verify } from '../src/labs/deploy'

it('Nginxの設定と待ち受けポートを調べられ、外部のURLと権限のない操作はエラーになる', async () => {
  const lab = await createLab('normal')
  const remote = (command: string) => lab.run({ host: 'staging', command })
  expect((await remote('sudo nginx -T | grep proxy_pass')).entry?.output).toContain('127.0.0.1:9292')
  expect((await remote('ss -lnt | grep 9292')).entry?.output).toContain('LISTEN')
  expect((await remote('curl https://example.org')).entry?.failed).toBe(true)
  expect((await remote('systemctl restart puma.service')).entry?.failed).toBe(true)
  expect((await remote('systemctl status puma.service')).entry?.output).toContain('4100')
  expect((await remote('sudo nginx -t')).entry?.failed).toBe(false)
  expect((await remote('sudo nginx -s reload')).entry?.failed).toBe(false)
})

it('ローカルとデプロイ先を区別し、パイプとリダイレクトが動き、currentのリンク先のファイルを読める', async () => {
  const lab = await createLab('normal')
  const remote = (command: string) => lab.run({ host: 'staging', command })
  const before = await remote(check)
  expect(before.entry?.output).toContain('deploy\nweb01\n/srv/events\n/srv/events/releases/v1')
  expect((await remote(publish)).entry?.failed).toBe(true)
  expect(
    (await remote('cat current/REVISION | grep v1 > /tmp/before && cat /tmp/before')).entry?.output,
  ).toBe('v1')
  expect((await lab.run({ host: 'local', command: publish })).state.current).toBe('v2')
  expect((await remote('cat current/REVISION')).entry?.output).toBe('v2')
  expect((await remote(curl)).entry?.output).toContain('X-Events-Release: v1')
  expect((await remote(commands.phased)).state.workers[0]).toBeNull()
  expect((await lab.run({ tick: true })).state.workers.map((w) => w?.version)).toEqual(['v2', 'v1'])
  expect((await remote('ps aux | grep puma')).entry?.output).toContain('worker v2')
  expect((await remote(commands.hot)).entry?.failed).toBe(true)
  await lab.run({ tick: true })
  await lab.run({ tick: true })
  const result = await remote(verify)
  expect(result.entry?.output).toContain('X-Events-Release: v2')
  expect(result.entry?.output).toContain('"old_workers": 0')
  expect(result.state.verified).toBe(true)
})

it.each(['phased', 'hot', 'systemd'] as const)(
  '%s の途中と完了後で、待ち受けとレスポンスを確認する',
  async (method) => {
    const lab = await createLab('normal')
    let snap = lab.snapshot()
    for (let i = 0; i < 10 && !snap.state.verified; i++) {
      snap = await lab.run(instruction(snap.state, method))
      expect(snap.entry?.failed, snap.entry?.output).toBe(false)
    }
    expect(snap.state.verified).toBe(true)
    expect(snap.state.master === 4100).toBe(method !== 'systemd')
    expect(snap.state.history[2].status).toBe({ phased: 200, hot: 0, systemd: 502 }[method])
    expect(snap.state.workers.every((w) => w?.version === 'v2')).toBe(true)
  },
)

it.each(['preload', 'gem'] as const)('%s の条件では phased restart を実行しない', async (setup) => {
  const lab = await createLab(setup)
  await lab.run({ host: 'local', command: publish })
  expect((await lab.run({ host: 'staging', command: commands.phased })).entry?.failed).toBe(true)
  expect((await lab.run({ host: 'staging', command: commands.hot })).state.active).toBe('hot')
})

it.each(['phased', 'hot', 'systemd'] as const)(
  '%s で起動に失敗した後、ロールバックして再起動する',
  async (method) => {
    const lab = await createLab('failure')
    await lab.run({ host: 'local', command: publish })
    await lab.run({ host: 'staging', command: commands[method] })
    const failed = await lab.run({ tick: true })
    expect(failed.state.failed).toBe(true)
    expect(failed.state.history.at(-1)?.status).toBe(method === 'phased' ? 200 : 502)
    const back = await lab.run({ host: 'local', command: rollback })
    expect(back.state.current).toBe('v1')
    expect(back.state.failed).toBe(true)
    await lab.run({ host: 'staging', command: commands.systemd })
    await lab.run({ tick: true })
    expect((await lab.run({ host: 'staging', command: verify })).state.verified).toBe(true)
  },
)
