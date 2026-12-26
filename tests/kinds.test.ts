import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  apps,
  describeChange,
  describeGuard,
  describeMessage,
  describeSplit,
  describeStorage,
  entries,
  guards,
  jobs,
  kindData as data,
  mistakes,
  pickChange,
  pickGuard,
  pickMessage,
  pickSplit,
  pickStorage,
  splits,
  storages,
  tasks,
  touched,
  views,
  ways,
  works,
} from '../src/labs/models/kinds'

const text = readFileSync('src/chapters/models/Kinds.tsx', 'utf8')
const patch = (app: string) => readFileSync(`examples/event_kinds/changes/${app}.patch`, 'utf8')

describe('第44章の種類の違うイベント', () => {
  it('どの条件の説明にも、値の抜けがない', () => {
    const told = [
      ...guards.flatMap((g) => entries.map((e) => describeGuard(g.value, e.value))),
      ...ways.flatMap((w) => works.map((x) => describeMessage(w.value, x.value))),
      ...splits.flatMap((s) => tasks.map((t) => describeSplit(s.value, t.value))),
      ...storages.flatMap((s) => jobs.map((j) => describeStorage(s.value, j.value))),
      ...apps.flatMap((a) => views.map((v) => describeChange(a.value, v.value))),
    ]
    expect(told).toHaveLength(9 + 6 + 8 + 12 + 15)
    for (const [message] of told) expect(message).not.toMatch(/undefined|null|NaN|\[object/)
  })

  it('update_all の不正な行を止めるのは、CHECK制約だけ', () => {
    expect(guards.map((g) => describeGuard(g.value, 'blank')[1])).toEqual(['bad', 'good', 'good'])
    expect(guards.map((g) => describeGuard(g.value, 'switch')[1])).toEqual(['bad', 'bad', 'good'])
    expect(pickGuard('model', 'switch').after.events.find((r) => r[0] === '8')![5]).toBeNull()
    expect(pickGuard('check', 'switch').error!.class).toBe('ActiveRecord::CheckViolation')
    expect(pickGuard('check', 'switch').after).toEqual(pickGuard('check', 'switch').before)
    // 空文字はCHECK制約だけでは防げず、条件に合わない行があると制約を追加できない。
    expect(data.enum.blank.value).toBe('saved')
    expect(data.enum.existing.error.class).toBe('ActiveRecord::CheckViolation')
    expect(data.enum.validated).toEqual(['は一覧にありません'])
    // 配列で書いた enum は番号を保存するので、途中に種類を足すと意味が変わる。
    expect(data.enum.array).toEqual({ stored: 1, read: 'visit' })
  })

  it('case は空欄になり、子クラスは例外になる', () => {
    expect(pickMessage('case').texts.map((t) => t.value ?? null)).toEqual(['青空小学校の教室に集まってください', null])
    expect(pickMessage('sti').texts[1].error!.class).toBe('NotImplementedError')
    expect(pickMessage('case').switched.value).toBe(false)
    expect(pickMessage('sti').switched.value).toBe(true)
    expect(data.messages.sti.becomes).toEqual({ value: false, errors: pickMessage('case').switched.errors })
    expect(pickMessage('sti').link.error!.message).toContain('venue_event_path')
    expect(data.messages.sti.unknown.error.class).toBe('ActiveRecord::SubclassNotFound')
    expect(data.messages.sti.loaded).toContain('WebinarEvent')
  })

  it('一覧のSQLの本数と、削除で残る行が本文と合う', () => {
    expect([pickSplit('has_one', 'list'), pickSplit('has_one', 'preload')].map((r) => [r.value!.length, r.sql.length])).toEqual([
      [4, 5],
      [4, 2],
    ])
    expect(text).toContain('4件の一覧に、SQLを5回発行しました')
    expect(pickSplit('has_one', 'delete').error!.class).toBe('ActiveRecord::InvalidForeignKey')
    const left = pickSplit('delegated', 'delete')
    expect([left.after.events.length - left.before.events.length, left.after.stream_details]).toEqual([-1, left.before.stream_details])
  })

  it('JSONカラムは打ち間違いを保存し、検索で全件を読む', () => {
    expect(storages.map((s) => describeStorage(s.value, 'typo')[1])).toEqual(['good', 'bad', 'bad'])
    expect(storages.map((s) => pickStorage(s.value, 'search').read)).toEqual([10, 1000, 10])
    expect(storages.map((s) => pickStorage(s.value, 'expired').class)).toEqual(['Date', 'String', 'Date'])
    expect(data.storages.json.runs.typo.accessor).toBe('NoMethodError')
  })

  it('同時開催の表は、差分と記録から作る', () => {
    for (const { value } of apps) {
      const run = pickChange(value)
      const lines = patch(value).split('\n')
      expect(run.added).toBe(lines.filter((l) => /^\+(?!\+\+)/.test(l)).length)
      expect(run.removed).toBe(lines.filter((l) => /^-(?!--)/.test(l)).length)
      expect(run.moved).toBe(false)
      expect(run.convert.shown).toBe('会場（公民館）とオンライン')
      expect(run.convert.online).toEqual([[21, 22], [8, 21, 22]])
    }
    expect(apps.map((a) => touched(pickChange(a.value).rows))).toEqual([
      '変更1行',
      '変更1行',
      '追加1行',
      '追加1行、変更1行、削除1行',
      '変更1行',
    ])
    // CHECK制約の作り直しが、追加した行の半分以上を占める。
    for (const app of ['enum', 'sti'] as const) {
      const { files, added } = pickChange(app)
      expect(files.find((f) => f.file.startsWith('db/'))!.added / added).toBeGreaterThan(0.5)
    }
    const saved = (app: (typeof apps)[number]['value']) =>
      pickChange(app).wrong.filter((w) => w.state === 'saved').map((w) => w.value)
    expect(apps.map((a) => saved(a.value))).toEqual([[], [], ['detail'], ['detail'], mistakes.map((m) => m.value).filter((v) => v !== 'kind')])
  })

  it('種類ごとの件数は、同時開催を加えた enum のアプリで数えた', () => {
    expect(data.used.rows).toEqual([
      ['both', '1', '1', '1'],
      ['online', '2', '0', '2'],
      ['venue', '1', '1', '0'],
    ])
  })
})
