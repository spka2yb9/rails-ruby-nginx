import type { Beat } from '../../components/Lab'
import cron from '../../../examples/cron_env/records.json'
import missed from '../../../examples/missed_run/records.json'
import tasks from '../../../examples/rake_tasks/records.json'
import recurring from '../../../examples/recurring/records.json'
import reminders from '../../../examples/reminders/records.json'

export const cronData = cron
export const reminderData = reminders
export const recurringData = recurring

interface Result {
  good: boolean
  text: string
}

/* Rakeタスクの書き方 */
export const writings = [
  { value: 'written', label: '作ったタスク' },
  { value: 'without_desc', label: 'descを消す' },
  { value: 'without_environment', label: ':environmentを消す' },
  { value: 'rescued', label: '例外をrescueする' },
] as const
export type Writing = (typeof writings)[number]['value']
export const orders = [
  { value: 'plain', label: '日付なし' },
  { value: 'dated', label: '8月22日を指定' },
  { value: 'wrong', label: '8月32日を指定' },
  { value: 'list', label: '一覧（-T）' },
] as const
export type Order = (typeof orders)[number]['value']
export const pickTask = (writing: Writing, order: Order) => ({
  code: tasks.tasks[writing].code,
  ...tasks.tasks[writing].runs[order],
})
export function taskResult(writing: Writing, order: Order): Result {
  const { output, status } = pickTask(writing, order)
  if (order === 'list')
    return output
      ? { good: true, text: 'タスクの名前と説明が、一覧に表示されました。' }
      : { good: false, text: '一覧に何も表示されません。タスクの名前を知らない人は見つけられません。' }
  if (status) return { good: false, text: `例外が発生して止まり、終了ステータスは${status}になりました。` }
  const people = /対象(\d+)人/.exec(output)?.[1]
  return people
    ? { good: true, text: `${people}人に送るメールを保存しました。終了ステータスは0です。` }
    : { good: false, text: '失敗したのに、終了ステータスは0です。' }
}

/* cronでの実行 */
export const places = [
  { value: 'terminal', label: '担当者のターミナル' },
  { value: 'cron_runs', label: 'cron' },
] as const
export type Place = (typeof places)[number]['value']
export const commands = [
  { value: 'as_is', label: 'タスク名だけ' },
  { value: 'cd', label: 'cdを追加' },
  { value: 'path', label: 'PATHも指定' },
  { value: 'script', label: 'bin/cronを実行' },
] as const
export type Command = (typeof commands)[number]['value']
/** 記録の ~ は、deploy のホームディレクトリ */
const cronVariables = Object.fromEntries(cron.environment.map((l) => l.replace('~', '/home/deploy').split(/=(.*)/s).slice(0, 2)))
/** コマンドを始めるときの環境 */
export const surroundings = (place: Place) =>
  place === 'terminal'
    ? [
        ['作業ディレクトリ', cron.shell.pwd],
        ['PATH', cron.shell.PATH],
        ['RAILS_ENV', cron.shell.RAILS_ENV],
      ]
    : [
        ['作業ディレクトリ', cronVariables.PWD],
        ['PATH', cronVariables.PATH],
        ['RAILS_ENV', cronVariables.RAILS_ENV ?? 'なし'],
      ]
/** エラーの先頭だけを残す。スタックトレースは省く。 */
const brief = (output: string) => {
  const lines = output.split('\n')
  const trace = lines.findIndex((l) => l.startsWith('/srv/'))
  return trace < 0 ? output : [...lines.slice(0, trace), '…（以下省略）'].join('\n').replace(/\n+…/, '\n…')
}
export function pickCron(place: Place, command: Command) {
  const { output, status } = cron[place][command]
  return { command: cron.commands[command], output: brief(output), status }
}
export function cronResult(place: Place, command: Command): Result {
  const { status } = pickCron(place, command)
  return status === 0
    ? { good: true, text: 'outbound_messagesに3行を保存しました。終了ステータスは0です。' }
    : { good: false, text: `1行も保存されていません。終了ステータスは${status}です。` }
}
/** crontabの書き方と、8月20日12時から数えて次に実行する2回 */
const meanings: Record<string, string> = {
  '0 19 * * *': '毎日19時0分',
  '*/15 19-22 * * *': '19時から22時台まで、15分おき',
  '0 9 * * 1': '毎週月曜日の9時0分',
  '30 8 1 * *': '毎月1日の8時30分',
}
export const scheduleRows = Object.entries(recurring.examples).map(([line, times]) => [line, meanings[line], times.join('、')])

