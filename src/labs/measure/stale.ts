import records from '../../../examples/stale_seats/records.json'
import type { Beat } from '../../components/Lab'

export const staleData = records
/** 画面に表示する文 */
export const seats = (n: number) => (n ? `残り${n}席` : '満員です')
/** 実際の残席数 */
export const actual = (n: number) => (n ? `残り${n}席` : '満員')

/* ブラウザと共有キャッシュ */
export const places = [
  { value: 'browser', label: '1人のブラウザ' },
  { value: 'shared', label: '全員で共有するNginx' },
] as const
export type Place = (typeof places)[number]['value']
export const pageWays = [
  { value: 'plain', label: '指定なし' },
  { value: 'by_event', label: 'イベントからETagを作る' },
  { value: 'by_seats', label: '残席数もETagに含める' },
  { value: 'for_minute', label: 'max-ageを60秒にする' },
] as const
export type PageWay = (typeof pageWays)[number]['value']
export const happenings = [
  { value: 'same', label: '予約は増えない' },
  { value: 'booked', label: '10秒後に満員になる' },
] as const
export type Happening = (typeof happenings)[number]['value']
interface Visit {
  sent: boolean
  asked?: string | null
  status?: number
  bytes?: number
  at: number
  queries: number
  rendered: boolean
  shown: string
  actual: string
}
export const visitsOf = (way: PageWay, happening: Happening) => records.pages[way][happening] as Visit[]
export const visitRows = (way: PageWay, happening: Happening) =>
  visitsOf(way, happening).map((v) => [
    `${v.at}秒`,
    v.sent ? (v.asked ? 'ETagを付けて送信' : '送信') : '送信しない',
    v.sent ? `${v.status}、本文${v.bytes}バイト` : '保存済みのページを使用',
    v.sent ? `SQL ${v.queries}本、描画${v.rendered ? 'あり' : 'なし'}` : 'なし',
    v.shown,
    v.actual.replace('です', ''),
  ])
export function describeVisits(way: PageWay, happening: Happening) {
  const visits = visitsOf(way, happening)
  const wrong = visits.filter((v) => v.shown !== v.actual)
  const again = visits[1]
  if (wrong.length) return { ok: false, text: `${wrong.map((v) => v.at + '秒後').join('と')}は満員なのに、「${wrong[0].shown}」と表示しました。` }
  return {
    ok: true,
    text: again.sent
      ? `20秒後は${again.status}を返しました。SQLを${again.queries}本実行し、ビュー${again.rendered ? 'も描画しています' : 'は描画していません'}。どの時点でも、正しい残席数を表示しました。`
      : '20秒後はリクエストを送らず、保存済みのページを表示しました。残席数は変わっていないので、表示も正しいままです。',
  }
}

export const sharedPages = [
  { value: 'open', label: '募集ページ（public）' },
  { value: 'private', label: '自分の予約（private）' },
  { value: 'cookie', label: '自分の予約（public）' },
  { value: 'ignored', label: '自分の予約（public、Set-Cookieを無視）' },
] as const
export type SharedPage = (typeof sharedPages)[number]['value']
export const sharedOf = (page: SharedPage) => records.shared.find((r) => r.key === page)!
export const people = ['伊藤', '青木 葵'] as const
export const sharedRows = (page: SharedPage) => {
  const { saved, names } = sharedOf(page)
  return people.map((who, i) => [
    `${who}さん`,
    saved[i] === 'HIT' ? 'HIT（キャッシュを返した）' : 'MISS（Railsに転送した）',
    names[i] ? `${names[i]}さんの予約` : '募集ページ',
  ])
}
export function describeShared(page: SharedPage) {
  const { saved, names } = sharedOf(page)
  if (names[1] && names[1] !== people[1]) return { ok: false, text: `青木 葵さんの画面に、${names[1]}さんの予約が表示されました。` }
  return saved[1] === 'HIT'
    ? { ok: true, text: '青木 葵さんのリクエストには、Nginxが保存していたレスポンスを返しました。Railsは動いていません。' }
    : { ok: true, text: '2人のリクエストは、どちらもRailsが処理しました。Nginxはこのページを保存していません。' }
}

