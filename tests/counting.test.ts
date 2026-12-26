import { beforeAll, describe, expect, it } from 'vitest'
import records from '../examples/roster_count/records.json'
import { lookups, summaries, teams } from '../src/labs/ruby/counting'
import { blockGroups, returns, shapeText, type Look } from '../src/labs/ruby/look'
import { describeRead, readings } from '../src/labs/ruby/reading'
import { play, playAll, printed, prose } from './ruby'

const text = prose('src/chapters/ruby/Counting.tsx')

describe('第33章　名簿をRubyで集計する', () => {
  let sum: Record<keyof typeof summaries.scripts, Look>
  let team: Record<keyof typeof teams.scripts, Look>
  let find: Record<keyof typeof lookups.scripts, Look>
  beforeAll(async () => {
    ;[sum, team, find] = await Promise.all([playAll(summaries), playAll(teams), playAll(lookups)])
  }, 60000)

  it('繰り返しと集計のコードは、本文のとおりの結果になる', async () => {
    expect(printed(sum.each)).toEqual(['4'])
    expect(printed(sum.count)).toEqual(['4'])
    expect(printed(sum.select)).toEqual(Array(2).fill('["伊藤", "青木 葵", "中村", "加藤"]'))
    expect(sum.missing.error).toMatchObject({ name: 'NoMethodError', text: "undefined method '+' for nil", line: 3 })
    const all = '{"双眼鏡を借りたい" => 4, nil => 4, "双眼鏡" => 1, "三脚を借りたい" => 1}'
    expect([...printed(sum.zero), ...printed(sum.tally)]).toEqual([all, all])
    expect(printed(sum.group)[0]).toContain('nil => ["森", "小林", "山本", "吉田"], "双眼鏡" => ["佐藤"]')
    expect(printed(sum.object)).toEqual([all.replace(' nil => 4,', '')])
    // 実習の表の列
    const [each] = blockGroups(sum.each.events)
    expect(each).toMatchObject({ line: 2, given: ['r'], changed: ['count'] })
    expect(each.steps.map((s) => shapeText(s.vars.count))).toEqual('1 2 2 2 2 2 3 3 4 4'.split(' '))
    expect(blockGroups(sum.select.events).map((g) => [g.line, g.steps.length])).toEqual([[1, 10], [4, 4]])
    expect(blockGroups(sum.group.events).map((g) => g.line)).toEqual([1, 2, 3])
    expect(blockGroups(sum.object.events)[0].changed).toEqual(['h'])
  })

  it('本文で触れた書き方も、説明のとおりになる', async () => {
    const run = async (code: string) => printed(await play(summaries, code))
    expect(await run('p roster.count do |r|\n  r.note == "双眼鏡"\nend')).toEqual(['10'])
    expect(await run('h = Hash.new([])\nroster.each { |r| h[r.note] << r.name }\np h.size, h[:x].size')).toEqual(['0', '10'])
    expect(await run('p roster.first(9).each_slice(3).to_a.size')).toEqual(['3'])
    expect(await run('t = Array.new(3, [])\np t[0].equal?(t[1])\nt = Array.new(3) { [] }\np t[0].equal?(t[1])')).toEqual(['true', 'false'])
    const orders = 'O = Struct.new(:item, :quantity)\norders = [O.new("コップ", 3), O.new("コップ", 2)]\n'
    expect(await run(orders + 'p orders.map(&:item).tally')).toEqual(['{"コップ" => 2}'])
    expect(await run(orders + 'p orders.group_by(&:item).transform_values { |list| list.sum(&:quantity) }')).toEqual(['{"コップ" => 5}'])
    expect(await run('a = [3, 1]\np a.sort!.equal?(a), a.sort!.equal?(a), a.uniq!')).toEqual(['true', 'true', 'nil'])
  }, 30000)

  it('班分けと配列の変更のコードは、本文のとおりの結果になる', () => {
    expect(printed(team.slice)).toEqual(['1班 3人', '2班 3人', '3班 3人', '4班 1人'])
    expect(printed(team.turn)).toEqual(['1班 4人', '2班 3人', '3班 3人'])
    expect(printed(team.shared)).toEqual(['1班 10人', '2班 10人', '3班 10人'])
    expect(printed(team.split)).toEqual(['1班 4人、双眼鏡 2人', '2班 3人、双眼鏡 2人', '3班 3人、双眼鏡 1人'])
    expect(printed(team.shift)).toEqual(['参加者 10人', '1班 4人', '参加者 6人'])
    expect(printed(team.first)).toEqual(['参加者 10人', '1班 4人', '参加者 10人'])
    const [call] = returns(team.shift.events)
    expect(shapeText(call.after.list)).toBe('[佐藤, 高橋, 中村, 山本, 加藤, 吉田]')
    expect(printed(team.uniq)).toEqual(['2'])
    expect(team.uniq.error).toMatchObject({ name: 'NoMethodError', text: "undefined method 'size' for nil", line: 2 })
    const sorted = JSON.parse(printed(team.sort)[0]) as string[]
    expect([sorted[0], sorted.indexOf('青木 葵') + 1]).toEqual(['中村', 9])
    // 図は、同じ配列かどうかを番号で見分ける
    const ids = (look: Look) => {
      const last = blockGroups(look.events).find((g) => g.changed.includes('teams'))!.steps.at(-1)!.vars.teams
      return new Set((last as { a: { id: number }[] }).a.map((t) => t.id)).size
    }
    expect([ids(team.turn), ids(team.shared), ids(team.split)]).toEqual([3, 1, 3])
  })

  it('探す回数は、本文に書いた回数と同じになる', () => {
    const facts = (look: Look, key: string) =>
      look.events.filter((e) => e.t === 'fact').map((e) => (e as Record<string, unknown>)[key])
    expect(facts(find.array, 'compare')).toEqual([76, 7261, 180861])
    expect(facts(find.set, 'compare')).toEqual([3, 33, 166])
    expect(facts(find.set, 'hash')).toEqual([25, 205, 1005])
    expect(facts(find.inside, 'hash')).toEqual([160, 10600, 253000])
    expect(facts(find.eager, 'block')).toEqual([10, 100, 500])
    expect(facts(find.lazy, 'block')).toEqual([8, 8, 8])
    for (const n of ['7,261回', '180,861回', '約25倍', '166回', '1,005回', '253,000回', '76回', '8回']) expect(text).toContain(n)
  })

  it('SQLとRubyの記録は、本文と図の説明に合う', () => {
    const view = (page: 'count' | 'list', way: 'group' | 'load' | 'pluck', size = 5000) => readings({ page, way, size })
    expect(view('count', 'load')).toMatchObject({ models: 5000, sqls: [{ name: 'Reservation Load', rows: 5000 }] })
    expect(view('count', 'group')).toMatchObject({ models: 0, sqls: [{ name: 'Reservation Count', rows: 4 }] })
    expect(view('count', 'pluck')).toMatchObject({ models: 0, sqls: [{ name: 'Reservation Pluck', rows: 5000 }] })
    expect(view('count', 'load').bytes / view('count', 'pluck').bytes).toBeCloseTo(3, 0)
    expect(view('count', 'group').bytes - view('count', 'group', 10).bytes).toBeLessThan(20)
    expect(view('list', 'group', 300).sqls.map((s) => s.rows)).toEqual([300, 4])
    expect(view('list', 'load', 300).sqls).toHaveLength(1)
    for (const run of records.runs) expect(run.value.map(([, n]) => n)).toEqual([4, 4, 1, 1].map((n) => (n * run.size) / 10))
    expect(describeRead({ page: 'count', way: 'group', size: 5000 })).toContain('約0.1%')
    expect(records.collation).toEqual({
      name: 'utf8mb4_0900_ai_ci',
      group: [['カメラを持参', 2], ['カメラを持参 ', 1]],
      load: [['カメラを持参', 1], ['かめらを持参', 1], ['カメラを持参 ', 1]],
    })
  })
})
