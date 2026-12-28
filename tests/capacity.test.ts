import { beforeAll, describe, expect, it } from 'vitest'
import initSqlJs, { type SqlJsStatic } from 'sql.js'
import { readFileSync } from 'node:fs'
import { compareSeats, firstTickets, judgeSteps, pickCount, roster, seatData, seatQueries, seatSetup, toggle } from '../src/labs/seats'
import {
  duplicateData,
  hasIndex,
  keyColumns,
  matchers,
  moments,
  pickLookup,
  receive,
  repairPresets,
  repairSetup,
  repairView,
  surprises,
  trial,
  trialSetup,
  trialSteps,
} from '../src/labs/duplicates'
import { runSteps } from '../src/labs/sqlSteps'
import {
  commitData,
  historyData,
  commitSteps,
  describeNotice,
  groupSql,
  outcomes,
  pickNotice,
  pickScope,
  pickStop,
  pickTrail,
  pickWay,
  trails,
  txViews,
  unexplained,
} from '../src/labs/commit'
import {
  cancelMoments,
  cancelWays,
  choices,
  describeRead,
  levels,
  lockingData,
  methods,
  orderMoments,
  pickCancel,
  pickRead,
  playEdits,
  readVersion,
  reopen,
  saveGuide,
  scenes,
  startEditing,
  tidy,
  tried,
  typeGuide,
  versions,
} from '../src/labs/locking'

let SQL: SqlJsStatic
beforeAll(async () => {
  SQL = await initSqlJs()
})
const text = (rows: unknown[][]) => rows.map((r) => r.map((v) => String(v ?? 'NULL')))

describe('第37章の残席数', () => {
  const run = (label: string, tickets = firstTickets) =>
    runSteps(SQL, seatSetup(tickets), [seatQueries.find((q) => q.label === label)!.sql])[0]

  it('ボタンで選べるSQLは、SQLiteとMySQLで同じ結果になる', () => {
    expect(seatData.queries).toHaveLength(seatQueries.length)
    for (const { label, columns, rows } of seatData.queries)
      expect(run(label).tables).toEqual([{ columns, values: text(rows) }])
  })

  it('予約のステータスをどう変えても、正しい2つのSQLだけが名簿と一致する', () => {
    const wrong = { すべての予約を引く: 0, WHEREで予約中に絞り込む: 0, 変更履歴も結合する: 0 }
    for (let bits = 0; bits < 16; bits++) {
      const tickets = firstTickets.reduce((all, t, i) => (bits & (1 << i) ? toggle(all, t.id) : all), firstTickets)
      for (const right of ['ONで予約中に絞り込む', '重複を除いて数える'])
        expect(compareSeats(run(right, tickets).tables[0], tickets)).toEqual([])
      for (const label of Object.keys(wrong) as (keyof typeof wrong)[])
        // 全員がキャンセルすると、WHEREの結果は0行になり、比べる値もない。
        if (compareSeats(run(label, tickets).tables[0], tickets)?.length !== 0) wrong[label]++
    }
    // 予約がすべて confirmed のときだけ、最初のSQLの間違いに気づけない。
    expect(wrong).toEqual({ すべての予約を引く: 15, WHEREで予約中に絞り込む: 16, 変更履歴も結合する: 8 })
  })

  it('比べるカラムがない結果や、空の結果を区別する', () => {
    expect(compareSeats(run('2つのテーブルを結合する').tables[0], firstTickets)).toBeUndefined()
    expect(compareSeats(undefined, firstTickets)).toBeUndefined()
    expect(runSteps(SQL, seatSetup(firstTickets), ['', 'SELECT * FROM missing', 'SELECT 1 AS n'])).toMatchObject([
      { error: '実行するSQLを入力してください。' },
      { error: 'no such table: missing' },
      { tables: [{ columns: ['n'], values: [['1']] }] },
    ])
  })

  it('Railsの書き方ごとのSQLの本数と、満席の判定が記録と一致する', () => {
    expect([3, 30].map((n) => (['each', 'group', 'where', 'on'] as const).map((w) => pickCount(w, n).total))).toEqual([
      [4, 2, 1, 1],
      [31, 2, 1, 1],
    ])
    expect(pickCount('where', 3).result.map(([id]) => id)).toEqual([7, 8])
    expect(pickCount('on', 3).result.map(([, n]) => n)).toEqual(roster(firstTickets).map((e) => e.names.length))
    expect(judgeSteps('==').at(-1)).toMatchObject({ status: 303, capacity: 2, remaining: 0 })
    expect(judgeSteps('==').at(-1)!.roster).toHaveLength(4)
    expect(judgeSteps('>=').at(-1)).toMatchObject({ status: 409, capacity: 2, remaining: 0 })
    expect(judgeSteps('>=').at(-1)!.roster).toHaveLength(3)
  })
})

