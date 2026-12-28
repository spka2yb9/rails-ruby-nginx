import cutover from '../../../examples/cutover/records.json'
import dirs from '../../../examples/release_dirs/records.json'
import jobs from '../../../examples/job_stop/records.json'
import type { Beat } from '../../components/Lab'

export const cutoverData = cutover
export const dirsData = dirs
export const jobsData = jobs

/* デプロイのログ */
export const hosts = ['app01', 'app02', 'job01'] as const
export type HostView = 'all' | (typeof hosts)[number]
export const stages = [
  { value: 'check', label: '確認', tasks: /^(git:(wrapper|check)|deploy:check)/ },
  { value: 'create', label: '作成', tasks: /^(git:(clone|update|create)|deploy:set_|deploy:symlink:linked)/ },
  { value: 'prepare', label: '準備', tasks: /^events:prepare/ },
  { value: 'switch', label: '切り替え', tasks: /^deploy:symlink:release/ },
  { value: 'restart', label: '再起動', tasks: /^(puma|sidekiq):/ },
  { value: 'finish', label: '記録', tasks: /^deploy:log_revision/ },
] as const
export type Stage = (typeof stages)[number]['value']
export const isAdded = (task: string) => /^(events|puma|sidekiq):/.test(task)

export function logRows(stage: Stage, host: HostView) {
  const { tasks } = stages.find((s) => s.value === stage)!
  return cutover.deploy
    .filter((t) => tasks.test(t.task))
    .flatMap((t) => t.steps.map((s) => ({ task: t.task, ...s, on: s.hosts.map((h) => h.split('@')[1]) })))
    .filter((r) => host === 'all' || r.on.includes(host))
}
/** その段階が終わった時点の、currentとPumaのバージョン。 */
export function after(stage: Stage) {
  const at = stages.findIndex((s) => s.value === stage)
  return { current: at >= 3 ? 'v3' : 'v2', puma: at >= 4 ? 'v3' : 'v2' }
}
export const stageNotes: Record<Stage, string> = {
  check: 'リポジトリにアクセスできることと、共有ディレクトリがあることを確認しました。',
  create: '新しいリリースにv3のファイルを配置し、共有ディレクトリへのシンボリックリンクを作成しました。',
  prepare: '3台でgemを確認しました。マイグレーションはapp01、アセットのプリコンパイルはapp01とapp02で実行しました。',
  switch: '3台の current を新しいリリースに切り替えました。Pumaはまだ前のバージョンで動いています。',
  restart: 'Pumaの再起動が完了するまで待ち、最後にjob01のSidekiqに終了を指示するシグナルを送りました。',
  finish: 'いつ、誰が、どのバージョンをデプロイしたかを、各サーバーの revisions.log に記録しました。',
}

/* CSSとcurrent */
export type AssetWay = 'separate' | 'shared'
export type Moment = 'before' | 'linked' | 'done'
export const moments = [
  { value: 'before', label: '切り替え前' },
  { value: 'linked', label: 'currentだけ切り替えた後' },
  { value: 'done', label: 'Pumaも再起動した後' },
] as const
export const pickAsset = (way: AssetWay, moment: Moment) => dirs.assets[way].find((r) => r.moment === moment)!

/* Pumaの再起動 */
export const endings = [
  { value: 'notice', label: '再起動の完了を待たない' },
  { value: 'wait', label: '再起動の完了を待つ' },
  { value: 'timeout', label: '新しいバージョンが起動しない' },
] as const
export type Ending = (typeof endings)[number]['value']
interface Look {
  current: string
  answers: string[]
  booted: number
  old: number
  workers: (number | boolean)[][]
}
export const version = (look: Look) => (look.answers.every((a) => a === look.current) ? '新しいバージョン' : '前のバージョン')
const step = (at: string) => cutover.steps.find((s) => s.at === at)!
const restart = 'pumactl -S …/puma.state phased-restart'

