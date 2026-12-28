import { describe, expect, it } from 'vitest'
import {
  after,
  cutoverData,
  dirsData,
  endings,
  jobBeats,
  jobsData,
  keeps,
  logRows,
  moments,
  pickAsset,
  releaseRows,
  restartBeats,
  sentTo,
  signals,
  stages,
  version,
  workerRows,
} from '../src/labs/rollout/cutover'
import { apps, appsOf, deployWith, gemsData, noteOf, plannedRows, setups, waited } from '../src/labs/rollout/deployGems'
import {
  cellResult,
  cellRows,
  checks,
  columnsData,
  ddlRows,
  lockBeats,
  lockWays,
  phaseResult,
  phaseRows,
  phases,
  pickLock,
  pickWay,
  shown,
  tables,
  versions,
  wayBeats,
  wayRows,
  ways,
  works,
} from '../src/labs/rollout/columns'
import {
  aftermath,
  answering,
  checkRows,
  choiceRows,
  failed,
  leftRows,
  letters,
  parts,
  pointRows,
  points,
  readers,
  rolled,
  running,
  taskRows,
} from '../src/labs/rollout/aftermath'
import {
  asked,
  failures,
  fleetData,
  health,
  healthResult,
  lateRows,
  needed,
  percent,
  pickStop,
  simulate,
  stagesOf,
  states,
  stopBeats,
  stops,
  stranger,
  unseen,
} from '../src/labs/rollout/fleet'

/** 各ステップの文。実行記録から探した行が見つからなければ undefined になる。 */
const words = (beats: { beat: { text: unknown; code?: string } }[]) =>
  beats.map(({ beat }) => ('code' in beat ? `${beat.code}　` : '') + beat.text).join('\n')

