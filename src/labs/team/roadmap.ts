import { addDays, dateName, daysTo, fullDate } from '../lead/calendar'
import { workdays } from '../lead/plan'

const sum = (values: number[]) => values.reduce((n, v) => n + v, 0)

/* 候補 */
export interface Candidate {
  name: string
  kind: '要望' | '設計' | '期限'
  /** 届いた回数 */
  asked: number
  /** 困っている人の数 */
  people: number
  /** 1か月遅らせると失う時間。時間で書けない作業は、起きることを書く */
  lost: number | string
  /** 作業量（人日）。幅があるときは真ん中の値 */
  days: number
  range?: string
  /** 期限か法律に関係する作業だけに書く */
  due?: string
}
export const upgrade = 'Railsのアップグレードの残り'
export const candidates: Candidate[] = [
  { name: upgrade, kind: '期限', asked: 0, people: 0, lost: '脆弱性の修正が届かなくなる', days: 8, due: '10月10日' },
  { name: '申し込みの確認画面の表示', kind: '期限', asked: 0, people: 0, lost: '必要な表示が足りないまま', days: 6, due: '今すぐ（法律）' },
  { name: '申し込み画面の読み上げ', kind: '要望', asked: 1, people: 1, lost: '画面から申し込めない人がいるまま', days: 4, due: '今すぐ（法律）' },
  { name: '法改正の準備（調査と設計）', kind: '期限', asked: 0, people: 0, lost: '施行日までの準備が短くなる', days: 15, due: '未定（法律）' },
  { name: 'テストの実行時間の短縮', kind: '設計', asked: 2, people: 6, lost: 15, days: 10 },
  { name: '毎月繰り返すイベントの作成', kind: '要望', asked: 4, people: 20, lost: 28, days: 30 },
  { name: '領収書の発行', kind: '要望', asked: 3, people: 60, lost: 21, days: 24 },
  { name: '支払いの照合の自動化', kind: '設計', asked: 1, people: 1, lost: 10, days: 12 },
  { name: '欠席の連絡の一覧', kind: '要望', asked: 5, people: 12, lost: 8, days: 10 },
  { name: 'カレンダーへの登録', kind: '要望', asked: 4, people: 25, lost: 4, days: 6 },
  { name: '名簿の五十音順', kind: '要望', asked: 12, people: 3, lost: 1, days: 2 },
  { name: '前回の参加者への案内', kind: '要望', asked: 6, people: 15, lost: 10, days: 28 },
  { name: '通知の処理の整理', kind: '設計', asked: 1, people: 6, lost: 6, days: 20 },
  { name: '使っていない集計テーブルの削除', kind: '設計', asked: 0, people: 0, lost: 1, days: 5 },
  { name: '案内の期限の処理の統一', kind: '設計', asked: 1, people: 2, lost: 1, days: 6 },
  { name: '集計のグラフ', kind: '要望', asked: 7, people: 10, lost: 3, days: 20 },
  { name: '友人の分の申し込み', kind: '要望', asked: 8, people: 30, lost: 5, days: 40, range: '20〜60' },
  { name: '募集ページの写真の追加', kind: '要望', asked: 5, people: 5, lost: 1, days: 8 },
  { name: 'コンビニでの支払い', kind: '要望', asked: 6, people: 22, lost: 5, days: 40, range: '20〜60' },
  { name: '英語の募集ページ', kind: '要望', asked: 2, people: 6, lost: 4, days: 35, range: '15〜55' },
  { name: '新しいイベントの通知', kind: '要望', asked: 3, people: 18, lost: 2, days: 18 },
  { name: '画面の色の選択', kind: '要望', asked: 9, people: 9, lost: 0, days: 15 },
  { name: '一覧の件数をまとめて数える', kind: '設計', asked: 1, people: 0, lost: 0, days: 4 },
]
const daysOf = (list: Candidate[]) => sum(list.map((c) => c.days))
const fixed = candidates.filter((c) => c.due)