/* 複数のサーバー */
export const ways = [
  { value: 'direct', label: 'タスクの中で送信する' },
  { value: 'saved', label: '送信予定を保存する' },
] as const
export type Way = (typeof ways)[number]['value']
export const counts = [
  { value: '1', label: 'app01だけ' },
  { value: '2', label: 'app01とapp02' },
] as const
export type Count = (typeof counts)[number]['value']
export type Received = [name: string, mails: number][]
const received = (mails: Record<string, number>): Received => Object.entries(mails)
export function pickServers(way: Way, count: Count) {
  const run = reminders.servers.find((s) => s.way === way && s.count === Number(count))!
  return { rows: run.rows, received: received(run.mails).filter(([name]) => name !== '岡田') }
}
export function serverBeats(way: Way, count: Count): Beat[] {
  const both = count === '2'
  const load = (lane: number): Beat => ({ lane, code: 'EventReminder.targets(date)', text: '対象の予約を3件取り出す' })
  const start = [load(0), both ? load(1) : { lane: 1, text: 'crontabがないので、何も実行しない', state: 'quiet' as const }]
  if (way === 'direct')
    return [
      ...start,
      { lane: 0, code: 'deliver_now', text: '3人にメールを送信する' },
      ...(both ? [{ lane: 1, code: 'deliver_now', text: '同じ3人に、もう1通ずつ送信する', state: 'refused' as const }] : []),
    ]
  return [
    ...start,
    { lane: 0, code: 'insert_all（3行）', text: '3行を保存する' },
    ...(both ? [{ lane: 1, code: 'insert_all（3行）', text: '同じ予約と種類の行があるので、追加されない', state: 'quiet' as const }] : []),
    { lane: 2, code: 'DispatchMessagesJob', text: '3行を読み込み、3人にメールを送信する' },
  ]
}
export function serverResult(way: Way, count: Count): Result {
  const { received: people } = pickServers(way, count)
  const most = Math.max(...people.map(([, n]) => n))
  return most > 1
    ? { good: false, text: `3人に、同じメールが${most}通ずつ届きました。` }
    : { good: true, text: '3人に1通ずつ届きました。' }
}

/* 途中で止まった後の再実行 */
export const records = [
  { value: 'direct', label: 'タスクの中で送信する' },
  { value: 'guarded', label: '実行した日付を記録して送信する' },
  { value: 'saved', label: '1人1行で保存する' },
] as const
export type Recording = (typeof records)[number]['value']
export const reruns = [
  { value: 'evening', label: '19:10に同じコマンド' },
  { value: 'morning', label: '翌朝8:00に同じコマンド' },
  { value: 'dated', label: '翌朝8:00に日付を指定' },
] as const
export type Rerun = (typeof reruns)[number]['value']
const rerunCommand = (rerun: Rerun) =>
  rerun === 'dated' ? 'bin/rails "reminders:prepare[2027-08-21]"' : 'bin/rails reminders:prepare'
export function pickRerun(way: Recording, rerun: Rerun) {
  const run = reminders.reruns.find((r) => r.way === way && r.rerun === rerun)!
  return {
    command: rerunCommand(rerun),
    output: run.second.output,
    people: received(run.before).map(([name, before]) => ({
      name,
      event: name === '岡田' ? '8月22日' : '8月21日',
      before,
      after: run.after[name as keyof typeof run.after],
    })),
  }
}
export function rerunResult(way: Recording, rerun: Rerun): Result {
  const { people } = pickRerun(way, rerun)
  const names = (test: (n: number) => boolean) =>
    people.filter((p) => p.event === '8月21日' && test(p.after)).map((p) => p.name + 'さん')
  const twice = names((n) => n > 1)
  const none = names((n) => n === 0)
  const early = people.some((p) => p.event === '8月22日' && p.after > 0)
  if (!twice.length && !none.length) return { good: true, text: '天体観測会を予約した3人に、1通ずつ届きました。' }
  return {
    good: false,
    text: [
      twice.length && `${twice.join('と')}に2通届きました。`,
      none.length && `${none.join('、')}には届いていません。`,
      early && '翌日の太陽の観察会を予約した岡田さんに届きました。',
    ]
      .filter(Boolean)
      .join(''),
  }
}