describe('第69章のCapistranoによるデプロイ', () => {
  it('ログのコマンドを漏れなく段階に分け、マイグレーションはapp01だけで実行する', () => {
    const all = cutoverData.deploy.flatMap((t) => t.steps)
    expect(stages.flatMap((s) => logRows(s.value, 'all'))).toHaveLength(all.length)
    expect(all.flatMap((s) => s.hosts).every((h) => h.startsWith('deploy@'))).toBe(true)
    const prepare = logRows('prepare', 'all')
    expect(prepare.map((r) => [r.command.split(' ').at(-1), r.on])).toEqual([
      ['check', ['app01', 'app02', 'job01']],
      ['db:migrate', ['app01']],
      ['assets:precompile', ['app01', 'app02']],
    ])
    expect(logRows('prepare', 'job01')).toHaveLength(1)
    expect([after('prepare'), after('switch'), after('restart')]).toEqual([
      { current: 'v2', puma: 'v2' },
      { current: 'v3', puma: 'v2' },
      { current: 'v3', puma: 'v3' },
    ])
    expect(dirsData.places).toEqual([
      { place: 'deploy:updated', current: 'new', workers: 'old' },
      { place: 'deploy:published', current: 'new', workers: 'new' },
    ])
  })

  it('CSSをリリースごとに置くと404になり、共有ディレクトリならどちらの画面も取得できる', () => {
    const codes = (way: 'separate' | 'shared') =>
      moments.map((m) => [pickAsset(way, m.value).status, pickAsset(way, m.value).old_status])
    expect(codes('separate')).toEqual([[200, 200], [404, 404], [200, 404]])
    expect(codes('shared')).toEqual([[200, 200], [200, 200], [200, 200]])
    expect(pickAsset('separate', 'linked')).toMatchObject({ current: 'v3', page: 'v2' })
  })

  it('再起動の完了を待たないと前のバージョンが残り、待てば新しいバージョンだけになる', () => {
    expect(cutoverData.no_wait).toMatchObject({ exit: 0, answers: [cutoverData.no_wait.answers[0]] })
    expect(cutoverData.no_wait.answers[0]).not.toBe(cutoverData.no_wait.current)
    expect(cutoverData.steps.map((s) => [s.current, s.booted, s.old, s.answers.join()])).toEqual([
      ['v2', 2, 0, 'v2'],
      ['v3', 1, 1, 'v2'],
      ['v3', 1, 0, 'v3'],
      ['v3', 2, 0, 'v3'],
    ])
    for (const { value } of endings) {
      const beats = restartBeats(value)
      expect(words(beats)).not.toMatch(/undefined|NaN/)
      expect(version(beats.at(-1)!.look)).toBe(value === 'wait' ? '新しいバージョン' : '前のバージョン')
    }
    expect(workerRows(restartBeats('wait').at(-1)!.look).map((r) => r[2])).toEqual(['新しいバージョン', '新しいバージョン'])
    expect(cutoverData.puma_log.find((l) => l.includes('booted'))).toContain('Worker 0')
    expect(workerRows(restartBeats('notice').at(-1)!.look)).toEqual([
      ['0', '起動中', '新しいバージョン'],
      ['1', '起動済み', '前のバージョン'],
    ])
    expect(cutoverData.timeout.exit).toBe(1)
    expect(cutoverData.timeout.tasks).not.toContain('sidekiq:restart')
  })

  it('停止方法によって、届く案内メールの数が変わる', () => {
    expect(signals.map((s) => sentTo(s.value, 'after').map((v) => v.join()))).toEqual([
      ['v2,v3', 'v2', 'v2'],
      ['v2', 'v2', 'v2'],
      ['v2,v3', 'v3', 'v3'],
      ['v2', '', ''],
      ['v2', 'v3', 'v3'],
    ])
    for (const { value } of signals) expect(words(jobBeats(value))).not.toMatch(/undefined|NaN/)
    expect(jobsData.stranger.error).toContain('ActiveJob::UnknownJobClassError')
  })

  it('keep_releases を減らすと、使用中のリリースも削除される', () => {
    const lost = keeps.map((k) => releaseRows(k).filter((r) => !r.left).flatMap((r) => r.users))
    expect(lost).toEqual([[], [], ['job01のSidekiq'], ['job01のSidekiq', 'app02のPuma']])
    for (const k of keeps) expect(releaseRows(k).at(-1)!.users).toEqual(['current', 'app01のPuma'])
    expect(dirsData.after).toEqual([
      { path: '/events/7', app02: [200], app01: [200] },
      { path: '/events/7/guide', app02: [406], app01: [200] },
    ])
    expect(dirsData.cleanup.at(-1)!.app02).toMatch(/\(deleted\)$/)
  })

  it('gemのタスクで再起動した結果が、本文に書いた秒数とステータスコードに合う', () => {
    const page = (setup: (typeof setups)[number]['value'], app: (typeof apps)[number]['value'] = 'starts') =>
      deployWith(setup, app).rows[0].spans.map((s) => `${s.name} ${s.from}`)
    expect(page('restart')).toEqual(['前のバージョン 0', '502 0.1', '新しいバージョン 4.1'])
    expect(page('restart', 'fails')).toEqual(['前のバージョン 0', '502 0.1'])
    expect(page('preload')).toEqual(['前のバージョン 0', '表示を待つ 0.1', '前のバージョン 4', '502 8.9'])
    expect(page('phased')).toEqual(['前のバージョン 0', '新しいバージョン 3.8'])
    expect(page('wait')).toEqual(['前のバージョン 0', '新しいバージョン 4.5'])
    for (const setup of ['phased', 'wait'] as const) expect(page(setup, 'fails')).toEqual(['前のバージョン 0'])
    expect(page('socket')).toEqual(['前のバージョン 0', '表示を待つ 0.1', '新しいバージョン 4.1'])
    expect(page('socket', 'fails')).toEqual(['前のバージョン 0', '60秒待って504 0.1'])
    expect(noteOf('restart', 'starts')).toContain('4.0秒の間、502')
    expect(noteOf('socket', 'starts')).toContain('最長で4.0秒')

    const task = (setup: 'phased' | 'wait', name: string, app: (typeof apps)[number]['value'] = 'starts') =>
      deployWith(setup, app).rows[1].spans.find((s) => s.name === name)
    const long = task('wait', 'puma:wait')!
    expect(Math.floor(long.to - long.from)).toBe(8)
    expect(task('phased', 'puma:reload', 'fails')).toBeDefined()
    expect(deployWith('phased', 'fails').after).toEqual(['失敗', '再起動の途中', '前のバージョン'])
    expect(deployWith('phased', 'starts').after[1]).toBe('再起動の途中')
    for (const s of setups) for (const a of appsOf(s.value)) expect(noteOf(s.value, a.value)).toMatch(/。$/)

    const { rollback, nodir } = gemsData.scenes
    expect(rollback.requests.at(-1)).toMatchObject({ from: 4, status: '200' })
    expect(nodir.exit).toBe(0)
    expect(nodir.requests.map((r) => r.version)).not.toContain(nodir.now.current)
    expect([gemsData.reloads.length, waited.length]).toEqual([5, 1])
    expect(gemsData.linger).toEqual(['200', '502'])
    expect(plannedRows.map((r) => r[0])).toEqual([
      'sidekiq:quiet', 'bundler:install', 'deploy:assets:precompile', 'deploy:migrating',
      'sidekiq:stop', 'deploy:symlink:release', 'puma:restart', 'sidekiq:start',
    ])
  })
})

