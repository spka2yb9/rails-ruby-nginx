import type { BarRow } from '../../components/Lab'
import { count, PRICE, share, simulate } from './load'
import quiet from '../../../examples/quiet_log/records.json'

/*
 * 1か月の請求（架空の料金）。動かした時間で決まるものは、1時間の料金に730時間を掛ける。
 * 割引は、いつも動かすサーバーとDBの利用額を1年間約束した場合に、2割引きになると仮定する。
 */
const HOURS = 730
/** 平日の9時から21時まで動かした場合の、1か月の時間 */
export const OFFICE_HOURS = (12 * 5 * 52) / 12
/** 1か月のうち、受付が始まるので3台で動かす日数 */
const OPEN_DAYS = 2
const DISCOUNT = 0.2
export const GOAL = 0.3
const spare = simulate({ people: 1200, rush: 'seconds', servers: 2, cached: true, limit: 30, stop: { at: -300, detect: 20 } })
export const spareRate = share(spare.rate)

export const serverPlans = [
  { value: 'three', label: '3台のまま' },
  { value: 'days', label: '受付の日だけ3台' },
  { value: 'two', label: 'いつも2台' },
] as const
export type Servers = (typeof serverPlans)[number]['value']
export type Cut = 'trial' | 'night' | 'logs' | 'job' | 'backup'
export const cuts: { id: Cut; label: string; days: number; lost: string }[] = [
  { id: 'trial', label: '確認用の環境を削除する', days: 0.5, lost: 'なし。Terraformのコードから作り直せる' },
  { id: 'night', label: 'ステージングを夜と休日に止める', days: 1, lost: '夜と休日に使うときは手動で起動する' },
  { id: 'logs', label: '残席数の問い合わせをログに残さない', days: 1, lost: '問い合わせを1件ずつは調べられない。エラーは残る' },
  { id: 'job', label: 'job01を半分の大きさにする', days: 2, lost: '重いジョブが重なったときの余裕' },
  { id: 'backup', label: 'バックアップを1日分だけにする', days: 0.5, lost: '2日以上前の状態には戻せない' },
]
export const contracts = [
  { value: 'none', label: 'しない' },
  { value: 'now', label: '見直す前に契約する' },
  { value: 'after', label: '見直した後に契約する' },
] as const
export type Contract = (typeof contracts)[number]['value']
export interface Plan {
  servers: Servers
  cuts: readonly Cut[]
  contract: Contract
}
export const today: Plan = { servers: 'three', cuts: [], contract: 'none' }
export const safe: readonly Cut[] = ['trial', 'night', 'logs', 'job']