export type Order = 'asked' | 'people' | 'lost' | 'due'
/** 1人日かけると、1か月に減らせる時間 */
const saved = (c: Candidate) => (typeof c.lost === 'number' ? c.lost / c.days : -1)
const weight: Record<Order, (c: Candidate) => number> = {
  asked: (c) => c.asked,
  people: (c) => c.people,
  lost: saved,
  due: (c) => (c.due ? 100 : saved(c)),
}
export function rank(order: Order) {
  const list = [...candidates].sort((a, b) => weight[order](b) - weight[order](a))
  const places = list.flatMap((c, i) => (c.due ? [i + 1] : [])).filter((n) => n > 8)
  return {
    top: list.slice(0, 8),
    rest: list.slice(8),
    places,
    result: places.length
      ? `期限や法律に関係する4件は、上位8件に入っていません。順位は${places.map((n) => n + '位').join('、')}です。`
      : `期限や法律に関係する4件が先に並び、その後は1人日で減らせる時間が長い順です。`,
  }
}

/* 使える時間。10月1日から3月31日までに働く日は、祝日と年末年始を除いて1人120日 */
export const whole = 6 * 120
export const uses: [use: string, days: number, how: string][] = [
  ['休暇', 48, '1人8日'],
  ['会議、1on1、採用の面接', 72, '1人12日。1日の約1割'],
  ['オンコールと問い合わせ', 120, '毎日1人'],
  ['レビューと相談', 144, '1人24日。1日の約2割'],
  ['gemの更新と小さな修正', 36, '1か月に6人日'],
]
export const free = whole - sum(uses.map((u) => u[1]))
export const interrupted: [month: string, days: number, what: string][] = [
  ['4月', 12, '新年度の問い合わせ'],
  ['5月', 9, 'CSVの取り込みのエラー'],
  ['6月', 15, '決済の公開後の対応'],
  ['7月', 31, '流星群の観測会の受付の障害と、名簿の調査'],
  ['8月', 22, '観測会の当日の対応と、席の案内の公開'],
]
export const usual = Math.round(sum(interrupted.map((i) => i[1])) / interrupted.length)

export type Promised = '300' | '240' | '180'
export type Cut = 'none' | 'usual' | 'heavy'
export type Place = 'first' | 'last'
const months = ['10月', '11月', '12月', '1月', '2月', '3月']
const cuts: Record<Cut, number[]> = {
  none: months.map(() => 0),
  usual: months.map(() => usual),
  heavy: months.map((m) => (m === '11月' || m === '2月' ? 31 : usual)),
}
/** 期限や法律に関係する作業を必ず入れ、残りを1人日で減らせる時間が長い順に、入るだけ選ぶ */
function choose(promised: number) {
  const list: Candidate[] = []
  let room = promised - daysOf(fixed)
  for (const c of rank('lost').top.concat(rank('lost').rest)) {
    if (c.due || c.days > room) continue
    list.push(c)
    room -= c.days
  }
  return list
}
/** 1件ずつ順番に終わらせたとき、どの月に終わるか */
export function plan(promised: Promised, cut: Cut, place: Place) {
  const others = choose(Number(promised))
  const list = place === 'first' ? [...fixed, ...others] : [...others, ...fixed]
  const room = cuts[cut].map((c) => free / 6 - c)
  const upTo = room.map((_, i) => sum(room.slice(0, i + 1)))
  let spent = 0
  const items = list.map((c) => {
    spent += c.days
    return { name: c.name, days: c.days, end: spent, month: upTo.findIndex((n) => spent <= n) }
  })
  const left = items.filter((i) => i.month < 0)
  const last = items.find((i) => i.name === upgrade)!
  const october = workdays.filter((d) => d.startsWith('2027-10'))
  const on = last.month === 0 ? october[Math.ceil((last.end * october.length) / upTo[0]) - 1] : undefined
  const finished = sum(items.filter((i) => i.month >= 0).map((i) => i.days))
  return {
    count: items.length,
    left,
    spare: Math.max(0, upTo[5] - spent),
    tone: left.length || !on ? ('bad' as const) : ('good' as const),
    result:
      (left.length ? `${items.length}件のうち${left.length}件が3月までに終わりません。` : `${items.length}件が3月までにすべて終わります。`) +
      (on
        ? `Railsのアップグレードは${dateName(on)}に終わります。`
        : last.month < 0
          ? 'Railsのアップグレードも終わりません。'
          : `Railsのアップグレードが終わるのは${months[last.month]}で、10月10日のサポート期限を過ぎます。`),
    rows: [
      ...months.map((m, i) => [m, `${cuts[cut][i]}人日`, items.filter((c) => c.month === i).map((c) => c.name).join('、') || 'なし']),
      ['終わらない', '', left.map((c) => c.name).join('、') || 'なし'],
    ],
    bars: [
      {
        label: '使える時間',
        parts: [
          { name: '割り込み', value: sum(cuts[cut]), tone: 3 as const },
          { name: '計画した作業', value: Math.min(spent, upTo[5]), tone: 0 as const },
          { name: '余り', value: Math.max(0, upTo[5] - spent), tone: 1 as const },
        ],
      },
      {
        label: '約束した作業',
        parts: [
          { name: '終わる作業', value: finished, tone: 2 as const },
          { name: '終わらない作業', value: spent - finished, tone: 4 as const },
        ],
      },
    ],
  }
}

