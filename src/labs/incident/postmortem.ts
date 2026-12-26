import record from '../../../examples/prevention/records.json'
import type { BarRow } from '../../components/Lab'
import { reopen } from './restore'
import { kept, logs, total, type Host } from './server'
import { booking, clock, impactAt, minuteOf, spanOf, timeOf } from './timeline'

export { record }
const pick = <T extends string>(values: readonly (readonly [T, string])[]) => values.map(([value, label]) => ({ value, label }))
const day = 24 * 60

/* TTDとTTR */
/** 7月の日付と時刻 */
type When = readonly [day: number, time: string]
const minute = ([d, time]: When) => d * day + minuteOf(time)
const when = ([d, time]: When) => `7月${d}日${clock(time)}`
/** 分を「4日15時間13分」の形に直す。2時間までは「90分」のように書く。 */
export function span(minutes: number) {
  if (minutes <= 120) return `${minutes}分`
  const parts = [
    [Math.floor(minutes / day), '日'],
    [Math.floor((minutes % day) / 60), '時間'],
    [minutes % 60, '分'],
  ] as const
  return parts.map(([n, unit]) => (n ? n + unit : '')).join('')
}
/** 参加者への影響が始まった時刻、チームが知った時刻、影響が終わった時刻 */
export const incidents = (
  [
    { name: '完了画面', from: [10, timeOf('open')], known: [10, timeOf('support')], to: [10, timeOf('remove')] },
    { name: '予約データ', from: [10, timeOf('wrong')], known: [10, timeOf('host')], to: [10, timeOf('reopen')] },
    { name: '認証情報', from: [8, '19:12'], known: [13, '10:20'], to: [13, '10:25'] },
  ] as { name: string; from: When; known: When; to: When }[]
).map((i) => {
  const [ttd, ttr] = [minute(i.known) - minute(i.from), minute(i.to) - minute(i.known)]
  return { ...i, ttd, ttr, all: ttd + ttr, share: (100 * ttd) / (ttd + ttr) }
})
export type Cut = 'all' | 'split'
export const cuts = pick<Cut>([
  ['all', '合計の時間'],
  ['split', '気づくまでと、気づいた後に分ける'],
])
export const cutColumns: Record<Cut, string[]> = {
  all: ['インシデント', '影響が始まった時刻', '影響が終わった時刻', '合計'],
  split: ['インシデント', 'チームが知った時刻', '気づくまで（TTD）', '気づいた後（TTR）'],
}
export const cutRows = (cut: Cut) =>
  incidents.map((i) => (cut === 'all' ? [i.name, when(i.from), when(i.to), span(i.all)] : [i.name, when(i.known), span(i.ttd), span(i.ttr)]))

/* ポストモーテム */
export type Event = 'level' | 'sql' | 'token'
export const events = pick<Event>([
  ['level', 'ログレベル'],
  ['sql', '誤ったSQL'],
  ['token', '認証情報の公開'],
])
export type Style = 'person' | 'condition'
export const styles = pick<Style>([
  ['person', '担当者の行動'],
  ['condition', '作業の条件'],
])
const reviews: Record<Event, Record<Style, [cause: string, plan: string, next: string]>> = {
  level: {
    person: [
      '担当者が、app02のログレベルを戻し忘れた',
      '設定を変えたときは、戻し忘れないように気をつける',
      '戻し忘れても通知はなく、/srv の空きが再びなくなる',
    ],
    condition: [
      '1台だけ変えた設定が残っていても、/srv の使用率が上がっても、チームに通知がなかった',
      '/srv の使用率のアラートを追加し、チームに通知する',
      '戻し忘れても、空きがなくなる前にチームが気づく',
    ],
  },
  sql: {
    person: [
      '予約の担当者が、SQLの書き方を間違えた',
      '本番のデータベースで実行するSQLは、よく見直す',
      '書き間違えると、同じように300件が変わる',
    ],
    condition: [
      '本番のデータを1人で変更でき、変わった件数を確認する前にコミットされた',
      '予約のキャンセルは画面から行う。画面でできない変更は、件数を確認してからコミットする',
      '書き間違えても、件数が予定と違うのでコミットしない',
    ],
  },
  token: {
    person: [
      '運営会社の社員が、認証情報を書いたファイルを公開した',
      '運営会社に、ファイルの管理を徹底するように頼む',
      '参加人数を調べるために、主催者のパスワードをファイルに書く',
    ],
    condition: [
      '案内サイトが参加人数を調べるには、主催者としてログインするしかなかった',
      '参加人数だけを返すAPIを作り、主催者のパスワードを渡さなくて済むようにする',
      'ファイルが公開されても、参加者の名前が載った名簿は開けない',
    ],
  },
}
export const reviewRows = (event: Event, style: Style) => ['原因', '再発防止策', '別の人が同じ作業をすると'].map((name, i) => [name, reviews[event][style][i]])

