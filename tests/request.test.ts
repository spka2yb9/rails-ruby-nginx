import { describe, expect, it } from 'vitest'
import { rubyExercise } from '../src/labs/investigateRuby'
import { rackPresets, rackSource, rosterLine } from '../src/labs/rackRuby'
import { searchPresets, searchSource } from '../src/labs/searchRuby'
import {
  findings,
  layersFor,
  marksFor,
  narrate,
  notes,
  orders,
  pickRequest,
  requestData,
  requests,
  routeMeaning,
  routeResult,
} from '../src/labs/request'
import {
  castMeaning,
  counts,
  describe as explain,
  drawingData,
  pickPage,
  pickTemplate,
  places,
  sqlTotal,
  stepsFor,
  templateMeaning,
  verdict,
} from '../src/labs/drawing'

const secret = /i_wada|\/tmp\/|password|authenticity_token=|_session=|Bearer /i

describe('第31章　リクエストがアクションに届くまでを追う', () => {
  it('Rackの式は、2つのミドルウェアを組み合わせる形だけを受け付ける', () => {
    for (const [, code] of rackPresets)
      expect(rubyExercise({ lang: 'Ruby', exercise: 'rack', code, host: 'other.test' })).toContain('app = ' + code)
    expect(rackSource({ code: 'roster', host: 'events.test' })[rosterLine - 1]).toMatch(/^roster = /)
    for (const code of ['', 'CheckHost.new(roster', 'roster)', 'exit', 'CheckHost.new(system("ls"))'])
      expect(() => rubyExercise({ lang: 'Ruby', exercise: 'rack', code, host: 'events.test' })).toThrow()
    expect(() =>
      rubyExercise({ lang: 'Ruby', exercise: 'rack', code: 'roster', host: 'events.test"' }),
    ).toThrow()
  })
  it('8件のレスポンスと、最も内側で実行された処理の説明が、実行記録と一致する', () => {
    const status = { ok: 200, file: 200, host: 403, route: 404, login: 401, owner: 404, token: 422, error: 500 }
    expect(requests.map((r) => r.value)).toEqual(Object.keys(status))
    for (const { value } of requests) {
      const item = pickRequest(value)
      expect(item.status).toBe(status[value])
      for (const all of [false, true]) {
        const layers = layersFor(value, all)
        const marks = marksFor(value, all)
        const entered = marks.filter((m) => m.at === 'enter' && layers.includes(m.layer)).map((m) => m.layer)
        expect(entered.at(-1)).toBe(findings[value].last)
        // 実行された処理は、一覧に書いた外側からの順番どおりに並ぶ。
        expect(entered).toEqual(layers.filter((l) => entered.includes(l)))
        for (const mark of marks) expect(narrate(mark, value)).not.toMatch(/undefined|null/)
      }
      for (const layer of layersFor(value, false)) expect(notes[layer]).toBeDefined()
    }
    expect(pickRequest('file').log).toEqual([])
    expect(pickRequest('host').log.join()).not.toContain('Started')
    expect(pickRequest('route').log.join()).not.toContain('Processing by')
    expect(pickRequest('login').log.join()).toContain('Filter chain halted')
    expect(pickRequest('owner').log.join()).toContain('rescue_from handled')
  })
  it('ルートの順番と制約を変えた12通りで、呼び出されるアクションを確認する', () => {
    const sent = orders.map(({ value }) =>
      requestData.routes[0].results.map((_, target) => {
        const result = routeResult({ order: value, target })
        expect(routeMeaning(result).length).toBeGreaterThan(10)
        expect(result.verdicts.filter((v) => v === '一致')).toHaveLength(result.params ? 1 : 0)
        result.checks.forEach((c, i) => expect(result.verdicts[i] === 'パスが違う').toBe(!c.path))
        return result.verb + ' ' + result.path + ' ' + (result.params?.action ?? '404')
      }),
    )
    expect(sent.flat()).toHaveLength(12)
    expect(sent[0]).toContain('GET /events/past show')
    for (const list of sent.slice(1)) expect(list).toContain('GET /events/past past')
    for (const list of sent) {
      expect(list).toContain('GET /events/7 show')
      expect(list).toContain('POST /events/7 404')
    }
  })
})

describe('第32章　名簿を表示するまでのSQLを追う', () => {
  it('検索の式は、whereを3つまで続ける形だけを受け付ける', () => {
    const input = { lang: 'Ruby', exercise: 'search', calls: '2', remember: false } as const
    for (const code of searchPresets) {
      const script = rubyExercise({ ...input, code })
      expect(script.startsWith(searchSource({ ...input, code }).join('\n'))).toBe(true)
      expect(searchSource({ ...input, code })[21]).toBe('list = ' + code)
    }
    for (const code of ['', 'search', 'exit', 'search.where("a = 1; DROP")', 'search.where("#{exit}")', 'search.run'])
      expect(() => rubyExercise({ ...input, code })).toThrow()
    expect(() => rubyExercise({ ...input, code: searchPresets[0], calls: '9' as '2' })).toThrow()
  })
  it('14通りの名簿で、SQLの本数と発行元の行を確認する', () => {
    // [一覧の前, 一覧の後]。load で先に読み込むと、count だけが2本になる。
    const lazy = { none: [1, 1], size: [2, 1], count: [2, 2], length: [1, 1] }
    const used = new Set()
    for (const early of [false, true])
      for (const { value: count } of counts)
        places.forEach(({ value: place }, i) => {
          const view = { count, place, early }
          used.add(pickPage(view))
          expect(sqlTotal(view)).toBe(early ? (count === 'count' ? 2 : 1) : lazy[count][i])
          expect(verdict(view)).toContain(`SQLは${sqlTotal(view)}本`)
          const steps = stepsFor(view)
          const controller = steps.filter((s) => s.file === 'controller')
          expect(controller.map((s) => s.sql.length)).toEqual([0, early ? 1 : 0])
          const people = steps.filter((s) => s.file === 'partial')
          expect(people.map((s) => s.name)).toEqual(['伊藤', '青木 葵'])
          expect(people.flatMap((s) => s.sql)).toEqual([])
          for (const step of [undefined, ...steps]) expect(explain(step)).not.toMatch(/undefined|null/)
        })
    expect(used.size).toBe(14)
    expect(used.size).toBe(drawingData.pages.length)
  })
  it('型変換と8通りのビューの説明が、実行記録と一致する', () => {
    for (const item of drawingData.casts) {
      expect(castMeaning(item.input)).toBeTruthy()
      expect(item.found).toEqual(/7/.test(item.input) ? [7] : [])
    }
    const result = [true, false].flatMap((own) =>
      [true, false].flatMap((parent) =>
        (['html', 'json'] as const).map((format) => {
          const view = { own, parent, format }
          const { status, chosen } = pickTemplate(view)
          expect(templateMeaning(view)).toMatch(/200|204|406|見つ|探します/)
          return chosen ?? status
        }),
      ),
    )
    const own = 'roster/show.html.erb'
    expect(result).toEqual([own, 406, own, 406, 'member/show.html.erb', 406, 406, 204])
    expect(drawingData.prefixes).toEqual(['roster', 'member'])
    expect(drawingData.source.at(-1)).toBe('↳ app/views/roster/show.html.erb:3')
    expect(drawingData.limited).toMatchObject({ size: 1, count: 2 })
  })
  it('実行記録に、パスや機密情報を残さない', () => {
    expect(JSON.stringify(requestData)).not.toMatch(secret)
    expect(JSON.stringify(drawingData)).not.toMatch(secret)
  })
})
