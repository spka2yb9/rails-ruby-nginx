import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  describeFlash,
  describeForm,
  describeLocale,
  describeRemoval,
  editorData as data,
  flashWays,
  formFields,
  formScreens,
  inputs,
  keyLines,
  lastOf,
  localeParts,
  missedLog,
  noticed,
  operationNote,
  operations,
  outcomes,
  pickForm,
  pickLocale,
  pickOperation,
  pickRemoval,
  queries,
  removals,
  targets,
  type LocalePart,
} from '../src/labs/editing/editor'

const app = 'examples/event_editor/app/'
const text = readFileSync('src/chapters/editing/Editor.tsx', 'utf8')
const writes = (sql: string[]) => sql.filter((q) => /^(INSERT|UPDATE|DELETE)/.test(q))

describe('第12章の操作とURL', () => {
  it('7つの操作が、routes の出力と同じメソッド、パス、アクションになる', () => {
    const [head, ...rows] = data.routes
    expect(head.trim().split(/\s+/)).toEqual(['Prefix', 'Verb', 'URI', 'Pattern', 'Controller#Action'])
    const listed = rows.map((r) => r.match(/(GET|POST|PATCH|PUT|DELETE)\s+(\S+)\(\.:format\)\s+(\S+)/)!.slice(1).join(' '))
    const handled = operations.map(({ value }) => {
      const [{ handled, action }] = pickOperation(value)
      return handled.replace(/\/\d+/, '/:id') + ' ' + action
    })
    expect(handled.toSorted()).toEqual(listed.filter((r) => !r.startsWith('PUT')).toSorted())
    expect(listed.filter((r) => r.includes('events#update'))).toHaveLength(2)
  })

  it('操作ごとの説明が、記録と合う', () => {
    const screen = (op: Parameters<typeof pickOperation>[0]) => lastOf(pickOperation(op)).screen!
    expect(screen('index')).toMatch(/夜の天体観測会.*19:00〜20:00[\s\S]*星空写真教室/)
    expect(operationNote.index).toContain('20:00のまま')
    expect(screen('edit')).toContain('value="2027-08-21T20:00"')
    expect(writes(pickOperation('update')[0].sql)).toEqual(["UPDATE events SET events.ends_at = '2027-08-21 12:00:00' WHERE events.id = 7"])
    expect(screen('update')).toContain('8月21日 19:00〜21:00')
    expect(pickOperation('new')[0].sql).toEqual([])
    expect(pickOperation('create')[0]).toMatchObject({ status: 303, location: '/events/9' })
    expect(pickOperation('destroy')[0]).toMatchObject({ sent: 'POST /events/9', handled: 'DELETE /events/9', location: '/events' })
    expect(screen('destroy')).not.toContain('秋の写真教室')
  })

  it('PATCHとDELETEは、_method を付けたPOSTで届く', () => {
    for (const [op, method] of [['update', 'patch'], ['destroy', 'delete'], ['create', undefined]] as const) {
      const [{ sent, fields }] = pickOperation(op)
      expect(sent).toMatch(/^POST /)
      expect(fields!.find(([name]) => name === '_method')?.[1]).toBe(method)
    }
  })

  it('日時は、文字列のカラムから2つのカラムに移っている', () => {
    expect(data.migration.before).toContain('schedule')
    expect(data.migration.after).toEqual(['id', 'title', 'capacity', 'starts_at', 'ends_at', 'called_off_at'])
    expect(data.migration.rows[0]).toEqual([7, '2027-08-21 10:00:00', '2027-08-21 11:00:00'])
  })
})

