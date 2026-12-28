import records from '../../../examples/intake/records.json'
import type { Beat } from '../../components/Lab'
import { failures, lineCount, type Example, type Stat } from './trial'

export const intakeData = records

/** 実行に使ったファイルの名前を、読者のアプリでのパスに変換する。 */
export const intakePaths: Record<string, string> = {
  'event.rb': 'app/models/event.rb',
  'reservation.rb': 'app/models/reservation.rb',
  'booking_intake.rb': 'app/models/booking_intake.rb',
  'roster_registration.rb': 'app/models/roster_registration.rb',
  'reservations_controller.rb': 'app/controllers/reservations_controller.rb',
  'host_reservations_controller.rb': 'app/controllers/host/reservations_controller.rb',
  'visits_controller.rb': 'app/controllers/visits_controller.rb',
}

export const desks = ['本人の画面', '主催者の代理入力', 'CSVのインポート'] as const
export const boards = (examples: Example[]) => {
  const names = [...new Set(examples.map((e) => e.group))]
  return names.map((group) => ({
    title: group.replace('申し込み経路 ', ''),
    examples: examples.filter((e) => e.group === group),
  }))
}

/* 受付停止の条件を、どこに追加したか */
export const pauseSpots = [
  { value: 'none', label: '変更前' },
  { value: 'pause_web', label: '本人の画面の処理だけ' },
  { value: 'pause_repeated', label: '3か所すべて' },
] as const
export type PauseSpot = (typeof pauseSpots)[number]['value']
export const pickPause = (spot: PauseSpot) =>
  records.trials.find((t) => (t.patch ?? 'none') === spot)! as { files: Stat[]; examples: Example[] }
export const stillOpen = (spot: PauseSpot) =>
  failures(pickPause(spot).examples).map((e) => e.group.replace('申し込み経路 ', ''))

/* 呼び出し元、コントローラー、予約の受付処理、テーブルのやり取り */
export const callers = [
  { value: 'web', label: '本人の画面' },
  { value: 'host', label: '主催者の画面' },
  { value: 'console', label: 'Railsコンソール' },
] as const
export type Caller = (typeof callers)[number]['value']
export const scenes = [
  { value: 'open', label: '空席がある' },
  { value: 'full', label: '満席' },
  { value: 'closed', label: '締め切り後' },
  { value: 'blank', label: '名前が空' },
] as const
export type Scene = (typeof scenes)[number]['value']
export const pickCall = (from: Caller, scene: Scene) => records.calls.find((c) => c.from === from && c.scene === scene)!

const statuses: Record<string, string> = {
  303: '予約の画面にリダイレクトしました。',
  409: '受け付けられないことを示すステータスコードを返しました。',
  422: '入力エラーを示すステータスコードを返しました。',
}
const errors: Record<string, string> = {
  full: 'Reservation::Conflict を発生させました。',
  closed: 'Reservation::Closed を発生させました。',
  blank: 'ActiveRecord::RecordInvalid が発生しました。',
}
const tables: Record<string, [string, string]> = {
  BEGIN: ['BEGIN', 'トランザクションを開始しました。'],
  'FOR UPDATE': ['SELECT … FOR UPDATE', 'イベントの行をロックしました。'],
  '1 AS one': ['SELECT 1 …', 'この会員の予約があるかを調べました。'],
  COUNT: ['SELECT COUNT(*) …', '予約中の人数を数えました。'],
  'INSERT INTO reservations': ['INSERT INTO reservations …', '予約を追加しました。'],
  'INSERT INTO booking_changes': ['INSERT INTO booking_changes …', '履歴を追加しました。'],
  COMMIT: ['COMMIT', 'コミットしました。'],
  ROLLBACK: ['ROLLBACK', 'ロールバックしました。'],
}
export const callLanes = ['呼び出し元', 'コントローラー', '予約の受付処理', 'テーブル']
export function callBeats(from: Caller, scene: Scene): Beat[] {
  const { log, result } = pickCall(from, scene)
  const name = scene === 'blank' ? '（空）' : '森'
  const request: Beat =
    from === 'console'
      ? { lane: 0, code: 'BookingIntake.call(…)', text: '予約の受付処理を直接呼び出しました。' }
      : {
          lane: 0,
          code: from === 'web' ? 'POST /events/7/reservations' : 'POST /host/events/7/reservations',
          text: from === 'web' ? `森さんの画面から名前「${name}」を送信しました。` : `主催者の画面からメールアドレスと名前「${name}」を送信しました。`,
        }
  const beats = log.map((l): Beat => {
    if (l.at === 'controller')
      return {
        lane: 1,
        text:
          from === 'web'
            ? 'ログイン中の会員と、送信された名前を取得しました。'
            : '担当のイベントであることを確認し、メールアドレスで会員を検索しました。',
      }
    if (l.at === 'intake') return { lane: 2, code: `source: ${l.args!.source}`, text: 'イベント、会員、名前、申し込み経路を受け取りました。' }
    const [code, text] = tables[l.kind]
    return { lane: 3, code, text }
  })
  const refused = scene !== 'open'
  const answer: Beat = refused
    ? { lane: 2, text: errors[scene], state: 'refused' }
    : { lane: 2, text: '追加した予約を返しました。' }
  const reply: Beat =
    from === 'console'
      ? { lane: 0, text: refused ? '例外のクラス名とメッセージがターミナルに表示されました。' : '戻り値として予約が返りました。', state: refused ? 'refused' : 'done' }
      : { lane: 1, code: String(result), text: statuses[String(result)], state: refused ? 'refused' : 'done' }
  // 例外は with_lock の中で発生し、その後でロールバックされる。
  return [request, ...(refused ? beats.toSpliced(-1, 0, answer) : [...beats, answer]), reply]
}

