import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import records from '../examples/pipeline/records.json'
import {
  calendar,
  changes,
  describeCi,
  describeRange,
  events,
  factRows,
  keyBeats,
  keys,
  layouts,
  leaks,
  metricRows,
  orderBeats,
  outputOf,
  pickRange,
  ranges,
  runbook,
  runs,
  simulateCi,
  stageRows,
  versionBeats,
} from '../src/labs/delivery/pipeline'
import { prose } from './ruby'

const text = prose('src/chapters/delivery/Pipeline.tsx')
const says = (...words: string[]) => words.forEach((w) => expect(text).toContain(w))
const ci = readFileSync('examples/pipeline/workflows/ci.yml', 'utf8')

describe('第73章　テストからデプロイまでを自動化する', () => {
  it('手順書の行と抜けは、自動にする範囲を広げるほど減る', () => {
    expect(runbook).toHaveLength(23)
    expect(ranges.map(({ value }) => pickRange(value)).map(({ hand, left }) => [hand, left])).toEqual([
      [23, 13],
      [19, 8],
      [16, 7],
      [3, 1],
    ])
    // 本文に書いた、人によって違う抜け方
    expect(runs.filter((r) => r.by === 'A').every((r) => r.missed.includes(4))).toBe(true)
    expect(runs.filter((r) => r.by === 'B').every((r) => r.missed.includes(5))).toBe(true)
    expect(pickRange('production').steps.filter((s) => !s.auto).map((s) => s.no)).toEqual([1, 9, 10])
    expect(describeRange('check')).toContain('13か所の抜けのうち、8か所')
    says('23行の手順書で、13か所が抜けていた', '残る抜けは8か所', '残ったのは1行目、9行目、10行目', '18行目では、メールの締め切り')
    expect(runbook[17][0]).toContain('メールの締め切り')
  })

  it('検査の出力は、記録した状態ごとに1つの検査だけが失敗している', () => {
    const tools = ['rubocop', 'brakeman', 'audit', 'rspec'] as const
    expect(changes.map(({ value }) => tools.map((t) => records[`${value}_${t}`].status))).toEqual([
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      [0, 3, 0, 0],
      [0, 0, 0, 1],
    ])
    expect(outputOf('good').split('\n')).toEqual([
      '19 files inspected, no offenses detected',
      'No warnings found',
      'No vulnerabilities found',
      '6 examples, 0 failures',
    ])
    expect(outputOf('style')).toContain('Style/StringLiterals')
    expect(outputOf('security')).toContain('SQL Injection')
    expect(outputOf('deadline')).toContain('expected: "変更は8月20日18時まで"')
    expect(outputOf('deadline')).toContain('got: "変更は8月21日18時まで"')
  })

  it('ジョブの分け方と、所要時間と課金される時間', () => {
    const seen = layouts.map(({ value }) => [true, false].map((cached) => simulateCi(value, cached, 'good')).map((r) => [r.elapsed, r.billed]))
    expect(seen).toEqual([
      [[410, 7], [530, 9]],
      [[350, 9], [470, 15]],
      [[200, 11], [320, 19]],
    ])
    expect(350 - 200).toBe(150)
    says('終わるまでの時間は2分30秒短くなり、課金される時間は2分増えました')
    // 1つのジョブでは、RuboCopの後の3つを実行しない。分けると、同じジョブの中の検査だけが止まる。
    expect(simulateCi('one', true, 'style').unknown).toEqual(['brakeman', 'audit', 'rspec'])
    expect(simulateCi('three', true, 'style').unknown).toEqual([])
    expect(simulateCi('three', true, 'security').unknown).toEqual(['audit'])
    expect(simulateCi('four', true, 'deadline').jobs.map((j) => !!j.failed)).toEqual([false, false, true, false])
    expect(describeCi('three', true, 'good')).toContain('5分50秒、課金される時間は9分')
  })

  it('デプロイするバージョンと、重なったデプロイの結果は、Capistranoの記録と同じ', () => {
    expect(records.deploys).toEqual({
      checked: '#214',
      by_main: '#215',
      by_commit: '#214',
      overlap: { fast: '#215', slow: '#214' },
      tag: { before: '#214', after: '#215' },
    })
    expect(versionBeats('main').at(-1)!.fleet).toEqual(Array(3).fill('#215'))
    expect(versionBeats('commit').at(-1)!.fleet).toEqual(Array(3).fill('#214'))
    expect(orderBeats('none').at(-1)!.fleet).toEqual(Array(3).fill('#214'))
    expect(orderBeats('wait').at(-1)!.fleet).toEqual(Array(3).fill('#215'))
    // 途中で中止すると、2台が同時に転送先から外れる。
    expect(Math.min(...orderBeats('cancel').map((b) => b.fleet.filter(Boolean).length))).toBe(1)
    expect(Math.min(...orderBeats('wait').map((b) => b.fleet.filter(Boolean).length))).toBe(3)
  })

  it('ワークフローは、外部のアクションをSHAで固定し、本番だけにAWSの権限を渡す', () => {
    const uses = [...ci.matchAll(/uses: (\S+)/g)].map((m) => m[1])
    expect(uses.every((u) => /@[0-9a-f]{40}$/.test(u))).toBe(true)
    expect(ci.match(/id-token: write/g)).toHaveLength(1)
    expect(ci.indexOf('id-token: write')).toBeGreaterThan(ci.indexOf('  production:'))
    for (const stage of ['staging', 'production']) expect(ci).toContain(`concurrency: deploy-${stage}`)
    expect(ci.match(/BRANCH: \$\{\{ github\.sha \}\}/g)).toHaveLength(2)
  })

  it('AWSの認証情報を読めるのは、リポジトリのシークレットを渡したジョブだけ', () => {
    const seen = events.map(({ value: event }) => keys.filter(({ value: key }) => leaks(event, key)).map((k) => k.value))
    expect(seen).toEqual([['repo'], [], ['repo']])
    for (const { value: event } of events)
      for (const { value: key } of keys) {
        const beats = keyBeats(event, key)
        const usable = beats.some((b) => typeof b.text === 'string' && b.text.includes('AWSを操作できる'))
        expect(usable).toBe(leaks(event, key))
      }
    expect(records.peek.output.split('\n')[0]).toBe('AWS_SECRET_ACCESS_KEY を読み取れました')
  })

  it('4つの指標と、記録の付け方を変えても変わらないこと', () => {
    const second = (way: Parameters<typeof metricRows>[0]) => metricRows(way).map((r) => r.slice(1))
    expect(second('plain')).toEqual([
      ['週1回', '週3回'],
      ['146.5時間（約6日）', '47.5時間（約2日）'],
      ['50%', '17%'],
      ['2.5時間', '20分'],
    ])
    expect(second('padded')).toEqual([
      ['週5回', '週7回'],
      ['0.8時間', '0.8時間'],
      ['10%', '7%'],
      ['2.5時間', '20分'],
    ])
    expect(second('hidden').slice(2)).toEqual([
      ['50%', '0%'],
      ['2.5時間', '（失敗なし）'],
    ])
    expect(factRows.map((r) => r.slice(1))).toEqual([
      ['2回', '2回'],
      ['5時間', '40分'],
    ])
    expect(stageRows.map((r) => r.slice(1))).toEqual([
      ['22.4時間', '11.5時間'],
      ['38.9時間', '26.8時間'],
      ['5.3時間', '3.2時間'],
      ['60.1時間', '0.7時間'],
    ])
    expect([records.metrics.before.changes, records.metrics.after.changes]).toEqual([12, 12])
    expect([records.metrics.before.ways.plain.deploys, records.metrics.after.ways.plain.deploys]).toEqual([4, 12])
    // 変更のないデプロイは、週に4回ずつ加えている。
    expect(calendar('before', 'padded').filter((d) => d.empty)).toHaveLength(16)
    says('失敗率は50%から17%に下がりました', '4回から12回に増えた', '合計は5時間から40分に減りました', '60.1時間から0.7時間', '26.8時間のレビュー待ち', '最大で0.7時間')
  })

  it('記録に、マシンのパスと実行した日時を残さない', () => {
    expect(JSON.stringify(records)).not.toMatch(/\/tmp\/|\/home\/|Scan Date|Finished in|dummy/)
  })
})