describe('第12章のフォーム', () => {
  it('2つの書き方で違うのは、action、_method、ボタンの3か所', () => {
    const [byUrl, byModel] = [data.by_url.html, data.forms.edit.html]
    expect(byModel.filter((l) => !byUrl.includes(l))).toEqual([
      '<form action="/events/7" method="post">',
      '  <input type="hidden" name="_method" value="patch">',
      '  <input type="submit" name="commit" value="更新する">',
    ])
    expect(byUrl.filter((l) => !byModel.includes(l))).toHaveLength(2)
    // 省いた後も、違う行がすべて残る。
    expect(keyLines(byModel)).toEqual(expect.arrayContaining(byModel.filter((l) => !byUrl.includes(l))))
    expect(data.forms.new.html[0]).toBe('<form action="/events" method="post">')
    expect(data.forms.new.html.join()).not.toContain('_method')
    expect(data.by_url.events).toEqual([
      [7, '夜の天体観測会', '20:00'],
      [8, '星空写真教室', '20:00'],
      [9, '夜の天体観測会', '21:00'],
    ])
  })

  it('保存できたときだけSQLで書き込み、失敗したときは入力した値を画面に残す', () => {
    for (const { value: screen } of formScreens)
      for (const { value: input } of inputs) {
        const trips = pickForm(screen, input)
        const ok = input === 'ok'
        expect(trips.map((t) => t.status)).toEqual(ok ? [303, 200] : [422])
        expect(writes(queries(trips[0]))).toHaveLength(ok ? 1 : 0)
        expect(describeForm(screen, input).includes('発行されていません')).toBe(!ok)
        const { rows } = formFields(screen, input)
        expect(rows.map((r) => r.name)).not.toContain('authenticity_token')
        expect(rows.every((r) => r.first === '') || screen === 'edit').toBe(true)
        if (!ok) for (const { name, sent } of rows.filter((r) => r.name !== '_method')) expect(trips[0].screen).toMatch(new RegExp(`value="${sent}"[^>]*name="${name.replace(/[[\]]/g, '\\$&')}"`))
      }
    expect(formFields('edit', 'ok').rows.filter((r) => r.first !== r.sent).map((r) => r.name)).toEqual(['event[ends_at]'])
    expect(data.unchanged).toHaveLength(1)
  })

  it('許可していない項目は保存されず、expect ではログにも出ない', () => {
    expect(data.item.params).toMatchObject({ status: 303, saved: null, shown: false })
    expect(missedLog).toContain('"belongings" => "上着"')
    expect(missedLog).not.toMatch(/UPDATE|Unpermitted/)
    expect(data.item.permit.log.filter((l) => l.startsWith('Unpermitted'))).toEqual(['Unpermitted parameter: :belongings'])
    expect(data.item.none.log.some((l) => l.includes("UPDATE events SET events.belongings = '上着'"))).toBe(true)
  })

  it('直し忘れた場所の表が、記録と合う', () => {
    const { column, form, show, names } = data.item
    expect(column).toMatchObject({ label: '持ち物', status: 500 })
    expect(form.label).toBeNull()
    expect(show).toMatchObject({ saved: '上着', shown: false })
    expect(names.label).toBe('Belongings')
  })
})

describe('第12章の通知と影響範囲', () => {
  it('redirect_to では flash、render では flash.now を使ったときだけ、直後の画面にだけ出る', () => {
    const seen = outcomes.map((o) => flashWays.map((w) => noticed(o.value, w.value)))
    expect(seen).toEqual([
      [[true, false], [false, false]],
      [[true, true], [true, false]],
    ])
    expect(describeFlash('failed', 'flash')).toContain('次に開いた一覧にも')
    expect(describeFlash('saved', 'now')).toContain('どちらの画面にも表示されません')
  })

  it('ファイルごとに、表示が変わる画面の数が違う', () => {
    expect(data.reach.map(([path, seen]) => [String(path).split('/').at(-1), (seen as boolean[]).filter(Boolean).length])).toEqual([
      ['application.html.erb', 4],
      ['_form.html.erb', 2],
      ['edit.html.erb', 1],
      ['events_helper.rb', 2],
    ])
    expect(data.comments[0]).toBe('BEGIN app/views/layouts/application.html.erb')
  })
})

