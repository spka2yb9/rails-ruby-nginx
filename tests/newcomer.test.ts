import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import records from '../examples/onboarding/records.json'
import { asked, compare, header, jobs, manual, setup, sheet, stops, week, type Way } from '../src/labs/team/newcomer'
import { prose } from './ruby'

const text = prose('src/chapters/team/Newcomer.tsx')
const says = (...words: string[]) => words.forEach((w) => expect(text).toContain(w))

describe('第101章　新しいメンバーに仕事を任せる', () => {
  it('手順書のとおりに実行すると3回止まり、書き足した手順で最後まで進む', () => {
    expect(stops).toEqual({
      ruby: 'Your Ruby version is 3.3.0, but your Gemfile specified 3.4.13',
      env: 'KeyError: key not found: "MEMBER_SERVICE_URL"',
      mysql: "Mysql2::Error::ConnectionError: Can't connect to MySQL server on '127.0.0.1:3306' (111)",
    })
    expect(records.done.ok).toBe(true)
    expect(records.tables.lines).toContain('events')
    expect((['told', 'later', 'self'] as const).map((fix) => manual(fix).length)).toEqual([4, 5, 7])
    expect(manual('told').every((l) => !l.state)).toBe(true)
    expect(manual('later').find((l) => l.state)?.text).toBe('3. ローカルのMySQLを起動する')
    expect(JSON.stringify(records)).not.toMatch(/\/(tmp|home)\//)
    says('4行の手順を順番に実行し、3回止まりました', '手順書に3行が加わり')
  })

  it('compose.yaml は、CIと同じMySQLを使い、自分のPCからの接続だけを受け付ける', () => {
    const compose = readFileSync('examples/onboarding/app/compose.yaml', 'utf8')
    const mysql = /image: (mysql:\S+)/
    expect(mysql.exec(compose)?.[1]).toBe(mysql.exec(readFileSync('examples/pipeline/workflows/ci.yml', 'utf8'))?.[1])
    expect([...compose.matchAll(/- "([\d.]+):(\d+):\2"/g)].map((m) => [m[1], m[2]])).toEqual([['127.0.0.1', '3306'], ['127.0.0.1', '6379']])
    says('本番とCIは8.4です', '自分のPCからの接続だけを受け付けます')
  })

  it('その場で手順書を直すと、次に加わる人が環境の用意に使う時間が短くなる', () => {
    const hours = (fix: 'told' | 'later' | 'self') => setup(fix).rows.map((r) => r.parts.reduce((n, p) => n + p.value, 0))
    expect([hours('told'), hours('later'), hours('self')]).toEqual([[9.5, 9.5], [9.5, 7], [11, 2]])
    expect([setup('told').next, setup('later').next, setup('self').next]).toEqual([3, 2, 0])
    says('担当Cと同じ9時間半を使います', '次に加わる人は2時間で環境を用意できる', '担当Cが使う時間は1時間半増えますが')
  })

  it('最初の週の結果は、相談する相手と最初の変更で変わる', () => {
    const start = week('anyone', 'report')
    const asking = week('one', 'report')
    const best = week('one', 'text')
    expect([start, asking, best].map((w) => [w.ready, w.released])).toEqual([
      ['8月17日 15時', '8月24日 10時'],
      ['8月16日 17時30分', '8月23日 10時'],
      ['8月16日 17時30分', '8月18日 10時'],
    ])
    expect([start.tone, best.tone]).toEqual(['bad', 'good'])
    // どの日も7時間で、手順書を直す時間は合計1時間半
    for (const row of [...start.rows, ...best.rows]) expect(row.parts.reduce((n, p) => n + p.value, 0)).toBe(7)
    const spent = (w: typeof start, name: string) => w.rows.flatMap((r) => r.parts).filter((p) => p.name === name).reduce((n, p) => n + p.value, 0)
    expect([spent(start, '手順の実行'), spent(start, '調べる、返事を待つ'), spent(start, '手順書の修正')]).toEqual([2, 7.5, 1.5])
    expect(spent(best, '調べる、返事を待つ')).toBe(3)
    says('担当Cの環境がそろうまでに11時間かかります', 'そのうち7時間半は', '返事を待つ時間は1回30分', '18日の10時に本番へ出ました', '書くのに16時間、レビューと修正に12時間')
  })

  it('CSVの列は第60章と同じで、4列目が名前でなくなるのは作業名だけを伝えたときだけ', () => {
    const csv = readFileSync('examples/booking_export/app/app/models/booking_csv.rb', 'utf8')
    expect(/HEADER = %w\[(.+?)\]/.exec(csv)?.[1].split(' ')).toEqual(header)
    const ways = Object.keys(jobs) as Way[]
    expect(ways.map((w) => sheet(w).head[3])).toEqual(['開催日時', '名前', '名前', '名前'])
    expect(sheet('name').row[3]).toBe('2027-08-21 19:00')
    for (const w of ways) expect(sheet(w).row).toHaveLength(header.length + 1)
    expect(ways.map((w) => [jobs[w].minutes, jobs[w].asked, jobs[w].redo])).toEqual([[5, 0, 2], [50, 0, 1], [15, 1, 0], [20, 1, 0]])
    says('2回やり直しになった', '50分かかりました', '依頼文を書く時間は20分')
  })

  it('面接は、質問と評価の書き方で、比べられる観点と分かれた評価の数が変わる', () => {
    expect(compare('free', 'talk')).toMatchObject({ ready: 0, split: 0, tone: 'bad' })
    expect(compare('same', 'talk')).toMatchObject({ ready: 4, split: 0 })
    expect(compare('same', 'alone')).toMatchObject({ ready: 4, split: 2, tone: 'good' })
    expect(asked.free.filter((q) => q.fit)).toHaveLength(1)
    says('面接で見る観点を4つ決めました', '応募者2に聞けたのも4つのうち1つです', '評価が分かれた所が2か所')
  })
})
