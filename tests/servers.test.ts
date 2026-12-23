import { describe, it, expect } from 'vitest'
import { diagnose, initial } from '../src/labs/prepare'
import { createPuma } from '../src/labs/puma'
import {
  guidePuma,
  pumaExamples,
  request,
  socket,
  processInfo,
  terminate,
  launch,
} from '../src/labs/pumaGuide'
import records from '../examples/server_records.json'

describe('第19章　Railsが起動する環境を整える', () => {
  it('接続先が違う間はテーブルを作らず、直した後で db:prepare に進む', () => {
    let setup = initial
    for (const [index, line] of [
      '3.3.0',
      records.missing,
      records.other,
      records.noTable,
      records.count,
    ].entries()) {
      const step = diagnose(setup)
      expect(step.index).toBe(index)
      expect(step.lines.at(-1)?.output).toContain(line)
      if (!setup.staging) {
        expect(step.next.table).toBe(false)
        expect(step.lines.some((line) => line.command.includes('Event.count'))).toBe(false)
      }
      setup = step.next
    }
    expect(setup).toMatchObject({ secret: false, table: true })
    expect(diagnose(setup).index).toBe(1)
    expect(diagnose(diagnose(setup).next).index).toBe(4)
  })
  it('ブラウザに渡す実行記録に、認証情報や実行したマシンのパスを含めない', () => {
    expect(JSON.stringify(records)).not.toMatch(
      /(?:password=|mysql2:|DB_PASSWORD=|\/home\/|\/tmp\/|SECRET_KEY_BASE)/i,
    )
  })
})
describe('第20章　手動で起動したPuma', () => {
  it('ターミナルAで起動したPumaのPIDがターミナルBでも一致し、停止した後は古いPIDを使えない', async () => {
    const lab = await createPuma()
    expect((await lab.run(socket)).entry).toMatchObject({ stdout: '', code: 1 })
    expect((await lab.run(request(7))).entry).toMatchObject({ code: 7, stdout: '' })
    const id = lab.start().puma!.pid!
    expect((await lab.run(processInfo(id))).entry?.stdout).toContain(records.process)
    expect((await lab.run(socket)).entry?.stdout).toContain('pid=' + id + ',')
    expect((await lab.run(terminate(id + 1))).puma?.pid).toBe(id)
    const stopped = await lab.run(terminate(id))
    expect(stopped.puma?.pid).toBeUndefined()
    expect(stopped.puma?.log).toContain(records.stop)
    expect((await lab.run(socket)).entry?.code).toBe(1)
    expect((await lab.run(processInfo(id))).entry?.stdout).not.toContain('puma')
    const second = lab.start().puma!.pid!
    expect(second).not.toBe(id)
    expect((await lab.run(terminate(id))).entry?.code).not.toBe(0)
    expect(lab.snapshot().puma?.pid).toBe(second)
  })
  it('404でも接続は成功し、ポートを間違えるとレスポンスはない。外部には接続しない', async () => {
    const lab = await createPuma()
    lab.start()
    const success = await lab.run(request(7))
    for (const line of records.ok) expect(success.entry?.stdout).toContain(line)
    const missing = await lab.run(request(8))
    for (const line of records.notFound) expect(missing.entry?.stdout).toContain(line)
    expect(missing.entry?.code).toBe(0)
    expect(missing.puma?.request?.status).toBe(404)
    expect((await lab.run(request(7, 9293))).entry).toMatchObject({ code: 7, stdout: '' })
    expect((await lab.run('curl -i https://example.org/')).entry?.code).not.toBe(0)
    expect((await lab.run(request(7) + " | grep -F '天体観測会'")).entry?.stdout).toBe('天体観測会')
  })
  it('案内のコマンドを順に実行すると、停止してもう一度起動できるところまで進む', async () => {
    const lab = await createPuma()
    let step = 0
    for (const expected of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 2]) {
      const cmd = pumaExamples(lab.snapshot().puma)[step][0]
      const state = cmd === launch ? lab.start() : await lab.run(cmd)
      step = guidePuma(step, state.puma!, state.entry).step
      expect(step, cmd + ' ' + JSON.stringify(state.entry)).toBe(expected)
    }
  })
})
