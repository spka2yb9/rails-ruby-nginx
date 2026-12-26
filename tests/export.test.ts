import { describe, expect, it } from 'vitest'
import {
  accessBeats,
  accessResult,
  brokenRows,
  cellOf,
  costData,
  deliveries,
  exportData,
  guards,
  halts,
  jobResult,
  makes,
  marks,
  memoryRows,
  openers,
  opens,
  outcomes,
  pickAccess,
  pickCost,
  pickJob,
  pickResume,
  pickSheet,
  pickSmall,
  resumeResult,
  screenText,
  sheetResult,
  sizes,
  smallResult,
  timeRows,
} from '../src/labs/schedule/export'
import { prose } from './ruby'

const text = prose('src/chapters/schedule/Export.tsx')

describe('第60章　大量の予約をファイルに出力する', () => {
  it('コンマでつなぐと3件を元の値で読めず、generate_lineなら4件とも読める', () => {
    const { lines, columns } = pickSmall('joined')
    expect(columns).toHaveLength(6)
    expect(lines.map((l) => (l.error ? 'エラー' : l.cells.length))).toEqual([6, 7, 'エラー', 6, 1])
    expect(lines.map((l) => l.cells.filter((c) => c.wrong).length)).toEqual([0, 4, 0, 1, 1])
    expect(smallResult('joined').good).toBe(false)
    const good = pickSmall('generated')
    expect(good.lines.map((l) => l.cells.length)).toEqual([6, 6, 6, 6])
    expect(smallResult('generated').good).toBe(true)
    expect(good.text).toContain('"""土星の輪""を見たいです"')
  })

  it('ダブルクリックで開くと3件の値が変わり、数式はリンクになる', () => {
    const [phone, people, foreign, formula] = exportData.cells.plain.map((c) => cellOf(c.value))
    expect(phone).toEqual({ text: '9012345678', kind: 'number' })
    expect(people).toEqual({ text: '2月3日', kind: 'number' })
    expect(foreign).toEqual({ text: '8.19012E+11', kind: 'number' })
    expect(formula).toEqual({ text: '地図はこちら', kind: 'link' })
    // タブを付けた値は、文字列として表示する。
    expect(exportData.cells.safe.map((c) => cellOf(c.value).kind)).toEqual(['number', 'number', 'text', 'text'])
  })

  it('文字化けするのはBOMのないファイルをダブルクリックで開いたときだけで、タブを付けると2件が元の値と違う', () => {
    for (const { value: mark } of marks)
      for (const { value: guard } of guards)
        for (const { value: open } of opens) {
          const { garbled, rows } = pickSheet(mark, guard, open)
          expect(garbled).toBe(mark === 'without' && open === 'click')
          expect(rows.map((r) => r.id)).toEqual(['1', '2', '3', '4'])
          expect(rows[0].name.text === '伊藤').toBe(!garbled)
          expect(rows.filter((r) => !r.same)).toHaveLength(guard === 'safe' ? 2 : 0)
        }
    expect(sheetResult('with', 'plain', 'import')).toEqual({ good: true, text: '4件とも、元の値のまま表示されました。' })
    expect(sheetResult('with', 'plain', 'click').good).toBe(false)
    expect(sheetResult('with', 'safe', 'click').good).toBeUndefined()
    expect(exportData.bom).toBe('EF BB BF')
    expect(exportData.cp932).toBe('Encoding::UndefinedConversionError: U+1F52D from UTF-8 to Windows-31J')
  })

  it('本文の時間とメモリは、測定した値と合う', () => {
    const [all, batches, stream] = pickCost('100000')
    expect(all.peak).toBeGreaterThan(batches.peak)
    expect(batches.peak).toBeGreaterThan(stream.peak)
    expect(stream.first).toBeLessThan(all.first / 5)
    const slow = costData.rows.find((r) => r.way === 'subquery')!
    expect(slow.last).toBeGreaterThan(batches.last * 2)
    expect(text).toContain(`10万件では${all.last}秒かかり、PumaのRSSは130MBから${all.peak}MBに増えました`)
    expect(text).toContain(`メモリの最大値は${batches.peak}MBになりました`)
    expect(text).toContain(`SQLは${all.sql}回から${batches.sql}回に増えましたが、かかった時間は${batches.last}秒`)
    expect(text).toContain(`この書き方では${slow.last}秒かかりました`)
    expect(text).toContain(`最初の1行は${stream.first}秒で届きました`)
    // 1行ずつ送信すると最後の行が遅くなり、1,000件分をつなげて渡すとfind_eachと同じくらいになる。
    const chunks = costData.rows.find((r) => r.way === 'chunks')!
    expect(stream.last).toBeGreaterThan(chunks.last * 1.2)
    expect(text).toContain(`最後の行が届くまでの時間は${stream.last}秒に延びました`)
    expect(text).toContain(`${chunks.last}秒まで短くなり、メモリの最大値は${chunks.peak}MB`)
    expect(text).toContain(`${costData.crowd.last}秒かかり、その間に別の画面を開いた人は${costData.crowd.other}秒待たされました`)
    expect(costData.rows.every((r) => Math.abs(r.before - 130) <= 1)).toBe(true)
    expect(timeRows('1000').every((r) => r.parts[0].value <= 0.15)).toBe(true)
    expect(memoryRows('100000')[0].parts.reduce((n, p) => n + p.value, 0)).toBe(all.peak)
    expect(sizes.map((s) => s.label)).toEqual(['1,000件', '10,000件', '100,000件'])
  })

  it('途中の例外で200のままになるのは、send_streamだけ', () => {
    expect(brokenRows).toEqual([
      ['each', '500', 'なし', '0'],
      ['find_each', '500', 'なし', '0'],
      ['send_stream', '200', '40,001行（列名を含む）', '0'],
    ])
  })

  it('強制終了されると作成中のままになり、タスクが再開すれば完成する', () => {
    const last = Object.fromEntries(outcomes.map(({ value }) => [value, pickJob(value).states.at(-1)!]))
    expect(Object.values(last).map((s) => s.state)).toEqual(['finished', 'failed', 'running', 'finished'])
    expect(Object.values(last).map((s) => s.mails)).toEqual([1, 0, 0, 1])
    expect(outcomes.map(({ value }) => jobResult(value).good)).toEqual([true, false, false, true])
    expect(screenText(last.killed.screen)).toBe('作成しています（100,000件のうち40,000件）。')
    expect(text).toContain('「作成しています（100,000件のうち40,000件）」から変わりません')
    expect(last.killed.queued).toBe(0)
    for (const { value } of outcomes) expect(pickJob(value).beats).toHaveLength(pickJob(value).states.length)
    // 作成中にもう一度ボタンを押しても、依頼は増えない。
    expect(exportData.job.again).toEqual({ after_finished: 2, while_requested: 2 })
  })

  it('続きから作ると、デプロイでは0件、強制終了では1万件だけをやり直す', () => {
    const extra = makes.map(({ value }) => halts.map((h) => pickResume(value, h.value).extra))
    expect(extra).toEqual([
      [40_000, 40_000],
      [0, 10_000],
    ])
    for (const { value } of makes)
      for (const h of halts) {
        expect(pickResume(value, h.value).file).toMatchObject({ rows: 100_000, repeated: 0, missing: 0 })
        expect(resumeResult(value, h.value).good).toBe(value === 'parts')
      }
    expect(pickResume('parts', 'KILL').file.unused).toBe(1)
    expect(pickResume('parts', 'KILL').first).toEqual(['kept', 'kept', 'kept', 'lost', ...Array(6).fill('none')])
    expect(pickResume('parts', 'KILL').second.filter((b) => b === 'kept')).toHaveLength(7)
    expect(pickResume('scratch', 'TERM').trigger).toContain('Sidekiq')
    expect(pickResume('scratch', 'KILL').trigger).toContain('定期実行のタスク')
    expect(exportData.duplicated).toEqual({ error: 'BookingExport::AlreadySaved', parts: 1, written: 10_000 })
  })

  it('権限を外れた人が開けるのは、メールに書いた期限付きのURLだけ', () => {
    const statuses = deliveries.map(({ value }) => openers.map((o) => pickAccess(value, o.value).status))
    expect(statuses).toEqual([
      [200, 200, 200, 404],
      [200, 401, 404, 404],
    ])
    expect(accessResult('mail', 'left').good).toBe(false)
    expect(accessResult('page', 'left').good).toBe(true)
    expect(accessBeats('page', 'host')).toHaveLength(3)
    expect(accessBeats('page', 'nobody')).toHaveLength(2)
    const { access } = exportData
    expect(access.page.guest.status).toBe(404)
    // 期限を書き換えたURL、1分を過ぎたURL、ファイルを削除した後のURLは開けない。
    expect([access.rewritten, access.short.after, access.mail.purged].map((r) => r.status)).toEqual([404, 404, 404])
    expect(access.short.within.status).toBe(200)
    expect(access.signed_id).toEqual({ within: true, after: false })
  })
})