describe('第70章のテーブルの変更', () => {
  it('変更前の確認では、本文に書いた件数とタイムアウトが出る', () => {
    const [table, note, long, wait] = checks.map((c) => c.output)
    expect(table).not.toContain('loan_item')
    expect(note).toMatch(/41 \| 双眼鏡は不要です/)
    expect(note).toMatch(/12 \| 車いすを使います/)
    expect(long).toMatch(/41 \| RUNNING \| NULL/)
    expect(wait).toMatch(/31536000 \|\s+50 /)
    expect(columnsData.restore).toEqual({ rows: [20000, 20000], same: true })
  })

  it('動く組み合わせは、両方のカラムがあるテーブルと、ignored_columns を設定したバージョンに限られる', () => {
    const grid = Object.fromEntries(versions.map((v) => [v.value, tables.filter((t) => works(v.value, t.value)).map((t) => t.value)]))
    expect(grid).toEqual({
      v3: ['note', 'both'],
      v4: ['both'],
      v5: ['both'],
      v6: ['both', 'item'],
      v6plain: ['both'],
    })
    // ignored_columns を設定していないバージョンは、再起動すると成功する。
    expect(cellRows('v6plain', 'item').map((r) => r[1])).toEqual([
      "StatementInvalid　Unknown column 'note' in 'field list'",
      "StatementInvalid　Unknown column 'note' in 'field list'",
      '成功',
      '成功',
    ])
    expect(cellResult('v6plain', 'item')).toContain('再起動すると成功します')
    expect(cellResult('v6', 'note')).toBe('v6は、変更前のテーブルでは申し込みと名簿の表示が失敗します。')
    expect(cellResult('v4', 'must')).toContain('借りない申し込みが失敗します')
    expect(cellRows('v3', 'must')[1][1]).toContain('NotNullViolation')
  })

  it('6段階に分けると抜けもエラーもなく、ほかの進め方では途中で起こる', () => {
    const bad = (plan: keyof typeof phases) => phases[plan].filter((p) => !phaseResult(p).ok).map((p) => p.name)
    expect(bad('steps')).toEqual([])
    expect(bad('skip')).toEqual(['4', '5', '6'])
    expect(bad('once')).toEqual(['1', '2', '3'])
    expect(phases.skip.flatMap((p) => phaseRows(p).flat())).not.toContain('エラー')
    expect(phaseRows(phases.steps[5])).toEqual([
      ['v5', '受け付ける', '双眼鏡', '双眼鏡'],
      ['v6', '受け付ける', '双眼鏡', '双眼鏡'],
    ])
    expect([shown('v3', 'v5'), shown('v5', 'v4'), shown('v6', 'v4')]).toEqual(['（空欄）', '双眼鏡', '（空欄）'])
  })

  it('分割したバックフィルは待たせず、途中から再開できる', () => {
    const once = pickWay('once')
    expect([once.changed, once.locked, once.waited]).toEqual([8000, 20100, true])
    const batches = pickWay('batches')
    expect([batches.locked, batches.quick, batches.stopped!.length, batches.left]).toEqual([1000, true, 3, 0])
    expect(batches.others).toEqual({ 双眼鏡は不要です: 41, 車いすを使います: 12 })
    const read = pickWay('read')
    expect([read.after!.loan_item, read.by_sql!.loan_item]).toEqual(['binoculars', null])
    for (const { value } of ways) {
      const beats = wayBeats(value)
      for (const b of beats) expect(`${b.text}`).not.toMatch(/undefined|NaN/)
      for (let at = 0; at <= beats.length; at++) expect(wayRows(value, at)[0].join()).not.toMatch(/undefined|NaN/)
    }
  })

  it('集計が続くと後のリクエストも待ち、5秒でタイムアウトするとテーブルは変わらない', () => {
    expect(pickLock('wait')).toMatchObject({ before_end: ['waiting', 'waiting'], column: true, blocker: { found: 1 } })
    expect(pickLock('wait').queued).toEqual(Array(3).fill('Waiting for table metadata lock'))
    expect(pickLock('limit')).toMatchObject({ before_end: ['ok', 'ok'], column: false })
    expect(pickLock('limit').error).toContain('LockWaitTimeout')
    for (const { value } of lockWays) for (const b of lockBeats(value)) expect(`${b.code ?? ''}${b.text}`).not.toMatch(/undefined/)
    expect(ddlRows().map((r) => r[1])).toEqual([
      'INSTANT',
      'INSTANT',
      'INPLACE、LOCK=NONE',
      'INPLACE、LOCK=NONE',
      'INPLACE、LOCK=NONE',
      'INPLACE、LOCK=NONE',
      'COPY、LOCK=SHARED',
      'COPY、LOCK=SHARED',
      'COPY、LOCK=SHARED',
    ])
    expect(columnsData.half).toMatchObject({ column: true })
    expect(columnsData.half.again).toContain("Duplicate column name 'loan_item'")
    expect(columnsData.left).toContain('Invalid use of NULL value')
  })
})