/** 各ステップの内容と、その時点のPumaの状態。 */
export function restartBeats(ending: Ending): { beat: Beat; look: Look; linked: boolean }[] {
  const before = step('before')
  const half = ending === 'notice' ? cutover.no_wait : ending === 'timeout' ? cutover.timeout.app01 : step('first-stopped')
  const answer = (look: Look): Beat => ({ lane: 2, code: 'GET /events/7', text: `200。${version(look)}がレスポンスを返しました。` })
  const linked = { ...before, answers: before.answers, current: 'v3' }
  const list = [
    { beat: { lane: 0, code: 'mv …/releases/current /srv/events', text: 'current を新しいリリースに切り替えました。' }, look: linked, linked: true },
    { beat: answer(linked), look: linked, linked: true },
    { beat: { lane: 0, code: restart, text: 'Command phased-restart sent success' }, look: linked, linked: true },
    {
      beat: {
        lane: 1,
        state: 'waiting' as const,
        text: '古いワーカーを1つ停止し、新しいワーカーを起動しています。',
      },
      look: half,
      linked: true,
    },
  ]
  if (ending === 'notice')
    return [
      ...list,
      { beat: { lane: 0, text: `デプロイを終了しました。終了ステータスは${cutover.no_wait.exit}です。` }, look: half, linked: true },
      { beat: answer(half), look: half, linked: true },
    ]
  if (ending === 'timeout')
    return [
      ...list,
      { beat: answer(half), look: half, linked: true },
      {
        beat: { lane: 0, state: 'refused', code: 'puma:wait', text: `${cutover.timeout.message}。終了ステータスは${cutover.timeout.exit}です。` },
        look: half,
        linked: true,
      },
    ]
  const second = step('second-stopped')
  const done = step('done')
  return [
    ...list,
    { beat: { lane: 0, state: 'waiting', code: 'puma:wait', text: 'まだ完了していません。1秒後にもう一度確認します。' }, look: half, linked: true },
    {
      beat: { lane: 1, state: 'waiting', text: '1つ目が起動しました。残りの古いワーカーを停止し、2つ目を起動しています。' },
      look: second,
      linked: true,
    },
    { beat: answer(second), look: second, linked: true },
    { beat: { lane: 1, text: '2つ目も起動しました。' }, look: done, linked: true },
    { beat: { lane: 0, code: 'puma:wait', text: '新しいリリースで応答しています。終了ステータスは0です。' }, look: done, linked: true },
  ]
}
export function workerRows(look: Look) {
  const newest = Math.max(...look.workers.map((w) => Number(w[0])))
  const mixed = look.workers.some((w) => w[0] !== newest)
  // 先に入れ替えるのは番号0のワーカーで、Pumaの stats では起動した順に並ぶため、途中では1、0の順になる。
  const workers = mixed ? [...look.workers].reverse() : look.workers
  return workers.map(([phase, booted], i) => [
    String(i),
    booted ? '起動済み' : '起動中',
    mixed ? (phase === newest ? '新しいバージョン' : '前のバージョン') : version(look),
  ])
}

/* Sidekiqの再起動 */
export const signals = [
  { value: 'tstp', label: 'TSTPの後にTERM' },
  { value: 'enough', label: 'TERM（間に合う）' },
  { value: 'term', label: 'TERM（タイムアウト）' },
  { value: 'kill', label: 'KILL' },
  { value: 'split', label: '1人分ずつのジョブ' },
] as const
export type Signal = (typeof signals)[number]['value']
type Note = { at: string; sent: string[]; queued: number; log?: string[]; busy?: boolean }
export const pickJob = (way: Signal) => jobs.jobs.find((j) => j.way === way)!
const note = (way: Signal, at: string) => (pickJob(way).notes as Note[]).find((n) => n.at === at)!
export const people = ['青木', '伊藤', '森'] as const
export const sentTo = (way: Signal, at: string) =>
  people.map((name) => note(way, at).sent.filter((s) => s.startsWith(name + '　')).map((s) => s.split('　')[1]))

