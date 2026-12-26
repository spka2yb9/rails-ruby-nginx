import { describe, expect, it } from 'vitest'
import { createVisit, stagingLog, type VisitState } from '../src/labs/visit'
import {
  connect,
  denied,
  move,
  narrow,
  trace,
  latest,
  openLog,
  guideVisit,
  visitSteps,
} from '../src/labs/visitGuide'
import samples from '../examples/member_records.json'

describe('第20章の仮想Linux', () => {
  it('ローカルとステージングサーバーで、ユーザー、ファイル、作業ディレクトリが分かれている', async () => {
    const lab = await createVisit(() => {})
    const initial = lab.snapshot()
    expect(initial).toMatchObject({ hostname: 'laptop', user: 'dev', cwd: '/home/dev/events', remote: false })
    expect((await lab.run('ssh deploy@unknown')).entry?.code).not.toBe(0)
    expect(lab.snapshot()).toEqual(initial)
    await lab.run('echo local > /tmp/sample')
    expect(await lab.run(connect)).toMatchObject({
      hostname: 'web01',
      user: 'deploy',
      cwd: '/home/deploy',
      remote: true,
    })
    expect((await lab.run('cat /tmp/sample')).entry?.code).not.toBe(0)
    expect((await lab.run('whoami && hostname && pwd')).entry?.stdout).toBe('deploy\nweb01\n/home/deploy')
    await lab.run('echo remote > /tmp/sample')
    await lab.run(move)
    await lab.run('exit')
    expect(lab.snapshot()).toEqual(initial)
    expect((await lab.run('cat /tmp/sample')).entry?.stdout).toBe('local')
    expect((await lab.run(connect)).cwd).toBe('/home/deploy')
    expect((await lab.run('cat /tmp/sample')).entry?.stdout).toBe('remote')
  })
  it('相対パスと絶対パスで同じログを読み、権限のないファイルではエラーを返す', async () => {
    const lab = await createVisit(() => {})
    await lab.run(connect)
    const abs = await lab.run('tail -n 6 /srv/events/log/staging.log')
    expect((await lab.run(latest)).entry?.code).not.toBe(0)
    await lab.run(move)
    expect((await lab.run('ls -ld log')).entry?.stdout).toMatch(/^drwxr-x---\s+\d+ deploy deploy/)
    const files = (await lab.run('ls -l log')).entry!.stdout
    expect(files).toMatch(/-rw-r-----.*deploy.*staging.log/)
    expect(files).toMatch(/-rw-------.*root.*maintenance.log/)
    expect((await lab.run(denied)).entry).toMatchObject({
      stdout: '',
      stderr: expect.stringMatching(/permission denied/i),
      code: 1,
    })
    expect((await lab.run(latest)).entry?.stdout).toBe(abs.entry?.stdout)
  })
  it('パイプの順番で結果と終了ステータスが変わり、標準エラー出力は次のコマンドに渡らない', async () => {
    const lab = await createVisit(() => {})
    await lab.run(connect)
    await lab.run(move)
    const lines = stagingLog.trim().split('\n')
    expect((await lab.run(narrow)).entry).toMatchObject({
      code: 1,
      stdout: '',
      stderr: '',
      pipe: { output: lines.slice(-2).join('\n') },
    })
    const result = (await lab.run(trace)).entry!
    expect(result.stdout).toBe(lines.filter((l) => l.includes('[r72]')).join('\n'))
    expect(result.pipe?.output).toBe(result.stdout)
    expect((await lab.run("tail -n 6 log/staging.log | grep -F '[r72]'")).entry?.pipe?.output).toBe(
      lines.slice(-6).join('\n'),
    )
    const other = samples.access.find((r) => r.role === 'other')!.status[1]
    const host = samples.access.find((r) => r.role === 'host')!.status[1]
    expect((await lab.run(trace)).entry?.stdout).toContain('[r72] Completed ' + other)
    expect((await lab.run(trace.replace('r72', 'r73'))).entry?.stdout).toContain('[r73] Completed ' + host)
    const failed = await lab.run('cat log/maintenance.log | tail -n 2')
    expect(failed.entry).toMatchObject({
      stdout: '',
      code: 0,
      stderr: expect.stringMatching(/permission denied/i),
    })
  })
  it('lessでページを移動し、案内どおりに最後まで実行するとローカルに戻る', async () => {
    const pages: string[] = []
    const lab = await createVisit((page) => {
      pages.push(page)
      setTimeout(() => lab.key([' ', ' ', 'b', 'q'][pages.length - 1] ?? 'q'), 0)
    })
    let step = 0
    for (const [i, [command]] of visitSteps.entries()) {
      expect(step, command).toBe(i)
      const state: VisitState = await lab.run(command)
      expect(state.entry!.code, command).toBe([denied, narrow].includes(command) ? 1 : 0)
      if (command === openLog) expect(state.entry).toMatchObject({ viewed: true, stdout: '' })
      step = guideVisit(step, state).step
    }
    expect(pages).toHaveLength(4)
    expect(pages[0]).toContain('[r67]')
    expect(pages[1]).toContain('[r72] Completed 404')
    expect(pages[2]).toContain('(END)')
    expect(pages[3]).not.toContain('(END)')
    expect(lab.snapshot().remote).toBe(false)
    expect(step).toBe(0)
  })
})