/* 実行されなかったことの検知 */
export const scenes = [
  { value: 'ok', label: '正常に終了' },
  { value: 'error', label: '例外で終了' },
  { value: 'absent', label: '起動しなかった' },
  { value: 'halted', label: '途中でサーバーが停止' },
  { value: 'zero', label: '対象が0人になった' },
] as const
export type Scene = (typeof scenes)[number]['value']
const unseen = '気づかない'
export const checks = ['失敗したときの通知', '最後に成功した時刻', '件数の照合']
export function pickScene(value: Scene) {
  const { status, output, notice, late, missing, runs, health } = missed.scenes.find((s) => s.scene === value)!
  const [day, people] = runs.at(-1)!
  const [, code, body] = health.find(([time]) => time === '19:16')!
  const unsaved = JSON.parse(String(body)).missing as number
  return {
    status,
    output: output.split('\n').slice(0, 2).join('\n'),
    health: `${code}  ${body}`,
    noticed: [notice ? '19:00' : unseen, late ?? unseen, missing ?? unseen],
    details: [
      notice ?? '通知は届いていない',
      `task_runsの最後の行は、${day === '2027-08-21' ? '8月20日19時' : '8月19日19時'}に保存された「対象${people}人」`,
      `予約中の3人のうち、リマインドの行がない人は${unsaved}人`,
    ],
  }
}
export function sceneResult(value: Scene): Result {
  const { noticed } = pickScene(value)
  const found = checks.filter((_, i) => noticed[i] !== unseen)
  if (value === 'ok') return { good: !found.length, text: '3人のリマインドが保存され、どの方法でも異常は見つかりませんでした。' }
  return { good: false, text: `リマインドは1人分も保存されていません。気づいた方法は${found.map((f) => `「${f}」`).join('')}です。` }
}
/** 起きたことごとに、3つの方法が気づいた時刻 */
export const noticeRows = scenes.filter((s) => s.value !== 'ok').map((s) => [s.label, ...pickScene(s.value).noticed])

/* 実行方法の選び方 */
export const engines = [
  { value: 'cron', label: 'cron' },
  { value: 'sidekiq-cron', label: 'sidekiq-cron' },
  { value: 'solid_queue', label: 'Solid Queue' },
] as const
export type Engine = (typeof engines)[number]['value']
export const plans = [
  { value: 'once', label: '19時に1回' },
  { value: 'often', label: '15分おき' },
] as const
export type Plan = (typeof plans)[number]['value']
export const stops = [
  { value: 'running', label: '停止しなかった' },
  { value: 'short', label: '40秒停止した' },
  { value: 'long', label: '5分停止した' },
] as const
export type Stop = (typeof stops)[number]['value']
const minute = (time: string) => {
  const [h, m, s = 0] = time.split(':').map(Number)
  return h * 60 + m + s / 60
}
/** 図の左端と右端。18:55から19:50まで */
const from = minute('18:55')
const width = minute('19:50') - from
const place = (time: string) => (100 * (minute(time) - from)) / width
export const stopped: Record<Stop, [start: string, end: string] | undefined> = {
  running: undefined,
  short: ['18:59:50', '19:00:30'],
  long: ['18:59:50', '19:05:00'],
}
/** cronは、起動した分の予定を実行しない（記録の missed）。それより後の予定は、2台がそれぞれ実行する（記録の both）。 */
const cronRuns = (plan: Plan, stop: Stop) => {
  const planned = recurring.runs.solid_queue[plan].running
  return stop === 'running' || cron.missed ? planned : planned.filter((t) => t !== '19:00')
}
export function pickPlan(engine: Engine, plan: Plan, stop: Stop) {
  const planned = recurring.runs['sidekiq-cron'][plan].running
  const ran = engine === 'cron' ? cronRuns(plan, stop) : recurring.runs[engine][plan][stop]
  const times = engine === 'cron' && cron.both ? 2 : engine === 'cron' ? 1 : recurring.both[engine]
  const halt = stopped[stop]
  return {
    halt: halt && { left: place(halt[0]), width: place(halt[1]) - place(halt[0]) },
    marks: planned.map((time) => ({ time, left: place(time), count: ran.includes(time) ? times : 0 })),
  }
}
export function planResult(engine: Engine, plan: Plan, stop: Stop): Result {
  const { marks } = pickPlan(engine, plan, stop)
  const ran = marks.filter((m) => m.count)
  const twice = ran.some((m) => m.count > 1) ? '2台がそれぞれ実行するので、1つの予定が2回実行されます。' : ''
  if (marks[0].count)
    return { good: true, text: `19:00の予定が実行されました。${twice || '2台のうち、実行したのは1台だけです。'}` }
  return ran.length
    ? { good: true, text: `19:00の予定は実行されず、次の${ran[0].time}に実行されました。${twice}` }
    : { good: false, text: '19:00の予定は実行されません。次に実行されるのは翌日の19:00です。' }
}
