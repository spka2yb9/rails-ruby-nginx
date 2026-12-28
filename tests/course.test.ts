import { describe, it, expect } from 'vitest'
import { glossary, lessons, parts, readRoute, reviewSections } from '../src/book'
import { highlight } from '../src/components/code'
import { freshDesk, saveGuest } from '../src/desk'
import { requests, skills } from '../src/skills'
import search from '../src/search.json'
import data from '../examples/records.json'

const index: Record<string, string[]> = search

describe('章の順序と参照先', () => {
  it('章を番号順に開く', () => {
    expect(parts.flatMap((p) => p.items)).toEqual(lessons)
    expect(lessons.map((l) => Number(l.id)).filter(Boolean)).toEqual(Array.from({ length: 104 }, (_, i) => i + 1))
    // 演習は、どの部でも最後に1つだけ置く。
    for (const [i, { items }] of parts.entries()) {
      expect(items.filter((l) => l.id.startsWith('e'))).toEqual([items.at(-1)])
      expect(items.at(-1)!.id).toBe('e' + (i + 1))
    }
    expect(readRoute('').lesson.id).toBe('1')
    expect(readRoute('#/999/1')).toEqual(readRoute('#/1/0'))
    expect(readRoute('#/9/500').tab).toBe(0)
    expect(readRoute('#/9/0x1').tab).toBe(0)
  })

  it('各節に本文と検索語があり、各章の出典を表示できる', () => {
    expect(Object.keys(index).sort()).toEqual(lessons.map((l) => l.id).sort())
    for (const lesson of lessons) {
      const bodies = index[lesson.id]
      expect(lesson.terms).toHaveLength(lesson.sections.length)
      expect(bodies).toHaveLength(lesson.sections.length)
      expect(new Set(bodies).size).toBe(lesson.sections.length)
      for (const [tab, body] of bodies.entries()) {
        expect(lesson.terms[tab].trim()).not.toBe('')
        expect(body.trim().length).toBeGreaterThan(70)
        expect(body).not.toContain('[object Object]')
        // 「undefined method」は、Rubyの例外メッセージとして本文に出てくる。第50章は、JavaScriptの undefined を説明する。
        if (lesson.id !== '50') expect(body).not.toMatch(/undefined(?! method| local variable)/)
        expect(readRoute('#/' + lesson.id + '/' + tab)).toEqual({ lesson, tab })
      }
      expect(lesson.sources.length).toBeGreaterThan(0)
      for (const [name, url] of lesson.sources) {
        expect(name.trim()).not.toBe('')
        expect(new URL(url).protocol).toBe('https:')
      }
    }
  })

  it('「前の章を振り返る」のリンクは前の節を指し、用語集とスキル一覧のリンク先の節はすべて存在する', () => {
    const paths = lessons.flatMap((l) => l.sections.map((_, i) => l.id + '/' + i))
    const linked = skills.flatMap((g) => g.items.flatMap((s) => [s.start, s.use, s.decide, s.practice ?? s.decide]))
    for (const path of [...linked, ...requests.flatMap((g) => g.items.flatMap((r) => r.path))]) expect(paths).toContain(path)
    for (const { id } of lessons.slice(1)) {
      expect(reviewSections[id].length).toBeGreaterThan(0)
      for (const path of reviewSections[id]) {
        expect(paths).toContain(path)
        expect(paths.indexOf(path)).toBeLessThan(paths.indexOf(id + '/0'))
      }
    }
    expect(new Set(glossary.map(([word]) => word)).size).toBe(glossary.length)
    for (const [label, meaning, path] of glossary) {
      expect(label.trim()).not.toBe('')
      expect(meaning, label).toMatch(/(です|ます|ません)(（第\d+章）)?。$/)
      expect(paths).toContain(path)
    }
  })
})