/* 改善策の比較。変更後の作業時間は仮定した値。 */
export type Trouble = 'page' | 'data'
export const troubles = pick<Trouble>([
  ['page', '完了画面'],
  ['data', '予約データ'],
])
const between = (from: string, to: string) => spanOf(timeOf(from), timeOf(to))
const detect = '気づくまで'
const actual: Record<Trouble, readonly (readonly [stage: string, minutes: number])[]> = {
  page: [
    [detect, between('open', 'support')],
    ['集計と判断', between('support', 'count')],
    ['app02を外す', between('count', 'remove')],
  ],
  data: [
    [detect, between('wrong', 'host')],
    ['停止と判断', between('host', 'decide')],
    ['復元', between('decide', 'reached')],
    ['照合と補正', between('reached', 'repair')],
    ['受付の再開', between('repair', 'reopen')],
  ],
}
interface Plan {
  label: string
  /** 短くなる作業。省略した場合は、影響を受ける人が0人になる。 */
  minutes?: Record<string, number>
  /** minutes を省略したときに、グラフの下に表示する説明 */
  note?: string
  assume: string
}
const planOf: Record<Trouble, Record<string, Plan>> = {
  page: {
    watch: {
      label: '完了画面も監視する',
      minutes: { [detect]: between('open', 'watch') },
      assume: '12時2分に監視の担当者が見た画面に、完了画面の成功率も表示します。気づいた後の作業時間は、実際と同じです。',
    },
    runbook: {
      label: '外す条件を手順書に書く',
      minutes: { 集計と判断: 1, app02を外す: 2 },
      assume: '「500が1台に集中し、残りのサーバーで処理しきれるときは外す」と決め、集計と操作のコマンドも手順書に載せます。1分で判断し、2分で外せるとします。',
    },
    alert: {
      label: '使用率のアラートを追加する',
      assume: '7月8日に /srv の使用率のアラートが届きます。空きがなくなる前にログを保存して空にし、ログレベルも戻すとします。',
    },
    fallback: {
      label: '地図なしで表示する',
      note: '500は返らず、地図だけが表示されない',
      assume: '地図の画像を用意できないときは、会場名を文字で表示します。/srv の空きがなくなることは変わりません。',
    },
  },
  data: {
    watch: {
      label: '予約件数を監視する',
      minutes: { [detect]: 1 },
      assume: '予約中の件数を1分ごとに数え、前の回より1割以上減ったらオンコール担当に電話します。電話の2分後に受付を止めるのは、実際と同じです。',
    },
    drill: {
      label: '復元の訓練をする',
      minutes: { 停止と判断: 4, 復元: 29, 照合と補正: 12 },
      assume: '手順書と照合用のSQLを用意し、訓練しておきます。判断を4分、サーバーの準備を1分、照合と補正を12分で終えられるとします。',
    },
    delayed: {
      label: '遅延レプリカを使う',
      minutes: { 復元: 5 },
      assume: '1時間遅れで変更を適用するレプリカを用意しておきます。適用を誤ったSQLの直前で止め、5分で復元できるとします。',
    },
    count: {
      label: '件数を確認してコミットする',
      assume: 'トランザクションの中でSQLを実行し、変更した件数が予定の2件と違えばロールバックします。',
    },
  },
}
export const plansOf = (trouble: Trouble) => pick(Object.entries(planOf[trouble]).map(([key, plan]) => [key, plan.label] as const))
const later = (time: string, minutes: number) => {
  const at = minuteOf(time) + minutes
  return `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`
}
/** 誤ったSQLから指定した分数の後に受付を止めたときに、定員を超える人数 */
const over = (minutes: number) =>
  reopen(minuteOf(timeOf('wrong')) + minutes, '300').bars[0].parts.reduce((n, p) => n + p.value, 0) - booking.capacity