describe('第38章の二重予約', () => {
  it('5件の申し込みをルールどおりに判定できるのは、会員IDとイベントIDの組み合わせだけ', () => {
    const mistakes = matchers.map((m) => receive(m.value).flatMap((s, i) => (s.accepted === s.accept ? [] : [i + 1])))
    expect(mistakes).toEqual([[3], [5], [4], []])
    expect(receive('both').map((s) => s.first)).toEqual([1, 1, 1, 4, 5])
  })

  it('ユニークにするカラムの32通りで、SQLiteとMySQLが同じ操作をエラーにする', () => {
    expect(duplicateData.keys).toHaveLength(2 ** keyColumns.length)
    for (const { columns, results, rows } of duplicateData.keys) {
      const steps = runSteps(SQL, trialSetup(columns), trialSteps)
      expect(steps.slice(0, -1).map((s) => !s.error), columns.join()).toEqual(results)
      // 申し込み直しがエラーになると、次のキャンセルには対象の行がない。
      expect(steps[7].changed === 0, columns.join()).toBe(!steps[7].error && !!steps[6].error)
      expect(steps.at(-1)!.tables[0].values.map((r) => [r[0], r[4]])).toEqual(text(rows))
    }
    const wrong = (...columns: string[]) => surprises(runSteps(SQL, trialSetup(columns), trialSteps))
    expect(wrong('event_id', 'account_id')).toEqual([7, 9])
    expect(wrong('event_id', 'account_id', 'status')).toEqual([8, 9])
    expect(wrong('event_id', 'confirmed_account_id')).toEqual([])
    expect(wrong('event_id', 'name', 'confirmed_account_id')).toEqual([3])
    expect(trial.steps).toHaveLength(9)
  })

  it('インデックスの先頭のカラムから条件がそろうときだけ、読む行が減る', () => {
    expect((['none', 'event', 'both'] as const).map((i) => (['both', 'event', 'account'] as const).map((q) => pickLookup(i, q).read))).toEqual([
      [10000, 10000, 10000],
      [100, 100, 10000],
      [1, 100, 10000],
    ])
  })

  it('同時に届いた2つのリクエストのSQLを、待ちも含めて実行順に並べる', () => {
    const order = (guard: 'validation' | 'index', together: boolean) =>
      moments(guard, together).map((m) => m.who + ' ' + m.sql.split(' ')[0] + (m.state === 'done' ? '' : ' ' + m.state))
    expect(order('validation', false)).toEqual(['A BEGIN', 'A SELECT', 'A INSERT', 'A COMMIT', 'B BEGIN', 'B SELECT', 'B ROLLBACK'])
    expect(order('validation', true)).toEqual(['A BEGIN', 'A SELECT', 'B BEGIN', 'B SELECT', 'A INSERT', 'B INSERT', 'A COMMIT', 'B COMMIT'])
    expect(order('index', false)).toEqual(['A SELECT', 'A BEGIN', 'A INSERT', 'A COMMIT', 'B SELECT'])
    expect(order('index', true)).toEqual([
      'A SELECT',
      'B SELECT',
      'A BEGIN',
      'A INSERT',
      'B BEGIN',
      'B INSERT waiting',
      'A COMMIT',
      'B INSERT refused',
      'B ROLLBACK',
      'B SELECT',
    ])
    expect(duplicateData.races.map((r) => r.rows.length)).toEqual([1, 2, 1, 1])
  })

  it('重複を修正してからならユニークインデックスを追加でき、次の重複はエラーになる', () => {
    const sql = Object.fromEntries(repairPresets)
    const steps = runSteps(SQL, repairSetup, [
      sql['ユニークインデックスを追加'],
      sql['重複を検索'],
      sql['重複した予約を表示'],
      sql['2をキャンセル'],
      sql['ユニークインデックスを追加'],
      sql['もう一度申し込む'],
      repairView,
      hasIndex,
    ])
    expect(steps.map((s) => !s.error)).toEqual([false, true, true, true, true, false, true, true])
    expect(steps[1].tables[0].values).toEqual([['7', '2', '2']])
    expect(steps[6].tables[0].values.map((r) => r[4])).toEqual(['confirmed', 'cancelled', 'confirmed', 'confirmed'])
    expect(steps[7].tables[0].values).toEqual([['1']])
  })
})

