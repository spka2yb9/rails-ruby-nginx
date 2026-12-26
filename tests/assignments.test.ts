import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  assignmentData as data,
  dependents,
  describeEdit,
  describeKeeping,
  describeRemoval,
  designs,
  foreignKeys,
  pickDesign,
  pickEdit,
  pickKeeping,
  pickOverlap,
  pickRemoval,
  removers,
  requests,
} from '../src/labs/models/assignments'
import { brief, compareRows, rowsAt } from '../src/labs/models/rows'

const text = readFileSync('src/chapters/models/Assignments.tsx', 'utf8')

describe('テーブルの行の比較', () => {
  it('idで対応させ、追加、削除、変更したカラムを見つける', () => {
    const rows = compareRows([['1', 'a'], ['2', null], ['10', 'c']], [['2', 'b'], ['10', 'c'], ['11', 'd']])
    expect(rows.map((r) => [r.id, r.state])).toEqual([['1', 'removed'], ['2', 'changed'], ['10', 'same'], ['11', 'added']])
    expect(rows[1].cells).toEqual([{ value: '2' }, { value: 'b', was: null }])
  })
  it('SQLを進めた時点の行を返す', () => {
    const [a, b] = [{ t: [['1']] }, { t: [] }]
    const steps = [{ sql: 'BEGIN' }, { sql: 'DELETE', rows: b }, { sql: 'ROLLBACK', rows: a }]
    expect([0, 1, 2, 3].map((at) => rowsAt(a, steps, at))).toEqual([a, a, b, a])
  })
  it('1つのテーブルだけを使うSQLでは、テーブル名の繰り返しを省く', () => {
    expect(brief('DELETE FROM guide_assignments WHERE guide_assignments.event_id = 7 ORDER BY guide_assignments.position ASC')).toBe(
      'DELETE FROM guide_assignments WHERE event_id = 7',
    )
    expect(brief('SELECT a.* FROM guides INNER JOIN guide_assignments ON guides.id = guide_assignments.guide_id')).toContain('guides.id')
  })
})

describe('第43章の解説員の割り当て', () => {
  it('3つの依頼をすべて満たすのは、中間テーブルだけ', () => {
    const fits = designs.map((d) => requests.map((r) => pickDesign(d.value, r.value).pages.every((p) => p.fit)))
    expect(fits).toEqual([
      [false, false, false],
      [true, true, false],
      [true, false, true],
      [true, true, true],
    ])
  })

  it('代入した時点で行が変わり、update はロールバックで戻る', () => {
    const [assigned, updated, moved] = (['ids', 'update', 'rows'] as const).map((w) => pickEdit('blank', w))
    expect(assigned.steps.map((s) => s.sql.split(' ')[0])).toEqual(['BEGIN', 'DELETE', 'INSERT', 'COMMIT', 'BEGIN', 'ROLLBACK'])
    expect([assigned.saved, assigned.moved]).toEqual([false, true])
    expect([updated.saved, updated.moved]).toEqual([false, false])
    expect([moved.saved, moved.moved]).toEqual([false, false])
    expect(describeEdit('blank', 'ids')[0]).toContain('藤田、西川、岡田')
    expect(pickEdit('add', 'update').page[0]).toBe('藤田')
    expect(pickEdit('add', 'rows').page.at(-1)).toBe('藤田')
    expect(data.params).toEqual({ title: '夏の天体観測会', guide_ids: ['', '1', '2', '4'] })
    expect(data.twice.unique).toContain('RecordNotUnique')
  })

  it('連絡が作られるのは、dependent: :destroy で destroy を呼んだときだけ', () => {
    for (const k of foreignKeys)
      for (const d of dependents)
        for (const m of removers) {
          const run = pickRemoval(k.value, d.value, m.value)
          expect(run.notices).toBe(d.value === 'destroy' && m.value === 'destroy' ? 3 : 0)
          // 担当の行だけが残るのは、外部キー制約がない場合だけ。
          if (run.result === 'deleted' && run.left) expect(k.value).toBe('none')
          expect(describeRemoval(k.value, d.value, m.value)[0]).not.toMatch(/undefined/)
        }
    expect(data.counts).toEqual({
      destroy: { '3': 4, '300': 301 },
      delete_all: { '3': 2, '300': 2 },
      none: { '3': 1, '300': 1 },
    })
    expect(data.orphan).toBe("NoMethodError: undefined method 'title' for nil")
    // destroy_async は親の行を先に削除するので、外部キー制約があると失敗し、なければジョブが動くまで3行が残る。
    expect(data.async.restrict.result).toContain('ActiveRecord::InvalidForeignKey')
    expect(data.async.none).toEqual({ result: 'deleted', rows: 3 })
    expect(text).toContain("undefined method 'title' for nil")
  })

  it('foreign_key を付けると別のオブジェクトになり、重なった日程を保存する', () => {
    expect((['plain', 'key', 'inverse'] as const).map((a) => pickOverlap(a, 'move').same)).toEqual([true, false, true])
    expect((['plain', 'key', 'inverse'] as const).map((a) => pickOverlap(a, 'move').value)).toEqual([false, true, false])
    expect(pickOverlap('key', 'move').move).toMatchObject({ event: '8/22 19:00', other: '8/21 19:00', row: '8/22 19:00' })
    expect(pickOverlap('key', 'list').sql).toHaveLength(4)
    expect(pickOverlap('plain', 'list').sql).toHaveLength(1)
    expect(pickOverlap('key', 'create').error?.class).toBe('NoMethodError')
    expect(data.overlaps.ways.plain.found).toBe('event')
    expect(data.overlaps.ways.key.found).toBeNull()
  })

  it('default_scope では、昨年の画面と登録の両方で困る', () => {
    expect(pickKeeping('hidden', 'past').value).toEqual(['岡田'])
    expect(pickKeeping('retired', 'past').value).toEqual(['石川', '岡田'])
    expect(data.retiring.hidden.page).toBe("NoMethodError: undefined method 'name' for nil")
    expect(pickKeeping('hidden', 'again')).toMatchObject({ value: ['メールアドレスはすでに存在します'], found: null })
    expect(describeKeeping('retired', 'again')[1]).toBe('good')
  })
})
