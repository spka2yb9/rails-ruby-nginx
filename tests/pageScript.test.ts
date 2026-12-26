import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import records from '../examples/page_script/records.json'
import {
  asks,
  describeCross,
  describeSend,
  describeSlots,
  describeWish,
  exchanges,
  linesOf,
  pickBase,
  pickCross,
  pickFull,
  pickLoad,
  pickName,
  pickSend,
  pickSlots,
  pinRows,
  policies,
  states,
  styleRows,
  styles,
  threads,
} from '../src/labs/browser/pageScript'
import { prose } from './ruby'

const path = 'src/chapters/browser/PageScript.tsx'
const text = prose(path)

describe('第50章　画面のJavaScriptからAPIを呼び出す', () => {
  it('scriptの読み込み方で、30秒後の表示とConsoleが変わる', () => {
    const changed = (way: Parameters<typeof pickLoad>[0]) => {
      const { before, after, console } = pickLoad(way)
      return [before, after, console.split('\n')[0]]
    }
    expect(changed('plain')).toEqual(['残り2人', '残り2人', "Uncaught TypeError: Cannot read properties of null (reading 'dataset')"])
    expect(pickLoad('plain').console).toContain(':2:19')
    expect(text).toContain('seats.js の2行目で、null の dataset を')
    expect(changed('module')).toEqual(['残り2人', '残り1人', ''])
    expect(changed('importmap')).toEqual(['残り2人', '残り1人', ''])
    expect(changed('unpinned')[2]).toContain('Failed to resolve module specifier "seats"')
    expect(pickLoad('unpinned').files.map(([path]) => path)).toEqual([expect.stringMatching(/application-\w+\.js$/)])
    expect(pickLoad('importmap').head).toContain('"seats": "/assets/seats-')
  })

  it('間隔だけを変えると、seats.jsのURLだけが変わる', () => {
    expect(pinRows.map(([name, , after]) => [name, after === '変わらない'])).toEqual([
      ['application.js', true],
      ['seats.js', false],
    ])
    expect(text).toContain('変わったのは seats.js のURLだけでした')
    // 最初のコードは、残席数のないページで例外になり、後に読み込む名簿の処理も止める。
    expect(records.sending_v1.roster).toEqual({ console: [expect.stringContaining("reading 'dataset'")], names: [] })
    expect(records.sending_final.roster).toEqual({ console: [], names: ['伊藤'] })
  })

  it('申し込みの結果と、画面の表示が合うかは、コードと状態で変わる', () => {
    const shown = (code: 'v1' | 'v2' | 'final') =>
      states.map(({ value }) => {
        const { arrived, message, booked, honest } = pickSend(code, value)
        return [arrived.map((r) => r[3]).join(' '), message, booked, honest]
      })
    expect(shown('v1')).toEqual(Array(3).fill(['422', '', false, false]))
    expect(shown('v2')).toEqual([
      ['201', '予約番号2で受け付けました', true, true],
      ['302 200', '', false, false],
      ['409', '予約番号undefinedで受け付けました', false, false],
    ])
    expect(shown('final')).toEqual([
      ['201', '予約番号2で受け付けました', true, true],
      ['401', 'ログインし直してください', false, true],
      ['409', '満席です', false, true],
    ])
    expect(pickSend('v1', 'active').arrived[0].slice(1, 3)).toEqual(['あり', 'なし'])
    expect(pickSend('v2', 'expired').received).toMatch(/200\nresponse.ok +true\nContent-Type +text\/html/)
    expect(pickSend('v2', 'expired').console).toContain('is not valid JSON')
    expect(describeSend('v2', 'full')).toBe(
      '青木さんの予約は登録されていません。画面には「予約番号undefinedで受け付けました」と表示されました。',
    )
    // JavaScriptを読み込めなくても、同じフォームから申し込める。
    expect(records.sending_final.plain).toBe('予約番号2で受け付けました')
  })

  it('innerHTMLでは、scriptは実行されず、imgのonerrorは実行される', () => {
    expect(pickName('html', 'plain')).toMatchObject({ text: '青木 葵', ran: false })
    expect(pickName('html', 'script')).toMatchObject({ text: '', ran: false })
    expect(pickName('html', 'image')).toMatchObject({ text: '', title: '書き換えられた', ran: true })
    for (const guest of ['plain', 'script', 'image'] as const) {
      const { name, text, ran } = pickName('text', guest)
      expect([text, ran]).toEqual([name, false])
    }
  })

  it('別のオリジンからの呼び出しは、CORSの設定とメソッドで結果が変わる', () => {
    const seen = asks.map(({ value: ask }) =>
      policies.map(({ value: policy }) => [exchanges(ask, policy).map((e) => e.verdict).join('、'), pickCross(ask, policy).text]),
    )
    expect(seen).toEqual([
      [
        ['JavaScriptに渡さない', ''],
        ['JavaScriptに渡す', '残り2人'],
        ['JavaScriptに渡す', '残り2人'],
      ],
      [
        ['POSTを送らない', ''],
        ['POSTを送らない', ''],
        ['POSTを送る、JavaScriptに渡す', '予約番号2で受け付けました'],
      ],
    ])
    expect(pickCross('read', 'none').arrived.map((r) => r.status)).toEqual([200])
    expect(pickCross('read', 'none').console).toContain("No 'Access-Control-Allow-Origin' header")
    expect(pickCross('write', 'read').arrived.map((r) => r.method)).toEqual(['OPTIONS'])
    expect(exchanges('read', 'read')[0].response).toContain('access-control-allow-origin: https://kouza.example.org')
    expect(describeCross('write', 'read')).toContain('POSTは届かず、予約も登録されていません')
    expect(records.curl).toEqual({ body: '{"seats_left":2}', status: '200' })
  })

  it('SSEだけが、開いたままの画面の数だけPumaのスレッドを使う', () => {
    const free = (channel: 'poll' | 'stream' | 'cable') => (['0', '1', '2', 'closed'] as const).map((c) => pickSlots(channel, c).free)
    expect(threads).toBe(2)
    expect(free('poll')).toEqual([2, 2, 2, 2])
    expect(free('stream')).toEqual([2, 1, 0, 1])
    expect(free('cable')).toEqual([2, 2, 2, 2])
    expect(records.updates.cable.twenty.free).toBe(2)
    expect(pickSlots('stream', '2').waited).toBeNull()
    expect(describeSlots('stream', '2')).toContain('3秒の間に何も返りません')
    // 3つの方法とも、予約が増えると、開いたままの画面が変わる。
    expect(Object.values(records.updates).map((u) => u.shown)).toEqual(Array(3).fill('残り1人'))
    // 2秒ごとの書き込みに失敗して、初めて切断に気づく。
    expect(records.updates.stream.released).toBeGreaterThan(200)
    expect(records.updates.stream.released).toBeLessThan(5000)
    // 本文の見積もり
    expect([300 / 30, (300 / 30) * 0.02, (300 / 10) * 0.02, 12 / 5].map((n) => +n.toFixed(2))).toEqual([10, 0.2, 0.6, 2.4])
    for (const words of ['1秒に10件', '合計0.2秒', '0.6秒なので、スレッド1本分に届きません', '1秒に2.4件']) expect(readFileSync(path, 'utf8')).toContain(words)
  })

  it('同じ仕様変更で、変更した場所と画面の動きが作り方ごとに違う', () => {
    const lines = (wish: 'place' | 'full') =>
      styles.map(({ value }) => linesOf(value, wish).map((f) => [f.file.split('/').at(-1), f.added, f.removed]))
    expect(lines('place')).toEqual([
      [['show.html.erb', 1, 0]],
      [['show.html.erb', 1, 0]],
      [['events_controller.rb', 1, 0], ['event_page.js', 1, 0]],
    ])
    expect(lines('full').map((files) => files.map(([name]) => name))).toEqual([
      ['show.html.erb'],
      ['seats.js', 'show.html.erb'],
      ['event_page.js'],
    ])
    expect(styles.map(({ value }) => pickFull(value).opened.form)).toEqual([true, false, false])
    expect(pickFull('html').opened.message).toBe('満席です')
    expect(describeWish('html', 'full')).toContain('フォームが残り、申し込みを送ると「満席です」と表示されました。')
    expect(styleRows).toEqual([
      ['HTMLだけ', '0行', 'HTML', '表示も申し込みもできる'],
      ['残席数はJavaScript', '11行', 'HTML', '表示も申し込みもできる'],
      ['SPA', '96行', 'HTML、JavaScript 4件、JSON 1件', '何も表示されない'],
    ])
    expect(pickBase('spa').html).toBe(false)
    // JavaScriptのファイルを1つだけ取得できないとき、SPAだけは何も表示されない。
    expect(styles.map(({ value }) => [pickBase(value).missing.failed, pickBase(value).missing.text.includes('夜の天体観測会')])).toEqual([[0, true], [1, true], [1, false]])
    expect(pickBase('spa').missing.text).toBe('')
    expect(text).toContain('4つのファイルのうち1つだけを取得できないようにしても、SPAの画面は空白になりました')
  })
})