it('コードの中のメソッドの名前と、小文字の列名には、キーワードの色を付けない', () => {
  const keywords = (code: string, lang: 'rb' | 'sql') =>
    [...highlight(code, lang).matchAll(/token keyword">([^<]+)</g)].map((m) => m[1])
  expect(keywords('return nil if ids.include?(a) || defined?(Foo)', 'rb')).toEqual(['return', 'nil', 'if', 'defined?'])
  expect(keywords('(from..nil); a.class; b&.next; c.private?; Event.new; new(1)', 'rb')).toEqual(['nil'])
  expect(keywords("SELECT status FROM users WHERE status = 'lent'", 'sql')).toEqual(['SELECT', 'FROM', 'WHERE'])
})

describe('章をまたいだ予約データの引き継ぎ', () => {
  it('保存すると入力中の名前は消え、保存前の名簿と保存済みのメモは変わらない', () => {
    const first = saveGuest({ ...freshDesk, draft: '青木' }, '青木')
    expect(first.draft).toBeUndefined()
    const corrected = saveGuest(first, '伊藤', '星図')
    const another = saveGuest(corrected, '伊藤', '双眼鏡')
    expect(another.names).toEqual(['青木', '伊藤', '伊藤'])
    expect(another.notes).toEqual({ 2: '星図', 3: '双眼鏡' })
    expect(corrected.notes).toEqual({ 2: '星図' })
    expect(first.names).toEqual(['青木'])
    expect(freshDesk).toEqual({ names: [] })
  })
  it('第1章の受け入れ条件と各章の実行記録が同じイベントを使っている', () => {
    const [event, other] = data.events
    expect([event.id, other.id]).toEqual([7, 8])
    expect(index['1'][1]).toContain(event.title)
    expect(index['1'][1]).toContain(event.schedule)
    expect(data.routes.map(({ path, status }) => [path, status])).toEqual([
      ['/events/7', 200],
      ['/event/7', 404],
    ])
    expect(data.specs[0].failure).toContain(event.schedule)
    expect(data.specs[1].failure).toContain('404')
    expect(data.specs[2].failure).toBeNull()
    expect(data.specs[2].body).toBe(data.lookup[0].body)
    expect(data.lookup[1].body).toContain(other.title)
    expect(data.lookup[2]).toMatchObject({ id: 99, status: 404 })
    expect(data.lookup[2].sql).toContain('events.id = 99')
  })
  it('saveの定義、呼び出し、戻り値、SQL、ステータスコードが対応している', () => {
    const definitions = data.save_definitions.map((d) => d.owner)
    expect(data.success.trace.calls).toEqual(definitions)
    expect(data.blank.trace.calls.at(-1)).toBe('ActiveRecord::Validations')
    for (const sample of [data.success, data.blank]) {
      const saved = sample === data.success
      const { calls, returns } = sample.trace
      expect(returns.map((r) => r.owner)).toEqual([...calls].reverse())
      expect(returns.every((r) => r.value === saved)).toBe(true)
      expect(calls.includes('ActiveRecord::Persistence')).toBe(saved)
      expect(sample.sql.some((q) => q.sql.startsWith('INSERT'))).toBe(saved)
      expect(sample.post).toBe(saved ? 303 : 422)
      expect(sample.rows.length).toBe(saved ? 1 : 0)
    }
  })
  it('名前が空欄のときはメモを残して再表示し、名簿に別のイベントの予約を含めない', () => {
    const [rejected, accepted] = data.correction
    expect(rejected).toMatchObject({ status: 422, count: 0 })
    expect(rejected.body).toContain('双眼鏡を借りたい')
    expect(accepted).toMatchObject({ status: 303, count: 1, event_id: 7 })
    const { rows, sql, body } = data.roster
    expect(rows.some((row) => row[1] === 8)).toBe(true)
    expect(sql.at(-1)).toContain('reservations.event_id = 7')
    for (const [id, event, name] of rows) {
      expect(body.includes('予約番号 ' + id + '　' + name)).toBe(event === 7)
    }
  })
})