describe('第71章の複数台へのデプロイ', () => {
  it('1台を外している間のキャパシティから、処理待ちのリクエスト数とレスポンスタイムを計算する', () => {
    const two = simulate({ servers: '2', batch: '1', arrive: 60 })
    expect(two.phases.map((p) => p.queue)).toEqual([0, 1200, 2400])
    expect(two.ok).toBe(false)
    expect(simulate({ servers: '3', batch: '1', arrive: 60 })).toMatchObject({ ok: true, worst: 0.1 })
    expect(simulate({ servers: '3', batch: '1', arrive: 80 }).ok).toBe(true)
    expect(simulate({ servers: '3', batch: '1', arrive: 90 }).ok).toBe(false)
    expect(simulate({ servers: '3', batch: '2', arrive: 60 }).ok).toBe(false)
    expect(simulate({ servers: '2', batch: '2', arrive: 20 }).worst).toBe(Infinity)
  })

  it('転送先から外さずに更新すると3回とも502が出て、外せばエラーは出ない', () => {
    const straight = stagesOf('straight')
    const drained = stagesOf('drained')
    expect(straight.filter((s) => failures(s)).map((s) => [s.at, s.server, failures(s)])).toEqual([
      ['stopped', 'app01', 4],
      ['stopped', 'app02', 4],
      ['stopped', 'app03', 4],
    ])
    expect(drained).toHaveLength(13)
    expect(drained.reduce((n, s) => n + failures(s), 0)).toBe(0)
    expect([...straight, ...drained].every((s) => asked(s) === 12)).toBe(true)
    // 更新中は2つのバージョンがレスポンスを返し、外したサーバーにはリクエストが届かない。
    expect(new Set(drained[4].answers.map((a) => a.version))).toEqual(new Set(['v6', 'v7']))
    for (const s of drained) expect(s.answers.every((a) => s.servers[a.server as 'app01'].pool)).toBe(true)
    expect(fleetData.css).toEqual({ each: [200, 404, 404], ahead: [200, 200, 200] })
  })

  it('/upはDBの停止を検知できず、/readyは3台とも異常になる', () => {
    const left = (url: '/up' | '/ready') => states.map((s) => health(s.value, url).passed.length)
    expect(left('/up')).toEqual([3, 2, 2, 3])
    expect(left('/ready')).toEqual([3, 2, 2, 0])
    expect(healthResult('db', '/up').text).toContain('募集ページは500')
    expect(healthResult('db', '/ready').ok).toBe(false)
    expect(health('booting', '/up').rows[0].check).toBe(null)
    expect(lateRows[0]).toEqual(['30秒', '2回', '約60秒', '約1,200件'])
  })

  it('KILLでは画面がエラーでも予約が残り、転送先から外して待てばエラーは出ない', () => {
    expect(stops.map((s) => [pickStop(s.value).code, pickStop(s.value).rows])).toEqual([[303, 1], [303, 1], [502, 1]])
    expect(stops.map((s) => pickStop(s.value).during.some((a) => a.code >= 500))).toEqual([false, true, true])
    for (const { value } of stops) for (const b of stopBeats(value)) expect(`${b.code ?? ''}${b.text}`).not.toMatch(/undefined|NaN/)
    expect(stranger).toMatchObject({ retries: 1, sent: [], after: { retries: 0 } })
    expect(stranger.after.sent).toHaveLength(1)
  })

  it('本文に書いた見逃す確率と必要な件数が、計算と合う', () => {
    expect(percent(unseen('0.5', 100))).toBe('61%')
    expect((['0.1', '0.5', '1', '3'] as const).map(needed)).toEqual([2995, 598, 299, 99])
    for (const rate of ['0.1', '0.5', '1', '3'] as const) {
      expect(unseen(rate, needed(rate))).toBeLessThanOrEqual(5)
      expect(unseen(rate, needed(rate) - 1)).toBeGreaterThan(5)
    }
  })
})