describe('第39章のトランザクション', () => {
  it('トランザクションを分けたときだけ、処理を中断すると理由のないキャンセルが残る', () => {
    const bad = (kind: 'loose' | 'together', blank: boolean) =>
      pickStop(kind, blank).steps.map((s) => unexplained(s.left)).filter(Boolean).length
    expect([bad('loose', false), bad('loose', true), bad('together', false), bad('together', true)]).toEqual([3, 1, 0, 0])
  })

  it('SQLを実行する順番ごとの結果が、SQLiteとMySQLで一致する。トランザクションの外のROLLBACKと、2回続けたBEGINだけ違う', () => {
    const sql: Record<string, string> = commitSteps.sql
    const run = (order: string[]) => {
      const steps = runSteps(SQL, commitSteps.table, [...order.map((name) => sql[name]), ...txViews])
      const [names, changes] = steps.slice(-2)
      return {
        order,
        results: steps.slice(0, order.length).map((s) => !s.error),
        status: names.tables[0].values[2][2],
        changes: changes.tables[0]?.values.length ?? 0,
      }
    }
    expect(commitData.orders).toHaveLength(9)
    for (const record of commitData.orders.slice(0, -2)) expect(run(record.order)).toEqual(record)
    // SQLiteでは、トランザクションの外で実行したROLLBACKがエラーになる。残る行はMySQLと同じ。
    const outside = commitData.orders.at(-2)!
    expect(outside.order).toEqual(['begin', 'update', 'commit', 'rollback'])
    expect(run(outside.order)).toEqual({ ...outside, results: [true, true, true, false] })
    const last = commitData.orders.at(-1)!
    expect(last).toMatchObject({ order: ['begin', 'update', 'begin', 'rollback'], status: 'cancelled' })
    expect(run(last.order)).toMatchObject({ results: [true, true, false, true], status: 'confirmed' })
  })

  it('例外がブロックの外に伝わったときだけロールバックされ、Rubyのオブジェクトの値は戻らない', () => {
    expect((['outside', 'inside', 'quiet', 'rollback'] as const).map((w) => pickWay(w).row)).toEqual([
      'confirmed',
      'cancelled',
      'cancelled',
      'confirmed',
    ])
    expect(new Set(commitData.ways.map((w) => w.ruby))).toEqual(new Set(['cancelled']))
  })

  it('範囲の選び方ごとに、発行されたSQLをトランザクションに分ける', () => {
    const ends = (scope: 'each' | 'whole', blank: number) => groupSql(pickScope(scope, blank).first.sql).map((g) => g.end)
    expect(ends('each', 0)).toEqual(['COMMIT', undefined, 'COMMIT', 'COMMIT', 'COMMIT'])
    expect(ends('each', 2)).toEqual(['COMMIT', undefined, 'COMMIT'])
    expect(ends('whole', 0)).toEqual(['COMMIT'])
    expect(ends('whole', 2)).toEqual(['ROLLBACK'])
    for (const { scope, first, again } of commitData.scopes) {
      const left = (r: typeof first) => r.tickets.filter((t) => t.status === 'confirmed').length
      if (scope === 'whole' && first.error) expect([first.called_off, left(first)]).toEqual([false, 3])
      if (again) expect([again.called_off, left(again)]).toEqual([true, 0])
    }
  })

  it('コミットの後に通知すれば、キャンセルされていない予約を通知することはない', () => {
    const good = (timing: 'saving' | 'committed') => outcomes.map((o) => describeNotice(timing, o.value).good)
    expect(good('saving')).toEqual([true, false, false, false])
    expect(good('committed')).toEqual([true, true, false, true])
    for (const o of outcomes) {
      const { sent, status } = pickNotice('committed', o.value)
      if (sent.length) expect(status).toBe('cancelled')
    }
  })

  it('コールバックを呼び出さない書き方で取り消すと、PaperTrailの履歴が残らない', () => {
    expect(trails.filter((t) => !pickTrail(t.value).kept).map((t) => t.value)).toEqual(['columns', 'all', 'delete'])
    const last = (way: (typeof trails)[number]['value']) => pickTrail(way).versions.at(-1)!
    expect(['screen', 'console', 'named', 'destroy'].map((w) => last(w as 'screen').whodunnit)).toEqual(['9', null, '田中', '9'])
    for (const { value, result } of trails) {
      const { sql, row, versions, kept } = pickTrail(value)
      // 履歴の行は、予約の変更と同じトランザクションで追加される。残るのは変更する前の値。
      expect(sql.includes('INSERT INTO versions')).toBe(kept)
      if (kept) expect([sql[0], sql.at(-1), versions[1].object!.status]).toEqual(['BEGIN', 'COMMIT', 'confirmed'])
      if (row) expect(row).toEqual({ status: 'cancelled', touched: kept })
      expect(/残りました/.test(result)).toBe(kept)
    }
    expect(historyData.ways.failed).toMatchObject({ row: { status: 'confirmed' }, versions: [{ event: 'create' }] })
    expect(historyData.restored).toEqual({ id: 3, status: 'confirmed' })
    expect(historyData.expired).toEqual(historyData.ways.all)
  })
})