/** 項目ごとの1か月の料金。always は1か月続けて動かすもの、extra は受付の日だけ動かすapp03 */
function items({ servers, cuts }: Plan) {
  const has = (cut: Cut) => cuts.includes(cut)
  return {
    app: (servers === 'three' ? 3 : 2) * PRICE * HOURS,
    extra: servers === 'days' ? PRICE * 24 * OPEN_DAYS : 0,
    job: (has('job') ? 0.5 : 1) * PRICE * HOURS,
    db: 240 * HOURS,
    staging: 180 * (has('night') ? OFFICE_HOURS : HOURS),
    trial: has('trial') ? 0 : 60 * HOURS,
    logs: has('logs') ? 22000 : 52000,
    storage: has('backup') ? 31200 : 45200,
    network: 32000,
  }
}
const always = (bill: ReturnType<typeof items>) => bill.app + bill.job + bill.db
function partsOf(plan: Plan) {
  const bill = items(plan)
  // 見直す前に契約すると、使う量を減らしても約束した額を払い続ける。
  const paid = plan.contract === 'none' ? always(bill) : always(plan.contract === 'now' ? items(today) : bill) * (1 - DISCOUNT)
  const rate = paid / always(bill)
  return {
    servers: (bill.app + bill.job) * rate + bill.extra,
    db: bill.db * rate,
    staging: bill.staging + bill.trial,
    logs: bill.logs,
    rest: bill.storage + bill.network,
  }
}
export const totalOf = (plan: Partial<Plan>) => Object.values(partsOf({ ...today, ...plan })).reduce((sum, v) => sum + v, 0)
export const TOTAL = totalOf({})
export const yen = (v: number) => count(v) + '円'
/** 今の請求から減る額と、その割合 */
export const savedBy = (plan: Partial<Plan>) => TOTAL - totalOf(plan)
export const rateOf = (plan: Partial<Plan>) => ((savedBy(plan) / TOTAL) * 100).toFixed(1) + '%'
export function itemRows() {
  const bill = items(today)
  return [
    ['アプリのサーバー', '1台1時間120円。3台を730時間', yen(bill.app)],
    ['ジョブのサーバー', '1台1時間120円。job01を730時間', yen(bill.job)],
    ['本番環境のDB', '1時間240円を730時間', yen(bill.db)],
    ['ステージング環境', 'サーバーとDBを合わせて1時間180円', yen(bill.staging)],
    ['確認用の環境', 'サーバーとDBを合わせて1時間60円', yen(bill.trial)],
    ['ログ', '取り込んだ量と保存している量', yen(bill.logs)],
    ['ストレージとバックアップ', 'ディスク、S3、7日分のバックアップ', yen(bill.storage)],
    ['データの転送とロードバランサー', '外部へ送った量と、処理した量', yen(bill.network)],
  ]
}
/* 10分間のリクエストで増えたRailsのログ */
const kinds = { seats: '残席数の問い合わせ', page: '募集ページの表示', booking: '予約の申し込み', health: 'ヘルスチェック' }
const sums = quiet.none.sum
const bytes = Object.values(sums).reduce((n, s) => n + s.bytes, 0)
export const logShare = Math.floor((100 * sums.seats.bytes) / bytes) + '%'
export const logRows = (Object.keys(kinds) as (keyof typeof kinds)[]).map((kind) => {
  const { times, lines, bytes } = sums[kind]
  return [kinds[kind], count(times), count(lines), `${count(bytes / 1000)}KB`]
})

const names = { servers: 'サーバー', db: '本番環境のDB', staging: 'ステージングと確認用', logs: 'ログ', rest: 'ストレージと転送' }
export function review(plan: Plan) {
  const total = totalOf(plan)
  const row = (label: string, of: ReturnType<typeof partsOf>): BarRow => ({
    label,
    parts: (Object.keys(names) as (keyof typeof names)[]).map((key, i) => ({ name: names[key], value: Math.round(of[key]), tone: i as BarRow['parts'][number]['tone'] })),
  })
  const chosen = cuts.filter((c) => plan.cuts.includes(c.id))
  const rows = [
    ...(plan.servers === 'days'
      ? [['app03を受付の日だけ動かす', yen(savedBy({ servers: 'days' })), '3日', '起動した後に、今のバージョンを配置する手順が増える']]
      : plan.servers === 'two'
        ? [['アプリのサーバーを2台にする', yen(savedBy({ servers: 'two' })), '0.5日', `1台分の余裕。受付の前に1台停止すると、2秒以内に結果を返せるのは${spareRate}`]]
        : []),
    ...chosen.map((c) => [c.label, yen(savedBy({ cuts: [c.id] })), `${c.days}日`, c.lost]),
    ...(plan.contract === 'none' ? [] : [['1年間の割引を契約する', yen(totalOf({ ...plan, contract: 'none' }) - total), '0.5日', '1年間は、使う量を減らしても約束した額を払う']]),
  ]
  const danger = [plan.servers === 'two' && '受付の日に1台停止すると、申し込みを処理しきれません。', plan.cuts.includes('backup') && '2日以上前の状態に戻せなくなります。'].filter(Boolean)
  const enough = (TOTAL - total) / TOTAL >= GOAL
  return {
    total,
    bars: [row('今の請求', partsOf(today)), row('見直した後', partsOf(plan))],
    rows,
    tone: danger.length ? ('bad' as const) : enough ? ('good' as const) : undefined,
    result: rows.length
      ? `1か月の請求は${yen(total)}になり、${rateOf(plan)}下がります。${enough ? '目標の3割に届きました。' : '目標の3割には届いていません。'}${danger.join('')}`
      : `1か月の請求は${yen(TOTAL)}です。3割下げるには、${yen(TOTAL * (1 - GOAL))}以下にします。`,
  }
}