describe('第12章の日本語の表示', () => {
  const all = localeParts.map((p) => p.value)
  const without = (part: LocalePart) => pickLocale(new Set(all.filter((p) => p !== part)))

  it('本文の英語と日本語の表が、記録と合う', () => {
    const plain = data.locale.english.replaceAll('&#39;', "'")
    for (const english of ['>Title<', "Title can't be blank", 'Ends at must be greater than 2027-08-21 19:00:00 +0900', 'value="Update Event"']) {
      expect(plain).toContain(english)
      expect(text).toContain(english.replace(/^>|<$|^value="|"$/g, ''))
    }
    for (const japanese of ['イベント名', 'イベント名を入力してください', '終了日時は開始日時より後にしてください', '更新する']) {
      expect(pickLocale(new Set(all)).form).toContain(japanese)
      expect(text).toContain(japanese)
    }
  })

  it('外した項目に応じて、英語、Translation missing、例外に変わる', () => {
    expect(without('names').form).toContain('Titleを入力してください')
    expect(without('names').form).not.toContain('Translation missing')
    const keys = without('errors').form.split('<li>')[1].match(/ja\.\S+blank/g)
    expect(keys).toEqual([
      'ja.activerecord.errors.models.event.attributes.title.blank',
      'ja.activerecord.errors.models.event.blank',
      'ja.activerecord.errors.messages.blank',
      'ja.errors.attributes.title.blank',
      'ja.errors.messages.blank',
    ])
    expect(without('buttons').form).toContain('Update Event')
    expect(without('formats').page).toMatchObject({ status: 500, error: ['ActionView::Template::Error', 'Translation missing: ja.time.formats.event'] })
    expect(describeLocale(new Set(all))).toContain('日本語で')
    for (const { value } of localeParts) expect(describeLocale(new Set(all.filter((p) => p !== value)))).not.toContain('日本語で')
    expect(data.raised).toEqual({
      true: ['Title', 'I18n::MissingTranslationData'],
      ':strict': ['I18n::MissingTranslationData', 'I18n::MissingTranslationData'],
    })
  })
})

describe('第12章の削除と中止', () => {
  it('方法ごとに残る行と説明が、記録と合う', () => {
    const left = (t: (typeof targets)[number]['value']) =>
      removals.map(({ value }) => {
        const { trips, events, reservations } = pickRemoval(value, t)
        return [trips[0].status, events.some((e) => e[0] === Number(t)), reservations.filter((r) => r[1] === Number(t)).length]
      })
    expect(left('9')).toEqual([[303, false, 0], [303, false, 0], [303, false, 0], [303, true, 0]])
    expect(left('7')).toEqual([[500, true, 2], [303, false, 0], [422, true, 2], [303, true, 2]])
    expect(pickRemoval('none', '7').trips[0].error![0]).toBe('ActiveRecord::InvalidForeignKey')
    expect(lastOf(pickRemoval('destroy', '7').trips).screen).toMatch(/role="status">イベントを削除しました。</)
    expect(lastOf(pickRemoval('restrict', '7').trips).screen).toContain('予約が存在しているので削除できません')
    expect(lastOf(pickRemoval('call_off', '7').trips).screen).toContain('このイベントは中止になりました。')
    expect(describeRemoval('destroy', '7')).toContain('予約2件も削除')
    expect(describeRemoval('none', '7')).toContain('予約2件は残っています')
  })

  it('予約の有無を調べた後に予約が入っても、外部キー制約で予約が残る', () => {
    const at = (word: string) => data.late.sql.findIndex((q) => q.startsWith(word))
    expect([at('SELECT 1 AS one'), at('INSERT INTO reservations'), at('DELETE FROM events')]).toEqual([2, 3, 4])
    expect(data.late).toMatchObject({ status: 500, error: 'ActiveRecord::InvalidForeignKey', kept: 1 })
  })

  it('壊した場所ごとに、別のテストが失敗する', () => {
    const failed = (k: keyof typeof data.specs) => data.specs[k].map(([, status]) => status === 'failed')
    expect(failed('none')).toEqual([false, false, false])
    expect(failed('params')).toEqual([true, true, false])
    expect(failed('order')).toEqual([false, true, false])
    expect(failed('dependent')).toEqual([false, false, true])
  })

  it('載せるコードは82文字以内', () => {
    const files = ['app/controllers/events_controller.rb', 'app/models/event.rb', 'app/views/events/_form.html.erb', 'app/views/layouts/application.html.erb', 'app/helpers/events_helper.rb', 'config/locales/ja.yml', 'spec/requests/events_spec.rb']
    for (const f of files) for (const line of readFileSync(app + f, 'utf8').split('\n')) expect(line.length, f + ' ' + line).toBeLessThanOrEqual(82)
  })
})
