import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import records from '../examples/reservation_split/records.json'
import {
  accidents,
  amount,
  applications,
  countOf,
  describePlan,
  describeShare,
  describeStyle,
  failedNotes,
  limited,
  mishaps,
  noteTotals,
  plans,
  repeated,
  runShare,
  runTransfer,
  scopeRun,
  scopes,
  shares,
  speakers,
  touched,
  tryScope,
  added,
} from '../src/labs/design/wordBoundaries'
import { prose } from './ruby'

const text = prose('src/chapters/design/WordBoundaries.tsx')

describe('第94章　業務の言葉でモデルの境界を決める', () => {
  it('3人が数えた件数は、同じ11件から計算したもの', () => {
    expect(speakers.map((s) => countOf(s.value))).toEqual([9, 6, 7])
    expect(amount).toBe(3000)
    expect(text).toContain('「9件です。残りは1席です」')
    expect(text).toContain('「6件です。3,000円を受け取っています」')
    expect(text).toContain('「7人です。名札を7枚用意しました」')
    for (const { value } of speakers) {
      const rows = applications(value)
      expect(rows).toHaveLength(11)
      expect(rows.filter((r) => r.counted)).toHaveLength(countOf(value))
      expect(rows.every((r) => r.booking && r.payment)).toBe(true)
    }
    // 会計だけが数える、キャンセルした1件と、会計だけが数えない、当日払いの2人
    const paid = applications('money')
    expect(paid.filter((r) => r.counted && r.booking === 'キャンセル').map((r) => r.payment)).toEqual(['返金待ち'])
    expect(paid.filter((r) => r.payment === '当日払い')).toHaveLength(2)
    expect(applications('seats').filter((r) => r.booking === '仮予約')).toHaveLength(2)
    // 予約のIDを読み込まずに、サブクエリで数える
    expect(records.words.counted.money.sql).toContain('IN (SELECT reservations.id FROM reservations')
  })

  it('一緒に変更する範囲ごとの、3つの操作の結果', () => {
    expect(scopes.map((s) => tryScope(s.value).map((r) => r.fit))).toEqual([
      [false, false, true],
      [true, true, true],
      [true, true, false],
    ])
    expect(scopeRun('one', 'arrive').results.desk).toContain("Receipt name can't be blank")
    expect(scopeRun('one', 'overlap').results).toEqual({ guide: 'ok', accountant: 'ActiveRecord::StaleObjectError' })
    expect(scopeRun('each', 'last_seat').seats).toBe(11)
    expect(text).toContain('10席のイベントに、11件の予約が入りました')
    expect(limited.arrive).toBe('ok')
    expect(limited.receipt).toContain('RecordInvalid')
    expect(touched).toEqual({ before: 0, after: 1, save: 'ActiveRecord::StaleObjectError' })
  })

  it('3つの処理を呼び出す方法と、途中で失敗したときに残るもの', () => {
    const last = (way: (typeof shares)[number]['value'], trouble: (typeof mishaps)[number]['value']) => runShare(way, trouble).at(-1)!
    expect(shares.map((s) => mishaps.map((m) => last(s.value, m.value).fit))).toEqual([
      [true, true, true],
      [true, false, false],
      [true, true, true],
    ])
    // 確定の処理の中で呼ぶと、解説員を登録するまで仮予約のまま
    expect(runShare('direct', 'error').map((r) => r.booking)).toEqual(['仮予約', '仮予約', '確定'])
    expect(runShare('after', 'error').at(-1)!.parts).toEqual(['作成した', 'ない', 'ない'])
    expect(runShare('after', 'stop').at(-1)!.parts).toEqual(['ない', 'ない', 'ない'])
    expect(runShare('saved', 'error').map((r) => r.parts)).toEqual([
      ['処理待ち', '処理待ち', '処理待ち'],
      ['作成した', '処理待ち', '送信予定に入れた'],
      ['作成した', '追加した', '送信予定に入れた'],
    ])
    expect(repeated).toBe('ActiveRecord::RecordNotUnique')
    expect(added).toEqual({ before: [2], after: [1, 2] })
    for (const s of shares) for (const m of mishaps) expect(describeShare(s.value, m.value)).toBeTruthy()
  })

  it('振り替えの進め方ごとに、最後に残る席と資料代', () => {
    const end = (plan: (typeof plans)[number]['value'], accident: (typeof accidents)[number]['value']) => runTransfer(plan, accident).at(-1)!
    expect(plans.map((p) => accidents.map((a) => end(p.value, a.value).fit))).toEqual([
      [true, false, true, false],
      [true, true, false, true],
      [true, true, true, true],
    ])
    expect(end('early', 'declined')).toMatchObject({ from: 'キャンセル', to: '仮予約', fee: '拒否された' })
    expect(end('late', 'stop')).toMatchObject({ from: '確定', to: '確定', fee: '請求済み' })
    expect(end('saved', 'stop')).toMatchObject({ from: 'キャンセル', to: '確定', step: '完了' })
    expect(end('saved', 'lost')).toMatchObject({ from: '確定', to: 'キャンセル', fee: '返金済み', step: '取り消し済み' })
    for (const p of plans) for (const a of accidents) expect(describePlan(p.value, a.value)).toBeTruthy()
  })

  it('お知らせの2つの書き方の行数と、終了日を足した変更', () => {
    const [plain, layered] = [noteTotals('plain'), noteTotals('layered')]
    expect(plain).toEqual({ files: 4, lines: 37, edited: 5, added: 13, removed: 2 })
    expect(layered).toEqual({ files: 11, lines: 84, edited: 9, added: 27, removed: 11 })
    expect(describeStyle('layered')).toBe('11ファイル84行で作り、終了日を足すために9ファイルを直しました。')
    expect(failedNotes('plain')).toEqual([])
    expect(failedNotes('layered')).toEqual(['エラーのときも、入力した文を編集画面に残す'])
    // 終了日を順番に渡す5つのクラス
    const passes = records.notes.layered.change.filter((c) => /commands|domain|repositories/.test(c.file))
    expect(passes).toHaveLength(5)
  })

  it('記録に、パスや手元の情報を残していない', () => {
    expect(readFileSync('examples/reservation_split/records.json', 'utf8')).not.toMatch(/\/home\/|\/tmp\/|root@/)
  })
})
