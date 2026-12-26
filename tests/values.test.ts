import { beforeAll, describe, expect, it } from 'vitest'
import records from '../examples/period/records.json'
import { describeFind } from '../src/labs/ruby/finding'
import { returns, shapeText, type Look } from '../src/labs/ruby/look'
import { durations, equality, frozen, overlaps, questions } from '../src/labs/ruby/values'
import { play, playAll, printed, prose } from './ruby'

const text = prose('src/chapters/ruby/Values.tsx')

describe('第34章　値を表すクラスを作る', () => {
  let pass: Record<keyof typeof durations.scripts, Look>
  let same: Record<keyof typeof equality.scripts, Look>
  let range: Record<keyof typeof overlaps.scripts, Look>
  let fixed: Record<keyof typeof frozen.scripts, Look>
  beforeAll(async () => {
    ;[pass, same, range, fixed] = await Promise.all([playAll(durations), playAll(equality), playAll(overlaps), playAll(frozen)])
  }, 90000)

  it('時刻の渡し方のコードは、本文のとおりの結果になる', () => {
    expect(printed(pass.position)).toEqual(['開催時間 -2時間'])
    expect(shapeText(returns(pass.position.events)[0].args.starts_at)).toBe('21:00')
    expect([pass.keyword, pass.fallback, pass.swapped].flatMap(printed)).toEqual(['開催時間 2時間', '開催時間 2時間', '開催時間 -2時間'])
    expect(pass.omitted.error).toEqual({ name: 'ArgumentError', text: 'missing keyword: :ends_at', line: 1, from: 6 })
    expect(printed(pass.struct)).toEqual(['nil'])
    expect(pass.struct.error).toEqual({ name: 'NoMethodError', text: "undefined method '-' for nil", line: 5 })
    expect(shapeText(pass.struct.vars.period)).toBe('Period(starts_at: 19:00, ends_at: nil)')
    expect(pass.data.error).toEqual({ name: 'ArgumentError', text: 'missing keyword: :ends_at', line: 3 })
    expect([pass.checked.out[0].line, ...printed(pass.checked)]).toEqual([12, '2.0'])
    expect(pass.checked.error).toEqual({ name: 'ArgumentError', text: '終了が開始以前です', line: 4, from: 13 })
  })

  it('値の比べ方の表は、クラスの書き方で変わる', () => {
    const results = (look: Look) => look.events.filter((e) => e.t === 'fact').map((e) => (e as { value: string }).value)
    expect(questions).toEqual(['a == b', 'a.equal?(b)', 'a.eql?(b)', 'a.hash == b.hash', '[a, b].uniq.size', '{ a => "受付1" }[b]'])
    expect(results(same.plain)).toEqual(['false', 'false', 'false', 'false', '2', 'nil'])
    expect(results(same.equal)).toEqual(['true', 'false', 'false', 'false', '2', 'nil'])
    expect(results(same.hash)).toEqual(['true', 'false', 'true', 'true', '1', '"受付1"'])
    expect(results(same.data)).toEqual(results(same.hash))
  })

  it('範囲と大小の比べ方は、本文のとおりの結果になる', async () => {
    expect([range.closed, range.open, range.period].map(printed)).toEqual([['true', 'true'], ['false', 'false'], ['true']])
    expect(printed(range.min)).toEqual(['-1'])
    expect(range.min.error).toEqual({ name: 'ArgumentError', text: 'comparison of Period with Period failed', line: 6 })
    expect([range.start, range.both].map(printed)).toEqual([['true', '2'], ['false', 'true']])
    const { code } = overlaps.scripts.period
    expect(code).toContain('at(20, 30)')
    expect(printed(await play(overlaps, code.replace('at(20, 30)', 'at(21)')))).toEqual(['false'])
  }, 30000)

  it('配列と文字列の変更は、本文のとおりの結果になる', () => {
    const more = (n: number) => `["双眼鏡", "三脚"${', "その他"'.repeat(n)}]`
    expect(printed(fixed.grow)).toEqual([more(1), more(2), more(3)])
    expect(fixed.freeze.error).toMatchObject({ name: 'FrozenError', line: 5, from: 8 })
    expect(printed(fixed.plus)).toEqual([more(1), more(1), more(1), more(0)])
    expect(printed(fixed.dup)).toEqual([more(1), more(0)].map((s) => s.replace('双眼鏡', '双眼鏡（貸出中）')))
    expect(fixed.comment.error).toEqual({ name: 'FrozenError', text: 'can\'t modify frozen String: "双眼鏡"', line: 6 })
    expect(printed(fixed.with)).toEqual(['22', '21'])
    expect(fixed.with.error).toMatchObject({ name: 'NoMethodError', line: 7 })
    // 実習の表は、配列の番号で同じ配列かどうかを見分ける
    const ids = (look: Look) => {
      const { id } = look.events.find((e) => e.t === 'fact')!.items as { id: number }
      return returns(look.events).map((c) => (c.value as { id: number }).id === id)
    }
    expect([ids(fixed.grow), ids(fixed.plus)]).toEqual([[true, true, true], [false, false, false]])
  })

  it('本文で触れた書き方も、説明のとおりになる', async () => {
    const run = async (code: string) => {
      const look = await play(durations, code)
      return look.error ? [...printed(look), look.error.name] : printed(look)
    }
    const { code } = durations.scripts.keyword
    expect(await run(code.replace(/puts .*/, 'puts duration(at(19), at(21))'))).toEqual(['ArgumentError'])
    const checked = durations.scripts.checked.code.replace(/puts Period[^]*/, '')
    expect(await run(checked + 'p Period.new(at(19), at(21)).with(ends_at: at(18))')).toEqual(['ArgumentError'])
    expect(await run('Period = Data.define(:a, :b)\np Period.new(a: 1, b: 2) == Period.new(1, 2)')).toEqual(['true'])
    expect(await run('Period = Data.define(:a) do\n  include Comparable\n  def <=>(o) = a <=> o.a\nend\np Period.ancestors.first(3)\np Period.new(1).between?(Period.new(0), Period.new(2))')).toEqual(['[Period, Comparable, Data]', 'true'])
    expect(await run('day = at(0)\nlate = day + 86399.5\np (day..day + 86399).cover?(late), (day...day + 86400).cover?(late)')).toEqual(['false', 'true'])
    expect(await run('a = at(10)..at(11)\nb = at(10, 15)..at(10, 45)\np a.begin < b.end && b.begin < a.end')).toEqual(['true'])
    expect(await run('D = {gift: false}.freeze\np D.merge(gift: true), D\nD[:gift] = true')).toEqual(['{gift: true}', '{gift: false}', 'FrozenError'])
    expect(await run('# frozen_string_literal: true\nname = "伊藤"\nlabel = "#{name}さん"\nlabel << "！"\nputs label')).toEqual(['伊藤さん！'])
    const plain = equality.scripts.equal.code.replace('    other.is_a?(Period) &&\n', '').replace(/a = [^]*/, 'Period.new(1, 2) == nil')
    expect(await run(plain)).toEqual(['NoMethodError'])
  }, 60000)

  it('モデルと検索の記録は、本文と図の説明に合う', () => {
    expect(records.compare.map(([, v]) => v)).toEqual([true, false, false, true, false])
    expect(records.finds.closed.sql).toContain('starts_at BETWEEN')
    expect(records.finds.open.sql).toMatch(/starts_at >= .* AND events.starts_at < /)
    expect(describeFind('closed')).toContain('後に始まる「月を撮る会」')
    expect(describeFind('open')).toContain('「天文の写真展」が抜けています')
    expect(describeFind('overlap')).toBe('見つかったのは「天文の写真展」と「星の絵本の会」です。時間が重なるイベントがすべて入っています。')
    expect(records.inputs.map((r) => r.valid)).toEqual([false, false])
    expect(records.warning).toContain('literal string will be frozen in the future')
    expect(records.hours).toBe(2)
    for (const s of ['8行目', '6行目', '12行目は2.0', '13行目']) expect(text).toContain(s)
  })
})
