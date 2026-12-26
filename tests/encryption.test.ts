import { describe, expect, it } from 'vitest'
import {
  codes,
  illness,
  keyRows,
  migration,
  modes,
  plainly,
  readNotes,
  savings,
  searchesOf,
  short,
  sightsOf,
  stages,
  summaryOf,
  type Code,
  type Saving,
  type Stage,
} from '../src/labs/members/encryption'

const readable = (saving: Saving) => sightsOf(saving).map((sight) => sight.readable)
const outcomes = (code: Code, stage: Stage) => readNotes(code, stage).map(({ outcome }) => outcome)
const decryption = 'ActiveRecord::Encryption::Errors::Decryption'

describe('第17章 カラムの暗号化の記録', () => {
  it('暗号化すると、テーブル、バックアップ、SQLのログではメモを読めず、Railsを通すと読める', () => {
    expect(readable('plain')).toEqual([true, true, true, false, true, true])
    for (const { value } of savings.slice(1)) expect(readable(value)).toEqual([false, false, false, false, true, true])
    for (const { value } of savings) {
      expect(modes[value].inspect).toContain('note: [FILTERED]')
      expect(modes[value].parameters).toContain('"note" => "[FILTERED]"')
    }
    expect(modes.plain.sql).toContain(illness)
    expect(modes.encrypted.sql).not.toContain('ぜんそく')
  })
  it('deterministic: true を付けたときだけ完全に一致する検索ができ、同じメモが同じ暗号文になる', () => {
    expect(savings.map(({ value }) => searchesOf(value).map(([, found]) => found))).toEqual([
      ['予約番号1と2', '予約番号1と2', '予約番号1と2'],
      ['見つからない', '見つからない', 'なし'],
      ['予約番号1と2', '見つからない', '予約番号1と2'],
    ])
  })
  it('平文と暗号文が混ざった間は、support_unencrypted_data: true を付けたコードだけがすべて読める', () => {
    const table = codes.map(({ value }) => stages.map((stage) => outcomes(value, stage.value)))
    const [text, cipher, error] = ['text', 'cipher', 'error']
    expect(table).toEqual([
      [[text, text, text], [text, text, text, cipher], [cipher, cipher, cipher, cipher]],
      [[error, error, error], [error, error, error, text], [text, text, text, text]],
      [[text, text, text], [text, text, text, text], [text, text, text, text]],
    ])
    expect(stages.map(({ value }) => migration.states[value].left)).toEqual([3, 3, 0])
    expect(summaryOf('encrypted', 'before')).toBe('3件のメモを復号できず、例外が発生しました。')
    expect(summaryOf('plain', 'after')).toBe('4件のメモが、暗号文のまま画面に表示されました。')
    expect(summaryOf('migrating', 'during')).toBe('すべてのメモを読めました。テーブルには平文のメモが3件残っています。')
    expect(readNotes('encrypted', 'before')[0].shown).toBe(decryption)
    expect(migration.encrypt_sql).toHaveLength(4)
    expect(migration.encrypt_sql.join()).not.toContain('updated_at')
  })
  it('decryptで平文に直すと、前のコードで4件とも読める', () => {
    const { read, left } = migration.reverted
    expect(left).toBe(4)
    expect(read).toHaveLength(4)
    expect(JSON.stringify(read)).not.toContain('{')
    expect(read[2]).toEqual([3, illness])
  })
  it('鍵を2つ並べている間だけ両方を読め、全件を暗号化し直すと新しい鍵だけで読める', () => {
    expect(keyRows).toEqual([
      ['古い鍵だけ', '双眼鏡を借りたい', decryption],
      ['古い鍵、新しい鍵の順', '双眼鏡を借りたい', '寝袋を借りたい'],
      ['新しい鍵だけ', decryption, '寝袋を借りたい'],
    ])
    expect(migration.rotated).toEqual([[1, '双眼鏡を借りたい'], [5, '寝袋を借りたい']])
    expect(migration.unnoticed).toMatch(/^\{"p":/)
    expect(plainly(migration.scheme.without)).toBe(decryption)
    expect(migration.scheme.with).toBe('防寒着を借りたい')
    expect(migration.fixed_key).toBe("Deterministic encryption keys can't be rotated")
    expect(migration.missing_key).toBe('Missing Active Record encryption credential: active_record_encryption.primary_key')
  })
  it('varchar(255) には51文字まで保存でき、textに変えると75文字も保存できる', () => {
    const { sizes, limit, fits, error, after_text } = migration.column
    expect(sizes).toEqual([[8, 102], [21, 154], [51, 255], [52, 259], [75, 307]])
    expect(limit).toBe(51)
    expect([fits, after_text]).toEqual([null, null])
    expect(error).toMatch(/^ActiveRecord::ValueTooLong: .*Data too long for column 'note'/)
  })
  it('暗号文を短く表示し、記録にマシンのパスやパスワードを含まない', () => {
    expect(short(modes.encrypted.select)).toMatch(/^\{"p":"[^"]{8}…$/)
    expect(short('暗号化していないメモ')).toBe('暗号化していないメモ')
    expect(JSON.stringify({ modes, migration })).not.toMatch(/\/home\/|\/tmp\/|LAB_PASSWORD|a{32}|b{32}|c{32}|d{32}/)
  })
})
