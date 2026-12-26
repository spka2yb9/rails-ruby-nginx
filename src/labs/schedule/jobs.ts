import data from '../../../examples/scheduled_jobs/records.json'

/** 予約したときに前日19時のジョブを入れておく方法と、定期実行で対象を探す方法の記録 */
export const jobsData = data

export const jobWays = [
  { value: 'mail', label: '予約したときに入れる' },
  { value: 'checked', label: '実行するときに確認する' },
  { value: 'scan', label: '定期実行で探す' },
] as const
export type JobWay = (typeof jobWays)[number]['value']
export const jobChanges = [
  { value: 'none', label: '変更なし' },
  { value: 'cancelled', label: '予約をキャンセル' },
  { value: 'later', label: '開催日を28日に変更' },
  { value: 'earlier', label: '開催日を14日に変更' },
  { value: 'lost', label: 'Redisのデータが消えた' },
] as const
export type JobChange = (typeof jobChanges)[number]['value']
export interface JobView {
  way: JobWay
  change: JobChange
}

/** 実習に表示する8月の日付 */
export const jobDays = [13, 14, 20, 21, 27, 28]

/** due は届くべき日。キャンセルした場合は null */
export function pickJob({ way, change }: JobView) {
  const { event, mails } = data.runs.find((r) => r.way === way && r.change === change)!
  const got: number[] = mails.map((m) => m.day)
  const due = change === 'cancelled' ? null : event - 1
  return { event, got, due, good: got.length === (due ? 1 : 0) && got.every((day) => day === due) }
}

/** 比較の表の1マス */
export function jobCell(view: JobView) {
  const { event, got, due, good } = pickJob(view)
  const day = got[0]
  const text = !day ? '届かない' : day === due ? `前日の${day}日` : due === null ? `${day}日に届く` : day < event ? `${event - day}日前の${day}日` : `終了後の${day}日`
  return { good, text }
}

export function jobResult(view: JobView) {
  const { event, got, due, good } = pickJob(view)
  const day = got[0]
  const text = !day
    ? due === null
      ? 'キャンセルした伊藤さんに、メールは届きません。'
      : `開催日の前日の${due}日になっても、メールは届きません。`
    : due === null
      ? `予約をキャンセルした伊藤さんに、${day}日の19時にメールが届きました。`
      : day === due
        ? `開催日の前日、${day}日の19時に届きました。`
        : day < event
          ? `開催日の${event - day}日前に届き、前日の${due}日には届きません。`
          : `イベントが終わった後の${day}日に届きました。`
  return { good, text }
}
