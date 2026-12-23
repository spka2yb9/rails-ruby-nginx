import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import data from '../examples/investigation/records.json'
import {
  filters,
  frames,
  initialQuery,
  moment,
  requestFor,
  explainStep,
  failed,
  repaired,
} from '../src/labs/investigation'
import { rubyExercise, titleSource, titleResult, baseTitle } from '../src/labs/investigateRuby'

describe('第25章　不具合を再現する', () => {
  it('2種類のコード、2人の主催者、6種類の入力に対応する記録が1件ずつある', () => {
    expect(data.cases).toHaveLength(24)
    const used = new Set()
    for (const version of ['before', 'after'] as const) {
      for (const role of ['host', 'other'] as const) {
        for (const { value: number } of filters) {
          const row = requestFor({ number, role, version })
          used.add(row)
          expect(row.path).toBe('/events/7/roster' + (number === 'list' ? '' : '?number=' + number))
          if (role === 'other') {
            expect(row.status).toBe(404)
            expect(row.steps.map(moment)).toEqual(['event'])
            expect(JSON.stringify(row)).not.toMatch(/伊藤|青木|SELECT|index\.keys/)
          } else if (number === 'list') {
            expect(row.body).toEqual([
              [2, '伊藤'],
              [3, '青木 葵'],
            ])
            expect(row.steps.map(moment)).toEqual(['event', 'number', 'rows'])
          } else if (version === 'before') {
            expect(row.status).toBe(500)
            expect(row.error).toBe('KeyError')
          } else if (number === '2' || number === '3') {
            expect(row.status).toBe(200)
            expect(row.body).toEqual({ name: number === '2' ? '伊藤' : '青木 葵' })
          } else {
            expect(row.status).toBe(404)
            expect(row.steps.at(-1)?.values).toEqual([['name', 'nil', 'NilClass']])
          }
          if (row.status !== 200) expect(row.body).toBeNull()
        }
      }
    }
    expect(used.size).toBe(data.cases.length)
    expect(JSON.stringify(data)).not.toMatch(/cookie|@example|password|csrf|token|\/tmp\/|\/home\//i)
  })

  it('2番と3番はそれぞれ同じ数字のキーと比較し、名簿にない番号と区別する', () => {
    for (const version of ['before', 'after'] as const) {
      for (const { value: number } of filters.slice(1)) {
        const item = requestFor({ ...initialQuery, number, version })
        const step = item.steps.find((s) => moment(s) === 'index')!
        expect(step.values[0]).toEqual(['number', '"' + number + '"', 'String'])
        if (number === '2' || number === '3') {
          const keyType = version === 'before' ? 'Integer' : 'String'
          expect(step.values[2]).toEqual([
            'index.keys.' + (number === '2' ? 'first' : 'last'),
            version === 'before' ? number : '"' + number + '"',
            keyType,
          ])
          expect(explainStep(step)).toContain(step.values[2][0])
        } else {
          expect(step.values).toHaveLength(2)
          expect(explainStep(step)).toContain('一覧にありません')
        }
      }
    }
  })

  it('バックトレースと記録した行は、サンプルのファイル名と行番号に一致する', () => {
    const files = new Map(
      ['roster.rb', 'roster_controller.rb'].map((file) => [
        file,
        readFileSync('examples/investigation/' + file, 'utf8').split('\n'),
      ]),
    )
    for (const item of data.cases) {
      expect(new Set(item.steps.map(moment)).size).toBe(item.steps.length)
      for (const step of item.steps) expect(files.get(step.file)?.[step.line - 1].trim()).toBe(step.code)
      for (const frame of item.frames)
        expect(files.get(frame.file)?.[frame.line - 1]).toMatch(/fetch|find_name/)
    }
    expect(frames(failed)).toContain('Hash#fetch　roster.rb:4')
    expect(failed.frames.map((f) => f.method)).toEqual([
      'Hash#fetch',
      'Roster#find_name',
      'RosterController#show',
    ])
    expect(repaired.frames).toEqual([])
    expect(data.tests).toEqual(['1 example, 1 failure', '1 example, 0 failures'])
  })
  it('Rubyの実習で入力できるのは4桁以内の番号だけ', () => {
    for (const code of ['2', '"2"', '"2x"', '"003"'])
      expect(rubyExercise({ lang: 'Ruby', exercise: 'fetch', code, keys: 'integer' })).toContain(
        'number = ' + code + '\n',
      )
    for (const code of ['02', '-1', '"二"', '2\n3', '2 + 1', '10000'])
      expect(() => rubyExercise({ lang: 'Ruby', exercise: 'fetch', code, keys: 'integer' })).toThrow()
  })
})

describe('第26章　呼び出されたメソッドの定義を探す', () => {
  it('画面に表示するコードと、実行するRubyの行番号が一致する', () => {
    for (const mixin of ['', 'include Count', 'prepend Count']) {
      const source = titleSource(mixin, baseTitle)
      const script = rubyExercise({ lang: 'Ruby', exercise: 'title', code: baseTitle, mixin })
      expect(script.split('\n').slice(0, source.length - 1)).toEqual(source.slice(0, -1))
      expect(source[1]).toContain('def title')
      expect(source[mixin ? 14 : 8]).toContain('def title')
      if (mixin) expect(source[7]).toContain('def title')
    }
  })
  it('入力できる式を限定し、文字列の中の式展開と複数行を許可しない', () => {
    const build = (code: string, mixin = 'include Count') =>
      rubyExercise({ lang: 'Ruby', exercise: 'title', code, mixin })
    for (const code of ['"当日名簿"', 'super', 'super + "（お試し）"']) expect(build(code)).toContain(code)
    for (const code of ['super + "#{1+2}"', 'super + 2', '"ABC|DEF"', 'super\nend', '"12345678901234567"'])
      expect(() => build(code)).toThrow()
    expect(() => build('super', 'include Test')).toThrow()
  })
  it('superを呼ばなければ次の定義には進まず、戻り値は呼び出しと逆の順番で返る', () => {
    const response = titleResult(
      [
        '当日名簿（2人）',
        'Count:8,Roster:15,Page:2',
        'call|Count|Roster|',
        'call|Roster|Roster|',
        'return|Roster|Roster|当日名簿',
        'return|Count|Roster|当日名簿（2人）',
      ].join('\n'),
    )
    expect(response.definitions.at(-1)).toEqual({ owner: 'Page', line: 2 })
    expect(response.calls.map((c) => c.owner)).toEqual(['Count', 'Roster', 'Roster', 'Count'])
    expect(response.calls.every((c) => c.receiver === 'Roster')).toBe(true)
    expect(response.calls.at(-1)?.value).toBe(response.result)
  })
  it('pluckの定義、実行された分岐、SQLを発行したタイミングを比較する', () => {
    const [query, array, loaded] = data.pluck
    expect(data.pluck.map((t) => t.mode)).toEqual(['query', 'array', 'loaded'])
    for (const sample of data.pluck) {
      expect(sample.gem).toContain(data.rails)
      expect(sample.rows).toEqual([
        [2, '伊藤'],
        [3, '青木 葵'],
      ])
      expect(sample.before.length + sample.during.length).toBe(1)
      expect(sample.calls[0]).toBe(sample.owner)
    }
    expect(query.during[0]).toMatch(/^SELECT reservations\.id, reservations\.name FROM/)
    expect(array.before[0]).toMatch(/^SELECT reservations\.\* FROM/)
    expect(loaded.before).toEqual(array.before)
    expect(loaded.receiver).toEqual(query.receiver)
    expect(loaded.calls).toEqual(['ActiveRecord::Calculations', 'Enumerable'])
    expect(query.branches.map((b) => b[0])).toEqual([304, 320])
    expect(array.branches.map((b) => b[0])).toEqual([146, 147])
    expect(loaded.branches).toEqual([query.branches[0], [305, 'result = records.pluck(*column_names)']])
  })
})