describe('第41章の競合を防ぐ方法', () => {
  it('キャンセルの3つの方法はどれも待ち、待った後に確認すれば履歴は1件になる', () => {
    for (const { value } of cancelWays) {
      const waiting = cancelMoments(value).filter((m) => m.state === 'waiting')
      expect(waiting.map((m) => m.who)).toEqual(['B'])
      expect(pickCancel(value).changes).toHaveLength(value === 'read' ? 2 : 1)
    }
    const short = (m: { who: string; sql: string; state: string }) => m.who + ' ' + m.sql.split(' ')[0] + ' ' + m.state
    expect(orderMoments('early').map(short).slice(6, 10)).toEqual([
      'B SELECT waiting',
      'A INSERT done',
      'A COMMIT done',
      'B SELECT done',
    ])
  })

  it('編集画面のステータスコード、SQL、保存した行が、Railsの実行記録と一致する', () => {
    for (const record of lockingData.edits) {
      const played = playEdits(record.sends_version)
      expect(played.log.map((l) => [l.status, l.sql])).toEqual(record.steps.map((s) => [s.status, tidy(s.sql[0])]))
      expect(played.row).toEqual(record.steps.at(-1)!.row)
    }
  })

  it('内容が同じでも lock_version が古ければ409を返し、開き直せば保存できる', () => {
    const conflicted = playEdits(true)
    const same = typeGuide(typeGuide(conflicted, 'pc', 'belongings', '懐中電灯と上着'), 'pc', 'meeting_place', '正門前')
    expect(saveGuide(same, 'pc', true).log.at(-1)!.status).toBe(lockingData.same['0'])
    const opened = reopen(conflicted, 'pc')
    expect(saveGuide(opened, 'pc', true).log.at(-1)!.status).toBe(lockingData.same['1'])
    expect(saveGuide(typeGuide(opened, 'pc', 'meeting_place', '東門'), 'pc', true).row).toEqual({
      meeting_place: '東門',
      belongings: '懐中電灯と上着',
      lock_version: 2,
    })
    const quoted = saveGuide(typeGuide(startEditing(), 'pc', 'belongings', "it's"), 'pc', true)
    expect(quoted.log[0].sql).toContain("belongings = 'it''s'")
  })

  it('どの分離レベルでも、件数の説明が実行記録の値と一致する', () => {
    const plain = (level: (typeof levels)[number]['value']) =>
      pickRead(level, true).steps.filter((s) => s.sql.startsWith('SELECT')).map((s) => s.value)
    expect(plain('REPEATABLE READ')).toEqual([2, 2, 2, 3, 2, 3])
    expect(plain('READ COMMITTED')).toEqual([2, 2, 3, 3, 3, 3])
    expect(plain('READ UNCOMMITTED')).toEqual([2, 3, 3, 3, 3, 3])
    for (const { level, early, steps } of lockingData.reads)
      for (const [i, s] of steps.entries()) {
        const said = describeRead(level as (typeof levels)[number]['value'], early, i)
        if (s.value !== null) expect(said).toContain(s.value + '件')
      }
    expect(describeRead('READ UNCOMMITTED', true, 4)).toContain('コミットしていない予約まで')
    expect(describeRead('REPEATABLE READ', true, 6)).toContain('最初のSELECTの時点')
  })

  it('行のどの時点の内容を読み取るかが、12通りともMySQLの実行記録と一致する', () => {
    expect(lockingData.versions).toHaveLength(12)
    for (const { at, lock, committed, row, waited } of lockingData.versions) {
      const read = readVersion({ at: String(at) as '0' | '1' | '2', lock, committed })
      expect([versions[read.index].name, versions[read.index].status, read.waited]).toEqual([...row, waited])
    }
  })

  it('場面と方法の9通りに説明があり、実行記録の件数を表示する', () => {
    const records = scenes.flatMap((s) => methods.map((m) => tried(s.value, m.value)))
    for (const s of scenes) for (const m of methods) expect(choices[s.value][m.value].note).not.toBe('')
    expect(records.map((r) => r.match(/(\d+)件でした|409/)?.[0] ?? '')).toEqual([
      '1件でした',
      '1件でした',
      '',
      '',
      '',
      '409',
      '3件でした',
      '3件でした',
      '3件でした',
    ])
  })
})

it('実行記録に、パスワードなどの機密情報や作業用のパスを残さない', () => {
  for (const file of ['seats', 'duplicates', 'commit', 'paper_trail', 'locking'])
    expect(readFileSync(`examples/${file}/records.json`, 'utf8')).not.toMatch(/\/home\/|\/tmp\/|password|_booking|authenticity/)
})