const pauseAfter = between('host', 'pause')

export function replay(trouble: Trouble, plan: string) {
  const { minutes, assume, note = '影響が出ない' } = planOf[trouble][plan]
  const start = timeOf(trouble === 'page' ? 'open' : 'wrong')
  const before = actual[trouble]
  const after = before.map(([stage, n]) => [stage, minutes?.[stage] ?? n] as const)
  const measure = (stages: typeof before) => {
    const all = stages.reduce((n, [, m]) => n + m, 0)
    const ttd = stages[0][1]
    const end = later(start, all)
    const { people, errors } = impactAt(end)
    return {
      ttd,
      ttr: all - ttd,
      known: later(start, ttd),
      end,
      harm: trouble === 'page' ? `${people}人（500は${errors}件）` : `${over(ttd + pauseAfter)}人`,
    }
  }
  const [was, now] = [measure(before), measure(after)]
  const row = (name: string, m: typeof was) => [name, clock(m.known), clock(m.end), `${m.ttd}分`, `${m.ttr}分`, m.harm]
  const bar = (label: string, stages: typeof before): BarRow => ({
    label,
    parts: stages.map(([name, value], i) => ({ name, value, tone: ([4, 0, 1, 2, 3] as const)[i] })),
    note: stages.map(([name, value]) => `${name}${value}分`).join('、'),
  })
  const changed = (name: string, a: number, b: number) => `${name}は${a}分${a === b ? 'のままです' : `から${b}分になります`}。`
  return {
    was,
    now: minutes ? now : null,
    assume,
    columns: ['対応', '気づいた時刻', '復旧した時刻', 'TTD', 'TTR', trouble === 'page' ? '500を受け取った人' : '定員を超えた人数'],
    rows: [row('実際', was), minutes ? row('変更後', now) : ['変更後', '―', '―', '―', '―', '0人']],
    bars: [bar('実際', before), minutes ? bar('変更後', after) : { label: '変更後', parts: [], note }],
    text: minutes
      ? changed('TTD', was.ttd, now.ttd) + changed('TTR', was.ttr, now.ttr)
      : trouble === 'page'
        ? '参加者は500を受け取りません。'
        : '300件の予約は、予約中のまま変わりません。',
  }
}
const ways: Record<string, string> = {
  plain: 'そのまま実行する',
  safe: '--safe-updates を付けて実行する',
  transaction: 'トランザクションの中で実行し、ロールバックする',
}
/** 誤ったSQLを、実行のしかたを変えて試した結果 */
export const wayRows = () =>
  record.ways.filter((w) => w.name in ways).map((w) => [ways[w.name], `${/Changed: (\d+)/.exec(w.output)![1]}件`, `${w.confirmed}件`])

