import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import raw from '../examples/container/records.json?raw'
import records from '../examples/container/records.json'
import timing from '../examples/container/timing.json'
import {
  checks,
  describeBuild,
  describeMigrate,
  describeState,
  describeStop,
  describeWork,
  edits,
  files,
  killed,
  layerRows,
  migrateBeats,
  sizeOf,
  starts,
  stateRows,
  stopBeats,
  troubles,
  ways,
  workRows,
} from '../src/labs/delivery/container'
import { prose } from './ruby'

const text = prose('src/chapters/delivery/Container.tsx')
const says = (...words: string[]) => words.forEach((w) => expect(text).toContain(w))
const ran = (file: (typeof files)[number]['value'], edit: (typeof edits)[number]['value']) =>
  layerRows(file, edit).filter((r) => !r.cached).map((r) => r.line)

describe('第75章　アプリをコンテナで動かす', () => {
  it('文言を変えたときに実行する行は、COPYの順番で変わる', () => {
    for (const { value } of files) expect(ran(value, 'none')).toEqual([])
    expect(ran('all_first', 'view')).toEqual(['COPY . .', 'RUN bundle install'])
    expect(ran('gems_first', 'view')).toEqual(['COPY . .'])
    expect(ran('two_stages', 'view')).toEqual(['COPY . .', 'COPY --from=build --chown=rails:rails /app /app'])
    for (const { value } of files) expect(ran(value, 'gem')).toContain('RUN bundle install')
    expect(describeBuild('gems_first', 'view')).toContain('1行を実行し、1秒未満で終わりました。bundle installは実行していません')
    expect([sizeOf('all_first'), sizeOf('two_stages')]).toEqual([610, 230])
    says('610MBから230MB')
    // 行と秒数の対応がずれていない
    for (const [key, seconds] of Object.entries(timing.builds)) {
      const rows = records.cache[key as keyof typeof records.cache]
      expect(seconds).toHaveLength(rows.length)
      rows.forEach(({ cached }, i) => cached && expect(seconds[i]).toBe(0))
    }
  })

  it('execがないと、SIGTERMがPumaに届かず、10秒後に強制終了される', () => {
    expect(starts.map(({ value }) => [value, records.signals[value].code])).toEqual([
      ['script', 137],
      ['script_exec', 1],
      ['exec_form', 1],
      ['shell_form', 137],
    ])
    for (const { value } of starts) {
      const { first, before, after } = records.signals[value]
      expect(before).toBe('200 0')
      expect(after).toBe(killed(value) ? '000 52' : '000 7')
      expect(first).toContain(killed(value) ? '/bin/sh' : 'puma')
      expect(timing.stops[value] >= 10).toBe(killed(value))
      expect(stopBeats(value).some((b) => b.code === first)).toBe(true)
    }
    expect(describeStop('script')).toContain('失敗しました')
  })

  it('コンテナの中のファイルは入れ替えると消え、ボリュームはサーバーごとに分かれる', () => {
    expect(records.web.photo).toEqual({ upload: ['201', '200', '404'], volume: ['201', '200', '200', '404'] })
    expect(records.web.logs.file.docker_logs).toEqual([])
    expect(records.web.logs.file.after_replace).toEqual([])
    expect(records.web.logs.stdout.docker_logs.at(-1)).toBe('Completed 200 OK')
    expect(records.web.logs.file.in_file).toEqual(records.web.logs.stdout.docker_logs)
    expect(records.web.user.rails).toEqual({ user: 'rails', app: 'written', system: 'denied' })
    expect(records.web.bind).toEqual({ local: '000', all: '200' })
    for (const { value } of checks) {
      expect(describeState(value, 'before')).not.toBe(describeState(value, 'after'))
      expect(stateRows(value, 'before')).not.toEqual(stateRows(value, 'after'))
    }
  })

  it('ARGで渡したトークンはイメージに残り、一時的なファイルなら残らない', () => {
    expect(records.secrets.arg).toContain('dummy-token-5f2c')
    expect(records.secrets.secret).not.toContain('dummy-token-5f2c')
    expect(records.secrets.removed).toEqual({ files: [], layers_with_key: 1 })
  })

  it('起動のたびにマイグレーションを実行すると、1つしか起動しない', () => {
    expect(records.migrate_each.map((c) => c.code)).toEqual([0, 1, 1])
    expect(records.migrate_once.map((c) => c.ready)).toEqual(['200', '200', '200'])
    expect(migrateBeats('each').filter((b) => b.state === 'refused')).toHaveLength(2)
    expect(describeMigrate('once')).toContain('3つのコンテナがすべて')
    says('2つがPumaを起動する前に終わりました')
  })

  it('移行で変わる作業は、変化が「残る」なら移行した後の説明も同じになる', () => {
    for (const { value: trouble } of troubles)
      for (const { value: way } of ways) {
        const rows = workRows(trouble, way)
        expect(rows.length).toBeGreaterThan(2)
        // 0の作業は「0つ」と数えず、「ありません」にまとめる
        expect(describeWork(trouble, way)).toMatch(/^(?:(?:減る|残る|増える)作業は[1-9]つ[、で]){1,3}す。(?:.+はありません。)?$/)
        for (const r of rows) expect(r.now === 'なし' || r.now.startsWith('なし。')).toBe(r.change === '増える')
      }
  })

  it('記録に、マシンのパスや本物のトークンを残していない', () => {
    expect(raw).not.toMatch(/\/tmp\/|\/home\/|password=|mysql2:/)
    for (const name of ['Dockerfile', 'bin/start', 'bin/start_exec', 'bin/start_migrate'])
      expect(readFileSync(`examples/container/app/${name}`, 'utf8')).not.toContain('dummy-token')
  })
})
