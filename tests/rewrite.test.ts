import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import records from '../examples/fee/records.json'
import type { Look } from '../src/labs/ruby/look'
import {
  bookings,
  changed,
  describeLint,
  describeTyping,
  dispatched,
  failedFees,
  fees,
  kinds,
  offenses,
  planned,
  prices,
  resultText,
  uselessLine,
} from '../src/labs/ruby/rewrite'
import { play, playAll, printed, prose } from './ruby'

const text = prose('src/chapters/ruby/Rewrite.tsx')
const file = (path: string) => readFileSync(`examples/fee/${path}`, 'utf8')
const line = (code: string, n: number) => code.split('\n')[n - 1].trim()

describe('第36章　読みにくいコードを書き直す', () => {
  let paid: Record<keyof typeof fees.scripts, Look>
  let made: Record<keyof typeof kinds.scripts, Look>
  let shown: Record<keyof typeof bookings.scripts, Look>
  beforeAll(async () => {
    ;[paid, made, shown] = await Promise.all([playAll(fees), playAll(kinds), playAll(bookings)])
  }, 90000)
  /** 決めた金額と違う欄 */
  const wrong = (look: Look) =>
    prices(look).flatMap(({ name, cells }) => cells.flatMap((c, i) => (c.same ? [] : [`${name}${i} ${c.got}`])))

  it('決めた金額は、RSpecの表と同じ', () => {
    const rows = [...file('fee_spec.rb').matchAll(/\["(\w+)",\s+(\w+),\s+(\w+),\s+(\d+)\]/g)].map(([, ...row]) => row.join(' '))
    const conditions = ['false false', 'true false', 'false true', 'true true']
    expect(rows).toEqual(planned.flatMap((p) => p.yen.map((yen, i) => `${p.kind} ${conditions[i]} ${yen}`)))
  })

  it('条件を加えると学生の早期だけが変わり、書き直すと12通りとも合う', async () => {
    expect(prices(paid.before).map((r) => r.cells.length)).toEqual([4, 4, 4])
    expect(wrong(paid.before)).toEqual(['高校生以下0 2000', '高校生以下1 1800', '高校生以下2 2500', '高校生以下3 2300'])
    expect(wrong(paid.added)).toEqual(['学生1 1800', '学生3 2300'])
    expect([paid.guard, paid.table].flatMap(wrong)).toEqual([])
    const { before, added, guard, table } = fees.scripts
    expect([line(before.code, 3), line(added.code, 3), line(added.code, 9)]).toEqual([
      'if kind == "student"',
      'if kind == "child"',
      'if kind == "student"',
    ])
    expect(line(guard.code, 7)).toBe('return 0 if kind == "child"')
    const { before: b, added: a, early_return: e, table: t } = records.fees
    expect([b, a, e, t].map((r) => [r.total, r.failed.length])).toEqual([[12, 4], [12, 2], [12, 0], [12, 0]])
    expect(b.failed.every(([name]) => name.startsWith('child'))).toBe(true)
    expect(failedFees('added')).toContain('student、早期 true、レンタル false なら900円\n  expected: 900\n       got: 1800')
    // 表にない種類と、小数を掛けた場合
    const unknown = '\nputs fee("senior", early: false, camera: false)'
    expect(printed(await play(fees, before.code + unknown))).toEqual(['2000'])
    expect((await play(fees, table.code + unknown)).error?.name).toBe('KeyError')
    const float = await play(fees, table.code.replace('price * 9 / 10', 'price * 0.9') + '\np 90 * 0.7, (90 * 0.7).floor, 90 * 7 / 10')
    expect(wrong(float)).toContain('一般1 1800.0')
    expect(printed(float)).toEqual(['62.99999999999999', '62', '63'])
  }, 60000)

  it('種類ごとの値の書き方で、書き忘れたときの結果が変わる', async () => {
    expect(printed(made.cases)).toEqual(['高校生以下　0円', '持ち物　'])
    const { cases, table, classes } = kinds.scripts
    expect(line(cases.code, 12)).toBe('def document(kind)')
    expect(cases.code.match(/"student"/g)).toHaveLength(3)
    expect(made.table.error).toEqual({ name: 'ArgumentError', text: 'missing keyword: :document', line: 9 })
    expect(printed(await play(kinds, table.code.replace('price: 0\n', 'price: 0, document: "生徒手帳"\n')))).toEqual([
      '高校生以下　0円',
      '持ち物　生徒手帳',
    ])
    expect(line(table.code, 10)).toBe('label: "高校生以下", price: 0')
    expect(line(classes.code, 16)).toBe('yen = kind.fee(10, early: true)')
    expect(dispatched(made.classes)).toEqual([
      ['1回目', 'Personal の fee（2行目）', '18000'],
      ['2回目', 'Personal の fee（2行目）', '9000'],
      ['3回目', 'Group の fee（8行目）', '12000'],
    ])
    expect(dispatched(shown.inherit)).toEqual([])
    expect(printed(shown.inherit)).toEqual(['持ち物　なし', 'レンタル　なし'])
    expect(printed(shown.delegate)).toEqual(['持ち物　なし', 'レンタル　あり'])
    expect(printed(shown.card)).toEqual(['青木 葵 さん（学生、カメラあり）', '青木 葵'])
    // クラスに項目を書き忘れると、呼び出したときに例外が発生する。
    const { inherit } = bookings.scripts
    const missing = await play(bookings, `${inherit.code.split('\n').slice(0, 11).join('\n')}\nputs StudentBooking.new("青木 葵").badge`)
    expect(missing.error?.name).toBe('NoMethodError')
  }, 60000)

  it('変更した場所の数と、委譲の記録', () => {
    const ways = ['cases', 'table', 'classes'] as const
    expect(ways.map((w) => changed('more_kinds', w))).toEqual(['3か所、3行', '1か所、2行', '2か所、8行'])
    expect(ways.map((w) => changed('more_items', w))).toEqual(['1か所、8行', '2か所、4行', '3か所、3行'])
    expect(records.delegate).toEqual([
      '学生証',
      'ActiveSupport::DelegationError: document delegated to kind, but kind is nil',
      'nil',
    ])
    expect(records.card).toEqual(['青木 葵 さん（学生、カメラあり）', '青木 葵', '学生'])
  })

  it('RuboCopの指摘、自動修正、テストの結果', () => {
    expect(offenses('check').map((o) => [o.line, o.level, o.cop])).toEqual([
      ['1', 'C', 'Style/FrozenStringLiteralComment'],
      ['3', 'C', 'Style/StringLiterals'],
      ['4', 'C', 'Style/StringLiterals'],
      ['5', 'W', 'Lint/UselessAssignment'],
      ['5', 'C', 'Style/StringLiterals'],
    ])
    expect(uselessLine.split('\n')).toHaveLength(3)
    expect(uselessLine).toMatch(/^app\/models\/receipt\.rb:5:5: W: \[Correctable\]/)
    expect(records.rubocop.safe.patch).toContain('\n-    rental = ')
    expect(records.rubocop.safe.patch).toContain('\n+    "（カメラのレンタルを含む）" if camera')
    expect(records.rubocop.all.patch).toContain('+# frozen_string_literal: true')
    expect(records.rubocop.all.spec.failed.map(([, error]) => error)).toEqual(['FrozenError'])
    expect((['check', 'safe', 'all', 'fixed', 'todo'] as const).map(describeLint)).toEqual([
      '指摘は5件です。テストは1件成功しました。',
      '4件を自動で修正し、残りは1件です。テストは1件成功しました。',
      '6件を自動で修正し、残りは0件です。テストは1件失敗しました。',
      '指摘は0件です。テストは2件とも成功しました。',
      '指摘は0件です。テストは1件成功しました。',
    ])
    const todo = records.rubocop.todo
    expect(todo['.rubocop.yml']).toMatch(/^inherit_from: \.rubocop_todo\.yml/)
    expect(todo['.rubocop_todo.yml']).toContain('Style/StringLiterals:\n  EnforcedStyle: single_quotes')
  })

  it('Steepの指摘と、同じコードを動かした結果', async () => {
    const { prototype, typed, handled, form, converted } = records.steep
    expect([prototype, typed].map((r) => r.result)).toEqual(Array(2).fill("NoMethodError: undefined method 'fee' for nil"))
    expect(prototype.output).toBe('No type error detected.')
    expect(prototype.sig).toContain('def search: (untyped name) -> untyped')
    expect(typed.sig).toContain('def search: (String) -> Kind?')
    expect(typed.output).toMatch(/^lib\/fees\.rb:23:17: \[error\] Type `\(::Kind \| nil\)` does not have method `fee`/)
    expect(line(file('types/lib/fees.rb'), 23)).toBe('search(name).fee(people)')
    expect(handled.result).toBe('ArgumentError: 不明な種類: シニア')
    expect(form.output).toContain('Cannot pass a value of type `::String` as an argument of type `::Integer`')
    expect(form.result).toBe(JSON.stringify('3'.repeat(2000)))
    expect(resultText('form')).toMatch(/^"3{24}…"（2,000文字の文字列）$/)
    expect(converted).toMatchObject({ output: 'No type error detected.', result: '6000' })
    expect(records.strict.output).toMatch(/^lib\/fee_form\.rb:4:6: \[error\] Cannot pass a value of type `\(::String \| nil\)`/)
    expect(line(file('types/converted/lib/fee_form.rb'), 4)).toBe('params["name"],')
    expect((['prototype', 'typed', 'handled', 'form', 'converted'] as const).map(describeTyping)).toEqual([
      'Steepは間違いを見つけていません。動かすと NoMethodError が発生します。',
      'Steepが間違いを1件見つけました。動かすと NoMethodError が発生します。',
      'Steepは間違いを見つけていません。動かすと ArgumentError が発生します。',
      'Steepが間違いを1件見つけました。動かしても例外は発生せず、数字の並んだ文字列が返ります。',
      'Steepは間違いを見つけていません。動かすと 6,000円になります。',
    ])
    expect((await play(kinds, 'Integer("3人")')).error?.name).toBe('ArgumentError')
    expect(text).toContain('No type error detected')
  }, 30000)
})