/* 使用率のアラート。minute は、7月7日0時からの分。 */
const usual = 120
/** 設定を変えた時刻と、空きがなくなった時刻 */
export const changedAt = minuteOf('18:40')
export const fullAt = 3 * day + minuteOf(timeOf('full'))
const base = Object.values(kept).reduce((a, b) => a + b, 0)
/** 1日の中では、ログが同じ速さで増えるとする。設定を変えるまでは、ふだんと同じ速さで増える。 */
export function percentAt(host: Host, at: number) {
  const [date, m] = [Math.floor(at / day), at % day]
  // 新しい順に並んだログのうち、その日のログと、残してある過去14日分
  const [today, ...past] = [...logs[host], usual, usual, usual].slice(3 - date, 18 - date)
  const slow = (usual * m) / day
  let grown = slow
  if (host === 'app02') {
    if (date === 0 && m > changedAt) grown = (usual * changedAt) / day + ((today - (usual * changedAt) / day) * (m - changedAt)) / (day - changedAt)
    if (date === 1 || date === 2) grown = (today * m) / day
    if (date === 3) grown = (today * Math.min(at, fullAt) - today * 3 * day) / (fullAt - 3 * day)
  }
  return (100 * (base + past.reduce((a, b) => a + b, 0) + grown)) / total
}
const minutes = Array.from({ length: fullAt + 1 }, (_, m) => m)
const firstOver = (host: Host, limit: number) => minutes.find((m) => percentAt(host, m) >= limit)
export const usageOf = (host: Host) => minutes.filter((m) => m % 30 === 0 || m % day === day - 1 || m === fullAt).map((m) => [m, percentAt(host, m)] as const)
export const dateOf = (m: number) => `7月${7 + Math.floor(m / day)}日${clock(`${Math.floor((m % day) / 60)}:${String(m % 60).padStart(2, '0')}`)}`
/** 平日にチームが作業する時間のうちに届くか。7月9日は金曜日。 */
const closing = 2 * day + minuteOf('18:00')
export function alertAt(limit: number) {
  const [normal, first] = [firstOver('app01', limit), firstOver('app02', limit)!]
  const left = span(fullAt - first)
  const ok = normal === undefined && first <= closing
  // ログの削除で下回ることがあるので、最後に下回った時刻の次の分から数える。
  const always = () => dateOf(minutes.findLast((m) => percentAt('app02', m) < limit)! + 1)
  return {
    ok,
    first,
    rows: [
      ['app01', normal === undefined ? '超えない' : normal === 0 ? 'いつも超えている' : `毎日${dateOf(normal).split('日')[1]}`, '―'],
      ['app02', normal === undefined ? dateOf(first) : normal === 0 ? 'いつも超えている' : `${always()}からは、ずっと超えている`, normal === undefined ? left : '―'],
    ],
    text:
      normal !== undefined
        ? '問題のないapp01でも超えるので、app02のログが増えたことを区別できません。'
        : ok
          ? `app02だけに届きます。空きがなくなるまで${left}あります。`
          : 'app02だけに届きますが、平日の作業時間が終わった後です。月曜日まで待つと、その前に空きがなくなります。',
  }
}

/* 起きなかった期間と効果 */
export type Often = '1' | '3' | '12'
export const often = pick<Often>([
  ['1', '1か月に1回'],
  ['3', '3か月に1回'],
  ['12', '1年に1回'],
])
export type Quiet = '1' | '3' | '6' | '12'
export const quiets = pick<Quiet>([
  ['1', '1か月'],
  ['3', '3か月'],
  ['6', '6か月'],
  ['12', '1年'],
])
/** 何も直さなかった100チームのうち、その期間に1回も起きないチームの数。どの日も同じ確率で起きるとする。 */
export const luckyOf = (interval: Often, months: Quiet) => Math.round(100 * Math.exp(-Number(months) / Number(interval)))
/** 修正する前のコードで失敗したテストの結果。長い行は途中で改行する。 */
export const failure = record.page.before
  .split('  1) ')[1]
  .split('\n     #')[0]
  .replace(' but it was', '\n         but it was')