/* Rails.cache のキーと有効期限 */
export const keyWays = [
  { value: 'timed', label: '有効期限だけを指定する' },
  { value: 'versioned', label: 'イベントの更新日時をバージョンにする' },
  { value: 'deleted', label: '予約のたびに削除する' },
] as const
export type KeyWay = (typeof keyWays)[number]['value']
export const momentsOf = (way: KeyWay) => records.keys[way]
const doings: Record<string, string> = { book: '伊藤さんが予約', cancel: '1人がキャンセル' }
export const momentRows = (way: KeyWay) =>
  momentsOf(way).map((m) => [
    `${m.at}秒`,
    m.did ? doings[m.did] : 'ページを開く',
    m.did ? (m.touched ? 'バージョンが変わる' : m.saved === null ? '削除' : '変化なし') : m.counted ? '予約を数えて保存' : '保存済みの値を使用',
    m.shown === null ? 'なし' : seats(m.shown),
    actual(m.left),
  ])
export function describeMoments(way: KeyWay) {
  const wrong = momentsOf(way).filter((m) => m.shown !== null && m.shown !== m.left)
  return wrong.length
    ? { ok: false, text: wrong.map((m) => `${m.at}秒後は${actual(m.left)}なのに、「${seats(m.shown!)}」と表示しました。`).join('') }
    : { ok: true, text: '予約とキャンセルの直後に開いたページにも、正しい残席数を表示しました。' }
}

/* 古い値が書き込まれる順序 */
export const raceWays = [
  { value: 'after', label: 'コミットした後に削除する' },
  { value: 'before', label: 'コミットする前に削除する' },
  { value: 'versioned', label: 'イベントの更新日時をバージョンにする' },
] as const
export type RaceWay = (typeof raceWays)[number]['value']
interface Move {
  who: string
  did: string
  saved?: number
  left: number
}
export const movesOf = (way: RaceWay) => records.races[way].beats as Move[]
export const raceNames = ['募集ページのリクエスト', '申し込みのリクエスト']
export const raceBeats = (way: RaceWay): Beat[] => {
  const moves = movesOf(way)
  const read = moves.findIndex((m) => m.did === 'count')
  return moves.map(({ who, did, left }, i) => {
    const lane = who === 'page' ? 0 : 1
    switch (did) {
      case 'read':
        return { lane, text: 'キャッシュに値がないので、予約を数える', code: 'GET events/12/seats' }
      case 'count':
        return { lane, text: `コミット済みの予約は299件なので、残り${left}席と計算`, code: 'SELECT COUNT(*) FROM reservations …' }
      case 'insert':
        return { lane, text: '最後の1席の予約を追加（まだコミットしていない）', code: 'INSERT INTO reservations …' }
      case 'touch':
        return { lane, text: 'イベントの更新日時を変更', code: 'UPDATE events SET updated_at = …' }
      case 'commit':
        return { lane, text: '予約が確定し、満員になる', code: 'COMMIT' }
      case 'delete':
        return { lane, text: 'キャッシュを削除', code: 'DEL events/12/seats' }
      default:
        return {
          lane,
          text: `先に計算した${moves[read].left}を${way === 'versioned' ? '、計算を始めたときのバージョンと一緒に' : ''}保存`,
          code: `SET events/12/seats = ${moves[read].left}`,
          state: i > moves.findIndex((m) => m.did === 'delete') && way !== 'versioned' ? 'refused' : undefined,
        }
    }
  })
}
/** 途中までに保存された値と、実際の残席数 */
export const stateAt = (way: RaceWay, at: number) => {
  const move = movesOf(way)[at - 1]
  const saved = move?.saved === undefined ? 'なし' : actual(move.saved)
  return { saved: saved + (way === 'versioned' && saved !== 'なし' ? '（変更前のバージョン）' : ''), left: actual(move ? move.left : 1) }
}
export const laterOf = (way: RaceWay) => records.races[way].later
export function describeRace(way: RaceWay) {
  const [soon, late] = laterOf(way)
  return soon.shown === soon.left
    ? { ok: true, text: `古い値はキャッシュに保存されましたが、15秒後に開いた人には「${seats(soon.shown)}」と表示しました。バージョンが違うので、数え直しています。` }
    : { ok: false, text: `15秒後に開いた人には、満員なのに「${seats(soon.shown)}」と表示しました。有効期限が切れた70秒後は「${seats(late.shown)}」に変わりました。` }
}
export const judgeRows = records.judges.map((j) => [
  actual(j.saved),
  actual(j.left),
  j.judge === 'table' ? 'テーブル' : 'キャッシュ',
  j.result === 'booked' ? '受け付けた' : '満員のエラー',
  `${j.confirmed}件`,
])