/* 仕様変更ごとに、2つの書き方で修正した場所を比べる */
export const requests = [
  { value: 'pause', label: '受付を停止する' },
  { value: 'trim', label: '名前の空白を取り除く' },
  { value: 'late', label: '主催者だけ締め切り後も登録できる' },
  { value: 'visit', label: '見学の申し込みを始める' },
] as const
export type Request = (typeof requests)[number]['value']
export const designs = [
  { value: 'repeated', label: '経路ごとに書く' },
  { value: 'gathered', label: 'BookingIntakeに共通化する' },
] as const
export type Design = (typeof designs)[number]['value']
export const pickTrial = (request: Request, design: Design) =>
  records.trials.findLast((t) => t.change === request && t.design === design)! as {
    patch: string
    files: Stat[]
    examples: Example[]
  }
export function describeTrial(request: Request, design: Design) {
  const { files, examples } = pickTrial(request, design)
  const passed = examples.length - failures(examples).length
  return `${files.length}個のファイルで${lineCount(files)}行を変更しました。RSpecは${examples.length}件${passed === examples.length ? 'とも' : `のうち${passed}件が`}成功しました。`
}

/* ルールを書く場所 */
export const rules = [
  { value: 'name', label: '名前を必須にする' },
  { value: 'closed', label: '締め切り後は受け付けない' },
  { value: 'log', label: '予約の履歴を残す' },
] as const
export type Rule = (typeof rules)[number]['value']
export const places = [
  { value: 'model', label: 'Reservationモデル' },
  { value: 'intake', label: '予約の受付処理' },
] as const
export type Place = (typeof places)[number]['value']
const jobs: Record<string, { name: string; wants: { saved: boolean; log: number[] } }> = {
  host: { name: '主催者が画面から森さんの予約を登録する', wants: { saved: true, log: [4] } },
  blank: { name: 'コンソールから名前が空の予約を追加する', wants: { saved: false, log: [] } },
  move: { name: '去年の紙の名簿を予約のテーブルに移行する', wants: { saved: true, log: [] } },
  erase: { name: '返却後に貸し出しメモを削除する', wants: { saved: true, log: [] } },
}
const people: Record<number, string> = { 3: '森さん', 4: '主催者' }
export const pickPlace = (rule: Rule, place: Place) =>
  records.places
    .find((p) => p.rule === rule && p.place === place)!
    .results.map(({ job, error, log }) => {
      const { name, wants } = jobs[job]
      return {
        job,
        name,
        saved: error === null,
        log: log.map((id) => people[id]).join('、') || '履歴なし',
        fits: (error === null) === wants.saved && String(log) === String(wants.log),
      }
    })
