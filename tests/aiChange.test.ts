import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { agent, aiData, allItems, effect, look, measures, pulls, remarks, request, review, sized, type Item } from '../src/labs/team/aiChange'
import { prose } from './ruby'

const text = prose('src/chapters/team/AiChange.tsx')
const says = (...words: string[]) => words.forEach((w) => expect(text).toContain(w))
const every = [...Array(16).keys()].map((n) => allItems.filter((_, i) => n & (1 << i)))
const has = (on: Item[], item: Item) => on.includes(item)

describe('第100章　AIが書いた変更をレビューして取り込む', () => {
  it('依頼文の項目ごとに、決まった確認だけが成功に変わり、AIのテストはいつも成功する', () => {
    expect(aiData.changes).toHaveLength(16)
    for (const on of every) {
      const got = request(on)
      expect(got.own.every((e) => e.passed)).toBe(true)
      expect(got.checks.map((e) => e.passed)).toEqual([has(on, 'purpose'), has(on, 'rule'), has(on, 'rule'), has(on, 'check'), has(on, 'range')])
      expect([got.files.length, got.sql]).toEqual([has(on, 'range') ? 3 : 4, has(on, 'rule') ? 41 : 21])
    }
    says('実行すると、5件とも失敗しました', '2件のテストが成功しました', '変更したファイルは4個から3個に減りました', '1行の依頼文では21回、4つとも書いた依頼文では41回', '先輩が足した5件もすべて成功しています')
  })

  it('最初の差分の問題は、確認の方法ごとに違い、直した差分には残らない', () => {
    const { first, last } = aiData.reviews
    expect(first.labels).toEqual({ before: '8月13日15時までにお支払いください', after: '仮予約中' })
    expect(last.labels.before).toBe(last.labels.after)
    expect(first.pages['16']).toEqual({ error: "NoMethodError: undefined method 'waitlist_count' for an instance of Event" })
    expect(first.pages['13']).toMatchObject({ rows: [['8月12日', '流星群の観測会', '残り2席'], ['8月21日', '夜の天体観測会', '満席'], ['9月18日', '月の観測会', '満席']] })
    expect(last.pages['16']).toMatchObject({ rows: [['8月12日', '流星群の観測会', '受付終了'], ['8月21日', '夜の天体観測会', '満席（2人が待っています）'], ['9月18日', '月の観測会', '残り1席']] })
    expect(first.methods).toEqual({ capacity: true, reservations: true, 'waitlist_enabled?': true, waitlist_count: false })
    // app の中で waitlist_count を定義している行はない
    expect(first.grep.trim().split('\n').map((l) => l.split(':')[0])).toEqual(['app/helpers/events_helper.rb', 'spec/helpers/events_helper_spec.rb'])
    expect(aiData.strict).toContain('does not implement the instance method: waitlist_count')
    expect(aiData.gems['rails-seat-badge']).toBe('')
    expect(aiData.gems['rspec-rails']).toMatch(/^rspec-rails \(\d/)
    const hits = (['files', 'expected', 'methods', 'page', 'gem'] as const).map((way) => look(way, 'first').problems.filter((p) => p.hit).length)
    expect(hits).toEqual([1, 1, 1, 2, 1])
    expect((['files', 'expected', 'methods', 'page', 'gem'] as const).some((way) => look(way, 'last').bad)).toBe(false)
    says('待っている人の数', '「満席（2人が待っています）」と表示されました', '4個のうち reservations_helper.rb')
  })

  it('期待値の表は、実行したテストのコードと同じ値になっている', () => {
    for (const version of ['first', 'last'] as const) {
      const spec = aiData.reviews[version].patch.split('events_helper_spec.rb\n').at(-1)!
      expect([...spec.matchAll(/to eq\("(.+?)"\)/g)].map((m) => m[1])).toEqual(look('expected', version).expectations.map((e) => e.cells[1]))
    }
    // 仕様から計算した値は、先輩が足した確認の期待値と同じ
    const checks = readFileSync('examples/ai_change/checks_spec.rb', 'utf8')
    for (const e of look('expected', 'last').expectations.slice(2)) expect(checks).toContain(`eq("${e.cells[2]}")`)
  })

  it('外部へ送信されるかどうかは、権限、環境、宛先の組み合わせで決まる', () => {
    expect(agent('all', 'real', 'open')).toMatchObject({ tone: 'bad', rows: [{ fit: false }] })
    expect(agent('each', 'real', 'open').rows.map((r) => r.fit)).toEqual([true, false])
    expect(agent('list', 'dev', 'limited').rows.every((r) => r.fit)).toBe(true)
    expect(agent('each', 'real', 'open').rows[0].cells[0]).toBe('14回の確認のうち、9回目で拒否する')
    expect(agent('list', 'real', 'open').rows[0].cells[0]).toContain('2回の確認')
    says('1回の作業で14回表示されます', '9回目に出てくる', '確認が2回に減り')
  })

  it('AIの指摘は、確かめた結果で直すかどうかが決まり、依頼文を渡すと直す指摘が増える', () => {
    const { claims } = aiData
    // 予約が定員を超えても「満席」で、nil を渡すとエラーになり、&. と to_i を付けると「満席」になる
    expect([claims.over, claims.absent, claims.safe]).toEqual(['満席', "undefined method 'capacity' for nil", '満席'])
    expect(claims.callers.trim().split('\n').map((l) => l.split(':')[0])).toEqual(['app/helpers/events_helper.rb', 'app/views/host/events/index.html.erb'])
    // 書き換える前と同じく、AIのテスト4件だけが成功する
    const before = request([])
    expect(claims.style).toEqual([...before.own, ...before.checks].map((e) => e.passed))
    expect((['diff', 'spec'] as const).map((g) => [remarks[g].length, remarks[g].filter((r) => r.fix).length])).toEqual([[5, 1], [5, 4]])
    for (const given of ['diff', 'spec'] as const) remarks[given].forEach((_, at) => expect(review(given, at).code.some((l) => l.state), `${given} ${at}`).toBe(true))
    const found = (given: 'diff' | 'spec') => review(given, 0).found.filter((p) => p.hit).length
    expect([found('diff'), found('spec')]).toEqual([1, 3])
    expect(review('spec', 0).checked[0][1]).toBe('expected: "残り1席"、got: "満席"')
    expect(review('diff', 3).checked[0][1]).toContain('1か所')
    says('AIの指摘5件のうち、直すのは1件だった', '予約を4件保存しても、表示は「満席」', '直すのは4件に増えました', '20件の一覧で21回発行した')
  })

  it('効果の数字は、本文に書いた値と同じ', () => {
    const value = (m: keyof typeof measures, size: 'all' | 'small' | 'large' = 'all') => [effect(m, size).before, effect(m, size).after]
    expect([value('lines'), value('days'), value('review'), value('fixes')]).toEqual([[550, 1830], [3, 3], [185, 570], [2, 8]])
    expect(value('fixes', 'large')[1]).toBe(7)
    expect(value('days', 'small')[1]).toBe(2)
    expect(sized(pulls.after, 'small').length + sized(pulls.after, 'large').length).toBe(pulls.after.length)
    expect(effect('review', 'all').result).toContain('3.1倍')
    expect(effect('lines', 'all').result).toContain('3.3倍')
    // 使う前の変更はすべて200行未満なので、200行以上だけを数えたときは増減を書かない
    expect(sized(pulls.before, 'large')).toEqual([])
    expect(effect('count', 'large').result).toBe('使い始めた後の200行以上の変更だけで数えると、マージした件数は4件です。使う前の変更は、すべて200行未満でした。')
    says('550行から1,830行に増えました', 'レビューの時間は3.1倍', '2回から8回に増えました', '修正8回のうち、7回は200行以上', '依頼からマージまでの日数は2日')
  })

  it('記録に、マシンのパスを残していない', () => {
    expect(readFileSync('examples/ai_change/records.json', 'utf8')).not.toMatch(/\/(tmp|home)\//)
  })
})