describe('第72章の失敗とロールバック', () => {
  it('失敗したタイミングによって、動いているバージョンが違う', () => {
    expect(points.map((p) => failed(p.value).exit)).toEqual([1, 1, 0])
    expect(running(failed('migrate').servers)).toEqual([['v7', 'v7'], ['v7', 'v7'], ['v7', 'v7'], ['v7']])
    expect(running(failed('switch').servers)).toEqual([['v8', 'v8'], ['v7', null], ['v7', 'v7'], ['v8']])
    expect(Object.values(failed('switch').servers).map((s) => s.current)).toEqual(['v8', 'v8', 'v8', 'v8'])
    expect(answering(failed('switch').servers)).toEqual(['v7', 'v8'])
    expect(answering(failed('done').servers)).toEqual(['v8'])
    expect(failed('migrate').columns).toEqual({ entry_code: true, place: false })
    const cell = (point: 'migrate' | 'switch' | 'done') => pointRows(point).map((r) => r[1])
    expect(cell('migrate')[0]).toBe('失敗（events:prepare で中断）')
    expect(cell('migrate').slice(3)).toEqual(['entry_code', 'なし', 'なし'])
    expect(cell('switch').slice(0, 2)).toEqual(['失敗（puma:roll で中断）', 'app02　Pumaの再起動が完了しません'])
    expect(cell('switch').slice(3)).toEqual(cell('done').slice(3))
    expect(cell('done').slice(3)).toEqual([
      'entry_code、place',
      'EntryCodeJobが1件',
      '青木さんへ1通　受付番号A002　変更は8月21日18時まで',
    ])
    expect(aftermath.switch.puma_log).toContain('shared/config/map.yml')
  })

  it('1回目はv7、2回目はv6に戻り、マイグレーションは実行されない', () => {
    expect((['0', '1', '2'] as const).map((n) => rolled(n).servers.app01.current)).toEqual(['v8', 'v7', 'v6'])
    expect((['0', '1', '2'] as const).map((n) => rolled(n).releases)).toEqual([['v6', 'v7', 'v8'], ['v6', 'v7'], ['v6']])
    expect(new Set(running(rolled('1').servers).flat())).toEqual(new Set(['v7']))
    expect(taskRows().map((r) => r.slice(2))).toEqual([
      ['実行する', '実行しない'],
      ['実行する', '実行しない'],
      ['実行する', '実行する'],
      ['実行する', '実行する'],
      ['実行する', '実行する'],
      ['実行しない', '実行する'],
    ])
  })

  it('ロールバックしても、カラム、受付番号、ジョブ、メール、CSSは残る', () => {
    for (const point of ['switch', 'done'] as const)
      expect(leftRows(point).map((r) => r[3])).toEqual([
        '戻った',
        '戻った',
        '変わらない',
        '変わらない',
        '変わらない',
        '別のエラー',
        '変わらない',
      ])
    expect(aftermath.done.rollback.jobs[0].error).toBe('ActiveJob::UnknownJobClassError')
    expect(aftermath.done.rollback.css).toBe('v8')
    expect(leftRows('done')[4][2]).toBe('受付番号A002　変更は8月21日18時まで')
  })

  it('修正版は正しい締め切りを送るが、送信済みのメールは変わらない', () => {
    const find = (point: 'switch' | 'done', label: string) => choiceRows(point).find((r) => r[0] === label)!.slice(1)
    expect(find('done', '森さんへのメール')).toEqual(['届いていない', '受付番号A003　変更は8月20日18時まで'])
    expect(find('switch', '森さんへのメール')).toEqual(['届いていない', '受付番号A003　変更は8月21日18時まで'])
    expect(new Set(find('done', '青木さんへのメール'))).toEqual(new Set(['受付番号A002　変更は8月21日18時まで']))
    expect(find('done', '対応後に登録した予約の受付番号')).toEqual(['なし', 'A004'])
    expect(aftermath.migrate.again.columns).toEqual({ entry_code: true, place: true })
    expect(aftermath.migrate.rollback.servers).toEqual(aftermath.migrate.failed.servers)
  })

  it('確認の結果と連絡メールが、実行記録と合う', () => {
    expect(checkRows().map((r) => r[2])).toEqual(['v7', 'v7', '保存された。受付番号はなし', 'EntryCodeJobが1件', '1人（青木さん）'])
    for (const { value } of readers) for (const { key } of parts) expect(letters[value][key]).toMatch(/。$/)
    expect(letters.aoki.now).toContain(aftermath.done.failed.rows.find((r) => r.name === '青木')!.entry_code)
    // 参加者への連絡メールには、内部の名前を書かない。
    for (const reader of ['aoki', 'mori'] as const)
      expect(parts.map((p) => letters[reader][p.key]).join()).not.toMatch(/v\d|Sidekiq|Puma|rollback/)
  })
})