/* 施行日が決まっていない法改正の準備 */
export type Ahead = 'none' | 'design' | 'all'
/** 施行日は決まっていないので、見込みの中で早い日と遅い日を仮に置く */
export type Force = '2028-04-01' | '2028-07-01'
const steps = [
  { name: '調べる', weeks: 3, days: 5 },
  { name: '設計する', weeks: 4, days: 10 },
  { name: '画面とデータを変更する', weeks: 6, days: 20 },
  { name: '主催者に案内して試す', weeks: 5, days: 5 },
]
const term = '2027-10-04'
const review = '2027-12-24'
const january = '2028-01-04'
const next = '2028-04-03'
export function prepare(ahead: Ahead, force: Force) {
  // 残りの作業は、施行日が4月なら1月から、7月なら次の半年に進める
  const rest = force === '2028-04-01' ? january : next
  let at = ahead === 'none' ? next : term
  let days = 0
  const rows = steps.map((s, i) => {
    if (ahead === 'design' && i === 2) at = rest
    const from = at
    at = addDays(at, s.weeks * 7)
    if (from < next) days += s.days
    return {
      name: s.name,
      periods: [{ name: `${dateName(from)}から${s.weeks}週`, from, to: at, tone: (from < next ? 1 : 0) as 0 | 1 }],
      note: '',
    }
  })
  const margin = daysTo(at, force)
  return {
    ready: at,
    margin,
    days,
    rows,
    tone: margin < 0 ? ('bad' as const) : ('good' as const),
    result: `準備が終わるのは${fullDate(at)}で、仮に置いた施行日${margin < 0 ? `より${-margin}日遅れます` : `の${margin}日前です`}。3月までに使うのは${days}人日です。`,
    note:
      ahead === 'design'
        ? `${dateName(review)}の見直しで、残りを${dateName(rest)}から始めると決めた場合です。`
        : ahead === 'none'
          ? '3月までは何もせず、次の半年の最初の日から始めた場合です。'
          : '施行日が決まるのを待たずに、4つを続けて進めた場合です。',
  }
}

