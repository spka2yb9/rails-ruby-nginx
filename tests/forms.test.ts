import { expect, it } from 'vitest'
import records from '../examples/event_forms/records.json'
import * as f from '../src/labs/models/forms'

const items = (rows: { schedule_items: (string | null)[][] }) => rows.schedule_items.map((r) => r.slice(1).join(' '))

it('1行ずつ保存すると、エラーでも2行が変わる。まとめて保存すると1行も変わらない', () => {
  const rows = f.pickSave('rows', 'blank')
  expect(rows.status).toBe(422)
  expect(items(rows.after)).toEqual(['8/21 19:10 受付と説明', '8/21 19:30 月の観察', '8/21 20:25 星座の話'])
  expect(rows.transactions.map((t) => t.end)).toEqual(['COMMIT', 'ROLLBACK', 'COMMIT'])
  // 保存されている値が表示され、入力した内容とエラーの文が消える
  expect(rows.screen!.rows[1]).toEqual({ starts_at: '19:30', title: '月の観察', errors: [] })
  expect(rows.screen!.errors).toEqual([])
  for (const saving of ['top', 'each'] as const) {
    const run = f.pickSave(saving, 'blank')
    expect(run.after).toEqual(run.before)
    expect(run.screen!.rows[1].starts_at).toBe('19:40')
    expect(f.pickSave(saving, 'good').transactions).toMatchObject([{ end: 'COMMIT', sql: { length: 3 } }])
  }
  expect(f.pickSave('top', 'blank').screen!.errors).toEqual(['進行表の内容を入力してください'])
  expect(f.pickSave('each', 'blank').screen!.rows[1].errors).toEqual(['内容を入力してください'])
  expect(f.pickSave('rows', 'good').transactions).toHaveLength(3)
})

it('fields_for は行の番号と、保存済みの行のIDの隠しフィールドを付ける', () => {
  expect(f.firstRow.map((i) => i.name.replace('event[schedule_items_attributes][0]', ''))).toEqual([
    '[starts_at]', '[title]', '[_destroy]', '[_destroy]', '[id]',
  ])
  expect(records.fields.some((i) => i.name === 'event[schedule_items_attributes][3][id]')).toBe(false)
})

it('許可する項目によって、追加、更新、404、別のイベントへの移動に分かれる', () => {
  const at = (permit: f.Permit, edit: f.Edit) => f.pickPermit(permit, edit)
  expect(at('no_id', 'edit').writes).toEqual(['INSERT', 'INSERT', 'INSERT'])
  expect(at('screen', 'edit').writes).toEqual(['UPDATE'])
  expect(at('screen', 'remove').writes).toEqual(['DELETE'])
  expect(at('screen', 'photo')).toMatchObject({ status: 404, writes: [] })
  expect(at('screen', 'move').writes).toEqual([])
  expect(at('event_id', 'move').after.schedule_items[2]).toEqual(['3', '8', '8/21 20:15', '星座の話'])
  for (const { value } of f.edits) expect(at('single', value)).toMatchObject({ status: 303, writes: [] })
  expect(at('no_id', 'edit').sent.columns).toEqual([
    { name: 'id', kept: false },
    { name: 'starts_at', kept: true },
    { name: 'title', kept: true },
  ])
  expect(at('screen', 'move').sent.columns.at(-1)).toEqual({ name: 'event_id', kept: false })
  // 空の行と、ほかの主催者のイベント
  expect(records.kept_blank.screen.rows[3].errors).toHaveLength(2)
  expect(records.other_event).toBe(404)
})

it('uniqueness は同じ送信の重複を見逃し、入れ替えと置き換えをエラーにする', () => {
  const saved = (check: f.Check) => f.changes.map(({ value }) => f.pickCheck(check, value).value)
  expect(saved('none')).toEqual([true, true, true])
  expect(saved('uniqueness')).toEqual([true, false, false])
  expect(saved('event')).toEqual([false, true, true])
  expect(f.checks.map(({ value }) => f.changes.map((c) => f.describeCheck(value, c.value)[1]))).toEqual([
    ['bad', 'good', 'good'],
    ['bad', 'bad', 'bad'],
    ['good', 'good', 'good'],
  ])
  expect(f.pickCheck('uniqueness', 'replace').errors).toEqual([{ title: '天の川の話', errors: ['開始時刻はすでに存在します'] }])
  // 確認のSELECTを実行した時点では、行はまだ変わっていない
  const steps = f.pickCheck('uniqueness', 'same').steps
  expect(steps.findIndex((s) => s.rows)).toBeGreaterThan(steps.findLastIndex((s) => s.sql.startsWith('SELECT 1')))
  const { facts } = records
  expect(facts.unique_index.class).toBe('ActiveRecord::RecordNotUnique')
  expect(facts.early).toMatchObject({ saved: false, rows: [[], [], []] })
  expect(facts.rows_only).toMatchObject({ saved: true, errors: [] })
  expect([facts.two_editors.saved, facts.locked_editors.saved]).toEqual([[true, true], [true, false]])
})

it('フォームオブジェクトだけが、再送信、エラーの表示、同時の送信のすべてに対応する', () => {
  const screens = (way: f.Way, situation: f.Situation) => f.pickSignup(way, situation).flatMap((s) => s.screens.map(f.shown))
  const taken = 'メールアドレスはすでに存在します'
  const full = '満席か、受付が終了しています'
  expect(screens('steps', 'full')).toEqual([full, taken])
  expect(screens('transaction', 'full')).toEqual([full, '募集ページへ移動'])
  expect(screens('transaction', 'blank')).toEqual(['メールアドレスを入力してください'])
  expect(screens('form', 'blank')).toEqual(['メールアドレスを入力してください、予約名を入力してください'])
  expect(screens('transaction', 'twice')[1]).toBe('エラーページ（RecordNotUnique）')
  expect(screens('form', 'twice')[1]).toBe(taken)
  // 満席の後に会員だけが残るのは、順番に保存した場合だけ
  const left = f.ways.map(({ value }) => f.pickSignup(value, 'full')[0].after.accounts.length - 5)
  expect(left).toEqual([1, 0, 0])
  expect(records.facts.model_rule).toEqual({ saved: false, errors: ['予約名は10文字以内で入力してください'], accounts: 0 })
})

it('同じ5つのテストの失敗は、書く場所によって変わる', () => {
  const results = (place: f.Place) => f.pickSpecs(place).map((e) => e.result)
  expect(results('nested')).toEqual(['期待どおり', '履歴がない', '会員と予約が残った', '会員と予約が残った', '期待どおり'])
  expect(results('steps')).toEqual(['期待どおり', '期待どおり', '会員だけが残った', '会員だけが残った', '会員だけが残った'])
  expect(new Set(results('form'))).toEqual(new Set(['期待どおり']))
  expect(f.places.map(({ value }) => f.describePlace(value)[1])).toEqual(['bad', 'bad', 'good'])
})

it('実行記録に、パスワードとそのハッシュを残さない', () => {
  expect(JSON.stringify(records)).not.toMatch(/password|\$2a\$/i)
})
