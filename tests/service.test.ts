import { describe, expect, it } from 'vitest'
import { createService } from '../src/labs/service'
import { commands as cmd, serviceSteps, guideService } from '../src/labs/serviceGuide'

describe('第23章　Pumaをsystemdで管理する', () => {
  it('ユニットファイルを直しても daemon-reload までは設定が変わらず、start までPumaは起動しない', async () => {
    const lab = await createService()
    const out = async (s: string) => (await lab.run(s)).entry!
    expect((await out(cmd.cat)).stdout).toContain('WorkingDirectory=/srv/event\n')
    expect(await out(cmd.status)).toMatchObject({ code: 3 })
    expect((await out(cmd.journal)).stdout).toContain('200/CHDIR')
    expect((await out(cmd.curl)).code).toBe(7)
    expect((await out(cmd.paths)).code).not.toBe(0)
    lab.change('fix')
    expect((await out(cmd.cat)).stdout).toContain('WorkingDirectory=/srv/events\n')
    expect((await out(cmd.current)).stdout).toBe('NeedDaemonReload=yes')
    expect((await out(cmd.directory)).stdout).toBe('WorkingDirectory=/srv/event')
    expect((await out(cmd.start)).code).not.toBe(0)
    expect(await out(cmd.reload)).toMatchObject({ code: 0 })
    expect((await out(cmd.current)).stdout).toBe('NeedDaemonReload=no')
    expect((await out(cmd.directory)).stdout).toBe('WorkingDirectory=/srv/events')
    expect(lab.snapshot().service?.pid).toBeUndefined()
    expect(await out(cmd.start)).toMatchObject({ code: 0 })
    const pid = lab.snapshot().service!.pid
    expect(pid).toBeTruthy()
    expect((await out(cmd.status)).stdout).toContain('Main PID: ' + pid)
    expect((await out('ps -p ' + pid + ' -o user,pid,args')).stdout).toContain('puma 7.2.0')
    expect((await out(cmd.curl)).stdout).toContain('200 OK')
    expect((await out('cat /etc/events/staging.env')).code).not.toBe(0)
    expect((await out('sudo systemctl reload puma.service')).code).not.toBe(0)
    lab.change('retry')
    expect((await out(cmd.policy)).stdout).toBe('Restart=no')
    await out(cmd.reload)
    expect(lab.snapshot().service?.pid).toBe(pid)
    expect((await out(cmd.policy)).stdout).toBe('Restart=on-failure')
  })
  it('異常終了したときだけ自動で再起動し、停止を指示したときは再起動しない', async () => {
    const lab = await createService()
    lab.change('fix')
    await lab.run(cmd.reload)
    await lab.run(cmd.start)
    expect(lab.change('fail').service).toMatchObject({ status: 'failed', restarts: 0 })
    lab.change('retry')
    await lab.run(cmd.reload)
    const before = (await lab.run(cmd.start)).service!.pid
    const after = lab.change('fail').service!
    expect(before).toBeTruthy()
    expect(after.pid).not.toBe(before)
    expect(after).toMatchObject({ previous: before, status: 'active', restarts: 1 })
    const journal = (await lab.run(cmd.journal)).entry!.stdout
    expect(journal).toContain('1/FAILURE')
    expect(journal).toContain('Scheduled restart job')
    expect((await lab.run(cmd.count)).entry!.stdout).toBe('NRestarts=1')
    expect((await lab.run(cmd.stop)).service?.status).toBe('inactive')
    expect((await lab.run(cmd.journal)).entry!.stdout).toContain('Gracefully stopping')
    expect((await lab.run(cmd.curl)).entry?.code).toBe(7)
  })
  it('サービス名を puma と省略しても、daemon-reload を忘れても、次に試すコマンドを案内する', async () => {
    const lab = await createService()
    const guide = async (line: string) => {
      const result = await lab.run(line)
      return guideService(0, result.service!, result.entry)
    }
    expect((await guide('systemctl status puma')).step).toBe(2)
    expect((await guide('journalctl -u puma')).step).toBe(3)
    expect((await guide(cmd.reload)).step).toBe(3)
    // 起動に失敗したサービスは、stop を指示しても failed のまま変わらない。
    expect(await guide(cmd.stop)).toMatchObject({ step: 2 })
    expect(lab.snapshot().service?.status).toBe('failed')
    lab.change('fix')
    expect((await guide('sudo systemctl start puma')).note).toContain('NeedDaemonReload')
    expect((await guide(cmd.reload)).step).toBe(7)
    expect((await guide('sudo systemctl start puma')).step).toBe(8)
    expect((await guide('systemctl status puma')).step).toBe(9)
  })

  it('途中の節から始めても、それまでの操作の結果とログを引き継ぐ', async () => {
    const status = await createService('status')
    expect((await status.run(cmd.status)).entry?.stdout).toContain('200/CHDIR')
    const fix = await createService('fix')
    expect(fix.snapshot().service?.file.cwd).toBe('/srv/event')
    const retry = await createService('retry')
    expect(retry.snapshot().service).toMatchObject({
      status: 'inactive',
      loaded: { cwd: '/srv/events', retry: 'no' },
    })
    expect((await retry.run(cmd.journal)).entry?.stdout).toContain('Gracefully stopping')
    retry.change('retry')
    await retry.run(cmd.reload)
    expect((await retry.run(cmd.policy)).entry?.stdout).toBe('Restart=on-failure')
  })

  it('表示される例を順に実行すると、異常終了と停止の指示を比べる手順まで進む', async () => {
    const lab = await createService()
    let step = 0
    for (let i = 0; i < serviceSteps.length; i++) {
      const suggestion = serviceSteps[step]
      const s = 'action' in suggestion ? lab.change(suggestion.action) : await lab.run(suggestion.cmd)
      const result = guideService(step, s.service!, s.entry)
      expect(step, JSON.stringify(suggestion)).toBe(i)
      step = result.step
    }
    expect(lab.snapshot().service?.status).toBe('inactive')
  })
})