export function jobBeats(way: Signal): { beat: Beat; at: string }[] {
  const log = (at: string, pattern: RegExp) => note(way, at).log!.find((l) => pattern.test(l))!
  const first = { beat: { lane: 1, text: '青木さんに送信しました。次の宛先を処理しています。' }, at: 'first' }
  const boot = (text: string, at = 'after') => ({ beat: { lane: 2, text }, at })
  if (way === 'tstp')
    return [
      first,
      { beat: { lane: 0, code: 'kill -TSTP', text: '新しいジョブを取得しないように指示します。' }, at: 'quiet' },
      { beat: { lane: 1, code: log('quiet', /TSTP/), text: '青木さん宛ての別のジョブがキューに入りましたが、取得しませんでした。' }, at: 'quiet' },
      { beat: { lane: 1, text: '残りの2人に送信し、ジョブが完了しました。' }, at: 'finished' },
      { beat: { lane: 0, code: 'kill -TERM', text: '終了を指示します。' }, at: 'finished' },
      { beat: { lane: 1, code: log('stopped', /Bye/), text: '実行中のジョブがないので、すぐに終了しました。' }, at: 'finished' },
      boot('キューに残っていたジョブを、v3で実行しました。'),
    ]
  const term = { beat: { lane: 0, code: 'kill -TERM', text: '終了を指示します。' }, at: 'first' }
  if (way === 'enough')
    return [
      first,
      term,
      { beat: { lane: 1, state: 'waiting', code: log('stopped', /Pausing/), text: '新しいジョブは取得せず、実行中のジョブが終わるのを待ちます。' }, at: 'first' },
      { beat: { lane: 1, code: log('stopped', /Bye/), text: '残りの2人に送信してから終了しました。' }, at: 'stopped' },
      boot('キューは空です。次のジョブを待ちます。'),
    ]
  if (way === 'kill')
    return [
      first,
      { beat: { lane: 0, code: 'kill -KILL', text: 'その場で停止させます。' }, at: 'first' },
      { beat: { lane: 1, state: 'refused', text: 'ログを出力せずに停止しました。実行中のジョブはRedisに戻していません。' }, at: 'stopped' },
      boot('キューは空です。残りの2人に送るジョブはどこにもありません。'),
    ]
  return [
    first,
    term,
    { beat: { lane: 1, state: 'waiting', code: log('stopped', /Pausing/), text: '設定した秒数だけ、ジョブが終わるのを待ちます。' }, at: 'first' },
    { beat: { lane: 1, state: 'refused', code: log('stopped', /Pushed/), text: '間に合わなかったジョブを中断し、Redisに戻しました。' }, at: 'first' },
    boot(way === 'split' ? '残っていた2人分のジョブを実行しました。' : '戻されたジョブを最初から実行しました。'),
  ]
}

/* 古いリリースの削除 */
export const keeps = ['4', '3', '2', '1'] as const
export type Keep = (typeof keeps)[number]
export const pickKeep = (keep: Keep) => dirs.cleanup.find((c) => c.keep === Number(keep))!
export const nameOf = (release: string) => release.replace(/^releases\//, '').replace(/ \(deleted\)$/, '')
/** リリースごとに、残ったかどうかと、使用中のプロセスを返す。 */
export function releaseRows(keep: Keep) {
  const c = pickKeep(keep)
  const users = [
    [c.app01, 'app01のPuma'],
    [c.app02, 'app02のPuma'],
    [c.job01, 'job01のSidekiq'],
  ]
  return dirs.releases.map((r, i) => ({
    name: nameOf(r),
    left: c.left.includes(r),
    users: [...(i === dirs.releases.length - 1 ? ['current'] : []), ...users.filter(([dir]) => nameOf(dir) === nameOf(r)).map(([, who]) => who)],
  }))
}
