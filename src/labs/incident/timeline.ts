/**
 * 第65〜70章で共通に使う障害の記録（架空の事例）。時刻はすべて2027年7月10日の日本時間。
 * 時刻、件数、予約番号はこのファイルで決め、各章はここから読む。
 */
export const booking = { id: 12, title: '流星群の観測会', capacity: 300, fee: 500 } as const
export const apps = ['app01', 'app02', 'app03'] as const
export type App = (typeof apps)[number]

/** 「12:16」を0時からの分に直す。 */
export const minuteOf = (time: string) => Number(time.slice(0, -3)) * 60 + Number(time.slice(-2))
export const spanOf = (from: string, to: string) => minuteOf(to) - minuteOf(from)
export const clock = (time: string) => `${Number(time.slice(0, -3))}時${time.endsWith('00') ? '' : Number(time.slice(-2)) + '分'}`

export type Source = 'log' | 'user' | 'talk' | 'act'
export interface Moment {
  key: string
  /** 起きた時刻 */
  at: string
  /** チームが知った時刻。省略した場合は、起きた時刻と同じ。 */
  known?: string
  source: Source
  who: string
  text: string
  /** ログやコマンドなど、観測した記録 */
  code?: string
}

/** 完了画面の500（第65・66章） */
export const pageTrouble: Moment[] = [
  {
    key: 'full',
    at: '11:52',
    known: '12:31',
    source: 'log',
    who: 'app02',
    text: 'アプリケーションのファイルを置く /srv の使用率が100%になりました。',
    code: '/dev/nvme1n1  5.0G  5.0G  20K  100% /srv',
  },
  { key: 'open', at: '12:00', source: 'log', who: '受付', text: '申し込みの受付を始めました。5秒で300件の予約が入り、満席になりました。' },
  {
    key: 'error',
    at: '12:00',
    known: '12:16',
    source: 'log',
    who: 'ロードバランサー',
    text: '完了画面を開くリクエストに、最初の500を返しました。',
    code: '500 500 app02 "GET /reservations/5002"',
  },
  {
    key: 'watch',
    at: '12:02',
    source: 'talk',
    who: '監視の担当者',
    text: '12時からの2分間の申し込みは702件です。成功率は100%、p95は0.4秒で、アラートも届いていません。',
  },
  {
    key: 'ito',
    at: '12:05',
    source: 'user',
    who: '伊藤さん（メール）',
    text: '申し込んだら「処理を完了できませんでした」と表示されました。予約できていますか。',
  },
  {
    key: 'aoki',
    at: '12:09',
    source: 'user',
    who: '青木 葵さん（電話）',
    text: 'エラーになったのでもう一度申し込むと、「すでに予約しています」と表示されました。500円は2回引かれますか。',
  },
  {
    key: 'mori',
    at: '12:11',
    source: 'user',
    who: '森さん（メール）',
    text: '予約確認メールは届きましたが、完了画面がエラーで開けません。会場の地図を見たいです。',
  },
  { key: 'support', at: '12:12', source: 'talk', who: '問い合わせ担当', text: '完了画面がエラーになるという問い合わせが3件続いています。' },
  { key: 'guess', at: '12:14', source: 'talk', who: '後輩', text: 'アクセスが多すぎて、サーバーが落ちたのかもしれません。' },
  {
    key: 'count',
    at: '12:16',
    source: 'log',
    who: '調査担当',
    text: 'ロードバランサーのログを集計しました。500を返したのは完了画面だけで、転送先はすべてapp02です。',
  },
  { key: 'remove', at: '12:19', source: 'act', who: '調査担当', text: 'app02をロードバランサーの転送先から外しました。' },
  { key: 'stop', at: '12:21', source: 'log', who: '調査担当', text: '新しい500が出ていないことを確認しました。' },
  {
    key: 'match',
    at: '12:22',
    source: 'log',
    who: '調査担当',
    text: '500になった予約番号をデータベースで照合しました。すべて予約が確定していて、支払いは1人500円ずつです。',
  },
  { key: 'notice', at: '12:24', source: 'act', who: '連絡担当', text: '予約サイトにお知らせを掲載しました。' },
  { key: 'disk', at: '12:31', source: 'log', who: '調査担当', text: 'app02の /srv に空き容量がないことを確認しました。' },
  { key: 'save', at: '12:36', source: 'act', who: '調査担当', text: 'app02のログを別のディスクに保存しました。' },
  { key: 'clear', at: '12:44', source: 'act', who: '調査担当', text: '保存したログを空にし、使用率が77%に下がりました。' },
  { key: 'level', at: '12:46', source: 'act', who: '調査担当', text: 'app02のログレベルを info に戻し、Pumaを再起動しました。' },
  { key: 'check', at: '12:58', source: 'log', who: '調査担当', text: 'app02で完了画面が表示されることを確認しました。' },
  { key: 'back', at: '13:05', source: 'act', who: '調査担当', text: 'app02を転送先に戻しました。' },
  { key: 'mail', at: '13:30', source: 'act', who: '連絡担当', text: '500を受け取った人に、予約が完了していることをメールで伝えました。' },
]