/* キャッシュスタンピード */
export const rushWays = [
  { value: 'timed', label: '有効期限だけを指定する' },
  { value: 'raced', label: 'race_condition_ttlも指定する' },
  { value: 'warmed', label: '1分ごとに計算しておく' },
] as const
export type RushWay = (typeof rushWays)[number]['value']
export const rushOf = (way: RushWay) => records.rush[way].rows
export function describeRush(way: RushWay) {
  const rows = rushOf(way)
  const calculated = rows.filter((r) => r.calculated).length
  const old = rows.filter((r) => r.shown !== records.rush[way].left)
  return (
    (calculated ? `${calculated}件のリクエストが予約を数えました。` : '予約を数えたリクエストはありません。') +
    (old.length ? `残りの${old.length}件には、古い値の「${seats(old[0].shown)}」を返しました。` : `20件すべてに「${seats(rows[0].shown)}」を返しました。`)
  )
}

/* Redisの停止 */
export const uses = [
  { value: 'page', label: '募集ページ' },
  { value: 'limit', label: 'レート制限' },
  { value: 'job', label: 'ジョブの追加' },
  { value: 'memory', label: 'メモリの上限' },
] as const
export type Use = (typeof uses)[number]['value']
const outageNames = { running: '動作中', stopped: '停止', silent: '応答しない', short: '応答しない（タイムアウト0.2秒）' } as const
export const outages = (Object.keys(outageNames) as (keyof typeof outageNames)[]).map((key) => ({ key, name: outageNames[key], ...records.outages[key] }))
export const outageRows = outages.map((o) => [
  o.name,
  `${o.status}、${o.shown}`,
  `${o.queries}本`,
  o.errors.length ? `${[...new Set(o.errors)].map((e) => e.replace('cache_error ', '')).join('、')}が${o.errors.length}件` : 'なし',
])
export const limitRows = (['running', 'stopped'] as const).map((key) => {
  const seen = records.limits[key] as Record<string, number>
  return [outageNames[key], `${seen['201']}件`, `${seen['429'] ?? 0}件`]
})
export const jobRows = (['running', 'stopped'] as const).map((key) => [
  outageNames[key],
  records.enqueue[key] === 'enqueued' ? 'キューに入った' : `${records.enqueue[key]} が発生`,
])
export const memoryRows = (['allkeys-lru', 'noeviction'] as const).map((policy) => {
  const { jobs, kept, refused } = records.evictions[policy]
  return [policy, `${jobs}件`, kept ? 'すべて成功' : '途中から失敗', refused ? '途中からエラー' : '成功']
})
export const useResults: Record<Use, string> = {
  page: `どの状態でも200を返し、残席数も正しく表示しました。応答しない場合は、表示まで${outages.find((o) => o.key === 'silent')!.seconds}秒かかっています。`,
  limit: '停止中は回数を数えられないので、8件すべてを受け付けました。',
  job: '停止中はジョブを追加できず、例外が発生しました。',
  memory: '長く使われていないキーから削除する設定では、待っていた10件のジョブが失われました。',
}