/* 計画の説明 */
export type Dates = 'all' | 'terms'
export type Skipped = 'hide' | 'say'
const reads: Record<Dates, { plan: string[]; posts: { who: string; text: string }[] }> = {
  all: {
    plan: [
      '毎月繰り返すイベントの作成　12月8日',
      '領収書の発行　1月4日',
      '前回の参加者への案内　2月25日',
      '通知の処理の整理　3月15日',
      'ほか10件（すべてに日付を書く）',
    ],
    posts: [
      { who: '経営の担当者（9月10日）', text: '3月までに、14件すべてができるのですね。' },
      {
        who: '主催者（10月1日）',
        text: '前回の参加者への案内は2月25日から使えるのですね。3月のイベントはこの機能で案内することにして、チラシの印刷をやめました。',
      },
    ],
  },
  terms: {
    plan: [
      '12月までに終える（見込みが高い）　毎月繰り返すイベントの作成など6件',
      '1月から3月に進める（順番を変えることがある）　領収書の発行、前回の参加者への案内など8件',
      '4月以降（調べてから決める）　友人の分の申し込み、コンビニでの支払い、英語の募集ページ',
    ],
    posts: [
      { who: '経営の担当者（9月10日）', text: '1月からの順番はいつ決まりますか。' },
      { who: '先輩（9月10日）', text: '12月24日に見直し、変わった所をその日のうちに伝えます。' },
      { who: '主催者（10月1日）', text: '前回の参加者への案内は3月に間に合わないかもしれないのですね。チラシも印刷しておきます。' },
    ],
  },
}
const graph: Record<Skipped, { text?: string; post: { who: string; text: string } }> = {
  hide: { post: { who: 'グラフを頼んだ主催者（9月24日）', text: '7月にお願いした集計のグラフはいつできますか。' } },
  say: {
    text: '集計のグラフ　失っている時間は全員で1か月に3時間、作業は20人日。12月24日にもう一度考える',
    post: { who: 'グラフを頼んだ主催者（9月13日）', text: '今回は作らないのですね。CSVから自分で作る方法を教えてください。' },
  },
}
export function explain(dates: Dates, skipped: Skipped) {
  const promised = dates === 'all'
  const silent = skipped === 'hide'
  return {
    plan: reads[dates].plan,
    skip: graph[skipped].text,
    // 主催者の10月1日の連絡の前に入れて、日付の順に並べる
    posts: reads[dates].posts.toSpliced(-1, 0, graph[skipped].post),
    tone: promised ? ('bad' as const) : silent ? undefined : ('good' as const),
    result:
      (promised ? '見込みの日付が約束として受け取られました。' : '順番が変わることもあると伝わりました。') +
      (silent ? '作らないものについて、質問が届いています。' : '作らない理由も伝わりました。'),
  }
}

/* 3か月後の見直し */
/** 10月、11月、12月の割り込みの実績 */
export const autumn = [21, 27, 24]
export const pace = sum(autumn) / autumn.length
/** 同じ量の割り込みが続くとき、1月から3月に使える時間 */
export const winter = (free / 6) * 3 - sum(autumn)
/** 法改正の残り。10月と11月に終えた「調べる」「設計する」の後の作業 */
export const lawRest = sum(steps.slice(2).map((s) => s.days))
export const winterRoom = winter - lawRest
export const started = free / 2 - sum(autumn) - daysOf(candidates.slice(0, 6))
const waiting: [name: string, who: string, until: string][] = [
  ['領収書の発行', '領収書を手で書いている主催者', '今の手書きの領収書を続ける'],
  ['支払いの照合の自動化', '照合の担当者', '手順書のとおりに2人で照合する'],
  ['欠席の連絡の一覧', '受付担当の12人', '電話とメールの連絡を、印刷した名簿に書き写す'],
  ['カレンダーへの登録', 'カレンダーを使いたい参加者', '確認メールを見て、自分で登録する'],
  ['名簿の五十音順', '名簿を使う受付担当の3人', 'CSVを表計算ソフトで並べ替える'],
  ['前回の参加者への案内', '案内を送りたい主催者の15人', 'チラシと、今のメールの一斉送信を使う'],
  ['通知の処理の整理', '開発者', '通知を変えるときに、3つのファイルを確認する'],
  ['使っていない集計テーブルの削除', '開発者', 'バックアップに含めたままにする'],
]
export const remaining = waiting.map(([name, who, until], i) => {
  const c = candidates.find((x) => x.name === name)!
  return { name, who, until, days: c.days - (i === 0 ? started : 0), lost: c.lost as number }
})
/** 1か月に失う時間が一番短くなる外し方 */
export const best = ['前回の参加者への案内', '通知の処理の整理', '使っていない集計テーブルの削除']
export function revise(moved: string[]) {
  const out = remaining.filter((r) => moved.includes(r.name))
  const days = sum(remaining.filter((r) => !moved.includes(r.name)).map((r) => r.days))
  const lost = sum(out.map((r) => r.lost))
  const over = days - winterRoom
  return {
    days,
    lost,
    tone: over > 0 ? ('bad' as const) : ('good' as const),
    result:
      over > 0
        ? `1月から3月に残した作業は${days}人日で、使える${winterRoom}人日より${over}人日多くなっています。`
        : `1月から3月に残した作業は${days}人日で、使える${winterRoom}人日に収まりました。移した${out.length}件で、1か月に${lost}時間を失い続けます。`,
    rows: out.map((r) => [r.name, `${r.days}人日`, `${r.lost}時間`, r.who, r.until]),
  }
}