/** 誤ったSQLと復元（第67・68章） */
export const dataTrouble: Moment[] = [
  {
    key: 'wrong',
    at: '14:20',
    known: '14:26',
    source: 'act',
    who: '予約の担当者',
    text: '重複した2件をキャンセルするSQLを実行しましたが、条件の一部が抜け、300件すべてがキャンセル済みになりました。',
  },
  { key: 'host', at: '14:26', source: 'user', who: '主催者（電話）', text: '名簿を開いたら、参加者が全員いなくなっています。' },
  { key: 'pause', at: '14:28', source: 'act', who: '調査担当', text: '流星群の観測会の受付を止め、job01のSidekiqも停止しました。' },
  { key: 'decide', at: '14:33', source: 'act', who: '指揮担当', text: '別のサーバーにデータベースを復元すると決めました。' },
  { key: 'restore', at: '14:38', source: 'act', who: '調査担当', text: 'restore01で、午前3時のバックアップから復元を始めました。' },
  { key: 'reached', at: '15:06', source: 'log', who: '調査担当', text: 'restore01を、誤ったSQLの直前の状態にしました。' },
  { key: 'compare', at: '15:20', source: 'log', who: '調査担当', text: '復元した予約と本番の予約を照合し、誤って変わった300件を特定しました。' },
  { key: 'repair', at: '15:31', source: 'act', who: '調査担当', text: '300件を予約中に戻しました。' },
  { key: 'more', at: '15:45', source: 'act', who: '主催者', text: '会場に確認し、定員を350人に増やすと決めました。' },
  { key: 'reopen', at: '15:50', source: 'act', who: '調査担当', text: '流星群の観測会の受付を再開しました。' },
  { key: 'audit', at: '16:10', source: 'log', who: '調査担当', text: '通知と決済の記録を、外部サービスの記録と照合しました。' },
  { key: 'resume', at: '17:30', source: 'act', who: '調査担当', text: '記録を補正し、job01のSidekiqを再開しました。' },
  { key: 'explain', at: '18:00', source: 'act', who: '連絡担当', text: '影響を受けた人に、経緯と必要な手続きをメールで伝えました。' },
]
export const moments = [...pageTrouble, ...dataTrouble]
export const momentOf = (key: string) => moments.find((m) => m.key === key)!
export const timeOf = (key: string) => momentOf(key).at

/* 受付開始直後の300件（予約番号5001〜5300）の人が、完了画面を開いた記録 */
export interface View {
  id: number
  /** 12時からの秒数 */
  second: number
  app: App
  status: 200 | 500
}
export const firstId = 5001
/** 問い合わせた3人の予約番号 */
export const callers = { ito: 5002, aoki: 5034, mori: 5041 } as const
const rush = 5
/** app02を転送先から外すまでの秒数 */
const removedAt = spanOf('12:00', timeOf('remove')) * 60

/** いつ計算しても同じ値になる乱数 */
function* dice(seed: number) {
  for (let n = seed; ; ) {
    n = (n * 48271) % 2147483647
    yield n / 2147483647
  }
}

/**
 * ロードバランサーは3台に順番に転送するので、完了画面のリクエストは約3回に1回app02に届く。
 * 500を受け取った人の一部は再読み込みする。表示できたら、その後は開かないと仮定する。
 * 転送先から外した後は、app02にリクエストは届かない。
 */
export const views: View[] = (() => {
  const random = dice(1708473988)
  const roll = () => random.next().value as number
  const list: View[] = []
  for (let i = 0; i < booking.capacity; i++) {
    let second = (i * rush) / booking.capacity + 0.3
    for (let tries = 0; tries < 8 && second < 21 * 60; tries++) {
      const app = apps[Math.floor(roll() * apps.length)]
      const status = app === 'app02' ? 500 : 200
      list.push({ id: firstId + i, second, app, status })
      if (status === 200 || roll() > 0.78) break
      second += 3 + roll() ** 2.6 * 1100
    }
  }
  return list.filter((v) => v.app !== 'app02' || v.second < removedAt).sort((a, b) => a.second - b.second)
})()

/** 指定した時刻までの影響を、数え方ごとに求める。 */
export function impactAt(time: string) {
  const until = spanOf('12:00', time) * 60
  const seen = views.filter((v) => v.second < until)
  const errors = seen.filter((v) => v.status === 500)
  const hit = new Set(errors.map((v) => v.id))
  const shown = new Set(seen.filter((v) => v.status === 200 && hit.has(v.id)).map((v) => v.id))
  return { errors: errors.length, people: hit.size, shown: shown.size, unseen: hit.size - shown.size }
}
/** 新しい500が出ていないことを確認した時点の件数 */
export const impact = impactAt(timeOf('stop'))
