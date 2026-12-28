import { describe, expect, it } from 'vitest'
import { workdays } from '../src/labs/lead/plan'
import { best, candidates, explain, free, interrupted, lawRest, pace, plan, prepare, rank, remaining, revise, started, usual, whole, winter, winterRoom } from '../src/labs/team/roadmap'
import { prose } from './ruby'

const text = prose('src/chapters/team/Roadmap.tsx')
const says = (...words: string[]) => words.forEach((w) => expect(text).toContain(w))
const sum = (values: number[]) => values.reduce((n, v) => n + v, 0)
const names = (list: { name: string }[]) => list.map((c) => c.name)

describe('第103章　半年間の開発計画を立てる', () => {
  it('期限と法律に関係する4件は、先に取り分けないと上位8件に入らない', () => {
    expect(['要望', '設計', '期限'].map((k) => candidates.filter((c) => c.kind === k).length)).toEqual([14, 6, 3])
    expect(sum(candidates.map((c) => c.days))).toBe(366)
    expect(rank('asked').top[0]).toMatchObject({ name: '名簿の五十音順', asked: 12, people: 3 })
    expect(rank('people').top[0]).toMatchObject({ name: '領収書の発行', asked: 3, people: 60 })
    expect(names(rank('people').top)).not.toContain('名簿の五十音順')
    expect(rank('lost').top[0]).toMatchObject({ name: 'テストの実行時間の短縮', lost: 15, days: 10 })
    expect((['asked', 'people', 'lost', 'due'] as const).map((o) => rank(o).places.length)).toEqual([4, 4, 4, 0])
    expect(sum(rank('due').top.slice(0, 4).map((c) => c.days))).toBe(33)
    // 20人日で終わるなら、コンビニでの支払いの順番は上がる
    expect(5 / 20).toBeGreaterThan(1 / 5)
    says('要望が14件、直したい設計が6件、期限のある作業が3件', '合計すると366人日', '1位の「名簿の五十音順」は12回', '25分が67件分で、約28時間', '1人日で1.5時間になります', '先に並んだ4件は合計33人日です')
    expect(Math.round((67 * 25) / 60)).toBe(28)
  })

  it('使える時間から割り込みを引いた量を約束すると、14件が3月までに終わる', () => {
    expect([whole, free, usual]).toEqual([720, 300, 18])
    expect(Math.max(...interrupted.map((i) => i[1]))).toBe(31)
    expect(workdays.filter((d) => d.startsWith('2027-10'))).toHaveLength(20)
    const all = plan('300', 'none', 'first')
    expect([all.count, all.left.length, sum(all.bars[1].parts.map((p) => p.value))]).toEqual([20, 0, 298])
    expect(plan('300', 'usual', 'first').left).toHaveLength(5)
    const promised = plan('180', 'usual', 'first')
    expect([promised.count, promised.left.length, promised.spare, promised.tone]).toEqual([14, 0, 12, 'good'])
    expect(promised.result).toContain('アップグレードは10月7日に終わります')
    const late = plan('180', 'usual', 'last')
    expect([late.left.length, late.tone]).toEqual([0, 'bad'])
    expect(late.result).toContain('アップグレードが終わるのは2月')
    expect(names(plan('180', 'heavy', 'first').left)).toEqual(['通知の処理の整理', '使っていない集計テーブルの削除'])
    // 12月までの6件と、1月からの8件
    expect(promised.rows.slice(0, 3).flatMap((r) => r[2].split('、'))).toHaveLength(6)
    expect(promised.rows.slice(3, 6).flatMap((r) => r[2].split('、'))).toHaveLength(8)
    says('選んだ20件は298人日', '割り込みは半年で108人日になり', '192人日まで減りました', '12人日が余りました', '約束しなかった120人日は割り込みに使います', 'アップグレードは10月7日に終わります')
    // 技術的負債を直す作業は、約束した14件のうち4件
    const chosen = promised.rows.slice(0, 6).flatMap((r) => r[2].split('、'))
    const debt = candidates.filter((c) => c.kind === '設計' && chosen.includes(c.name))
    expect([debt.length, sum(debt.map((c) => c.days))]).toEqual([4, 47])
    expect(47 / 180).toBeCloseTo(0.26, 2)
    says('約束した14件のうち4件は', '合計47人日で、180人日の約4分の1')
  })

  it('施行日が決まる前に設計まで進めると、4月でも7月でも間に合う', () => {
    const results = (['none', 'design', 'all'] as const).map((a) => (['2028-04-01', '2028-07-01'] as const).map((f) => prepare(a, f)))
    expect(results.map((r) => r.map((p) => [p.ready, p.margin, p.days]))).toEqual([
      [['2028-08-07', -128, 0], ['2028-08-07', -37, 0]],
      [['2028-03-21', 11, 40], ['2028-06-19', 12, 15]],
      [['2028-02-07', 54, 40], ['2028-02-07', 145, 40]],
    ])
    expect(results[1][0].rows[1].periods[0].to).toBe('2027-11-22')
    // 専門家に表を渡す10月22日は、調べる3週の最後の金曜日。返事を待つ11月5日は、設計している間に来る
    expect(results[1][0].rows[0].periods[0].to).toBe('2027-10-25')
    expect(['2027-10-22', '2027-11-05'].map((d) => new Date(d).getUTCDay())).toEqual([5, 5])
    says('調べる作業が終わる10月22日（金）に渡し、11月5日（金）までに返事をもらう')
    expect([lawRest, candidates.find((c) => c.name.startsWith('法改正'))?.days]).toEqual([25, 15])
    says('休まずに続けても18週、合計40人日', '準備が終わるのは8月7日です', '37日遅れます', '6月19日に終わり、7月1日に間に合います', '準備は3月21日に終わり、施行日の11日前です', '残りの25人日を1月から')
    // 決まっていない施行日を、決まったように書かない
    expect(text).not.toMatch(/施行日は2028年|2028年4月1日に施行される/)
  })

  it('資料に日付を全部書いた場合だけ、見込みが約束として受け取られる', () => {
    expect(explain('all', 'say').tone).toBe('bad')
    expect(explain('terms', 'say').tone).toBe('good')
    expect(explain('terms', 'hide').result).toContain('質問が届いています')
    // 届いた連絡は日付の順に並べる
    for (const dates of ['all', 'terms'] as const)
      for (const skipped of ['hide', 'say'] as const) {
        const days = explain(dates, skipped).posts.map((p) => /（(\d+)月(\d+)日）/.exec(p.who)!).map((m) => Number(m[1]) * 100 + Number(m[2]))
        expect(days).toEqual(days.toSorted((a, b) => a - b))
      }
    says('23件のうち9件は半年の計画に入れませんでした')
    expect(candidates.length - plan('180', 'usual', 'first').count).toBe(9)
    const graph = candidates.find((c) => c.name === '集計のグラフ')!
    const receipt = candidates.find((c) => c.name === '領収書の発行')!
    expect([graph.asked, graph.lost, graph.days, receipt.lost, receipt.days]).toEqual([7, 3, 20, 21, 24])
    expect(names(plan('300', 'none', 'first').left)).toEqual([])
  })

  it('12月の見直しでは、3件を移すと使える53人日に収まり、失う時間が一番短い', () => {
    expect([pace, winter, winterRoom, started]).toEqual([24, 78, 53, 5])
    expect(sum(remaining.map((r) => r.days))).toBe(102)
    const [none, one, three] = [[], best.slice(0, 1), best].map((m) => revise(m))
    expect([none.days - winterRoom, one.days - winterRoom, three.days, three.lost]).toEqual([49, 21, 49, 17])
    // 8件のすべての組み合わせを調べる
    const every = Array.from({ length: 2 ** remaining.length }, (_, bits) => names(remaining.filter((_, i) => bits & (1 << i))))
    const fits = every.map(revise).filter((r) => r.tone === 'good')
    expect(Math.min(...fits.map((r) => r.lost))).toBe(17)
    const swap = revise(['名簿の五十音順', '前回の参加者への案内', '通知の処理の整理'])
    expect([swap.tone, swap.lost]).toEqual(['good', 17])
    // 英語の募集ページ（35人日）は、領収書と照合を外すと入る
    const english = candidates.find((c) => c.name === '英語の募集ページ')!.days
    expect(revise([...best, '領収書の発行', '支払いの照合の自動化']).days + english).toBeLessThanOrEqual(winterRoom)
    says('使えるのは53人日です', '合計で102人日', 'まだ21人日多くなっています', '残した作業は49人日になり', '1か月に17時間を失い続けます', 'それだけで1か月に21時間を失います', '49人日を約束すると残りは4人日')
  })
})
