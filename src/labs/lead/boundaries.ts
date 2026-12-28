import records from '../../../examples/boundaries/records.json'
import type { BarRow, Beat } from '../../components/Lab'
import { PRICE } from '../measure/load'

export const boundaryData = records

/* 同じ仕様変更を、3つの構成に加える */
export const designs = [
  { value: 'scattered', label: '今のコード' },
  { value: 'module', label: 'モジュールに分ける' },
  { value: 'service', label: '別のサービスに分ける' },
] as const
export type Design = (typeof designs)[number]['value']
export const changes = [
  { value: 'amount', label: '返金額を半額にする' },
  { value: 'log', label: '返金を1件ずつ記録する' },
] as const
export type Change = (typeof changes)[number]['value']

const sideOf: Record<Design, (file: string) => string> = {
  scattered: () => '1つのアプリ',
  module: (file) => (/billing|payments|refunds/.test(file) ? '決済のモジュール' : '予約のコード'),
  service: (file) => (file.startsWith('billing/') ? '決済サービス' : '予約アプリ'),
}
export const patchNames: Record<Design, Record<Change, string[]>> = {
  scattered: { amount: ['amount-scattered'], log: ['log-scattered'] },
  module: { amount: ['amount-module'], log: ['log-module'] },
  service: { amount: ['amount-service-events', 'amount-service-billing'], log: ['log-service-billing'] },
}
const notes: Record<Design, Record<Change, string>> = {
  scattered: {
    amount: '返金を受け付ける処理が2か所にあるので、両方を直しています。',
    log: '返金を受け付ける2か所に、同じ処理を書いています。',
  },
  module: {
    amount: '返金の割合を決めるのは予約のコード、金額を保存するのは決済のモジュールなので、両方を直しています。',
    log: '決済のモジュールの中だけで済み、予約のコードは変えていません。',
  },
  service: {
    amount: '2つのリポジトリを変更し、決済サービス、予約アプリの順にデプロイします。',
    log: '決済サービスだけを変更し、予約アプリはデプロイしません。',
  },
}
export function apply(design: Design, change: Change) {
  const { files, examples } = records.changes.find((c) => c.design === design && c.change === change)!
  const placed = files.map((f) => ({ side: sideOf[design](f.file), ...f }))
  const sides = [...new Set(placed.map((f) => f.side))].map((side) => ({ side, count: placed.filter((f) => f.side === side).length }))
  return {
    files: placed,
    sides,
    examples,
    deploys: design === 'service' ? sides.length : 1,
    result: `${files.length}つのファイルを変更しました。${notes[design][change]}`,
  }
}
/** 2つの仕様変更で直したファイルの数を、構成ごとに並べる。 */
export const changeRows = designs.map(({ value, label }) => [
  label,
  ...changes.map((c) => {
    const { files, sides, deploys } = apply(value, c.value)
    const inside = sides.length > 1 ? `（${sides.map((s) => `${s.side}${s.count}`).join('、')}）` : value === 'scattered' ? '' : `（${sides[0].side}だけ）`
    return `${files.length}ファイル${inside}、デプロイ${deploys}回`
  }),
])
/** 決済サービスと予約アプリの片方だけをデプロイしたときに、6日前のキャンセルで返金した金額。 */
export const halfRefund = (change: 'events' | 'billing' | 'amount') => {
  const { passed, message } = records.changes.find((c) => c.design === 'service' && c.change === change)!.examples.find((e) =>
    e.name.startsWith('6日前のキャンセルは250円'),
  )!
  return passed ? 250 : Number(/got: \[(\d+)\]/.exec(message!)![1])
}

/* 予約と決済のデータを、別々のデータベースに保存する */
export const links = [
  { value: 'one', label: '1つのデータベース' },
  { value: 'two', label: '2つのデータベース' },
  { value: 'http', label: '決済サービスへ直接リクエスト' },
  { value: 'outbox', label: '依頼を保存して後から送信' },
] as const
export type Link = (typeof links)[number]['value']
export const troubles = [
  { value: 'none', label: '問題なし' },
  { value: 'killed', label: '途中で予約アプリが停止' },
  { value: 'down', label: '決済側が停止中' },
] as const
export type Trouble = (typeof troubles)[number]['value']

const lanesOf: Record<Link, [name: string, keys: string[]][]> = {
  one: [['予約アプリ', ['app']], ['データベース', ['booking_db']]],
  two: [['予約アプリ', ['app']], ['予約のデータベース', ['booking_db']], ['決済のデータベース', ['billing_db']]],
  http: [['予約アプリ', ['app']], ['予約のデータベース', ['booking_db']], ['決済サービス', ['billing', 'billing_db']]],
  outbox: [['予約アプリ', ['app']], ['予約のデータベース', ['booking_db']], ['決済サービス', ['billing', 'billing_db']]],
}
const words: [RegExp, string, Beat['state']?][] = [
  [/^BEGIN/, 'トランザクションを開始する', 'quiet'],
  [/^COMMIT/, '変更を確定する'],
  [/^ROLLBACK/, '決済のデータベースに接続できないので、変更を取り消す', 'refused'],
  [/^UPDATE reservations/, '予約をキャンセル済みにする'],
  [/^INSERT INTO booking_changes/, '変更履歴を保存する'],
  [/^INSERT INTO refund_requests/, '返金の依頼を保存する'],
  [/^UPDATE payments.*refund_pending/, '決済を返金待ちにする'],
  [/^UPDATE payments.*refunded/, '決済を返金済みにする'],
  [/^UPDATE refund_requests/, '依頼を送信済みにする'],
  [/^POST/, '返金の依頼を受け取る'],
  [/^201/, '受け付けたことを返す'],
  [/^SIGKILL/, 'ここでプロセスが停止した', 'refused'],
  [/^Errno::ECONNREFUSED/, '決済サービスに接続できない', 'refused'],
  [/^ActiveRecord::DatabaseConnectionError/, 'キャンセルの処理が例外で終わる', 'refused'],
  [/^SendRefundRequestsJob/, '未送信の依頼を送るジョブを実行する'],
  [/^RefundPaymentsJob/, '返金のジョブを実行する'],
]
const bookingWords: Record<string, string> = { confirmed: '確定', cancelled: 'キャンセル済み' }
const paymentWords: Record<string, string> = { paid: '支払い済み', refund_pending: '返金待ち', refunded: '返金済み' }

const outcomes: Record<Link, Partial<Record<Trouble, string>>> = {
  one: {
    none: '予約のキャンセルと返金待ちへの変更を、1回のCOMMITで確定しました。',
    killed: 'COMMITの前に停止したので、どちらの変更も残っていません。予約は確定、決済は支払い済みのままです。',
  },
  two: {
    none: '2つのデータベースで、1回ずつCOMMITしました。',
    killed: '決済のデータベースだけが確定していたので、予約が残ったまま500円を返金しました。',
    down: '決済のデータベースに接続できないので、予約の変更も取り消しました。決済のデータベースが復旧するまで、キャンセルできません。',
  },
  http: {
    none: '予約のキャンセルを確定した後に、決済サービスが返金の依頼を受け付けました。',
    killed: 'キャンセル済みなのに、返金の依頼を送っていません。復旧した後も返金されないままです。',
    down: 'キャンセルは確定しましたが、返金の依頼に失敗しました。復旧した後も返金されないままです。',
  },
  outbox: {
    none: 'キャンセルした直後は支払い済みのままですが、ジョブが依頼を送信した後に返金しました。',
    killed: '依頼を保存していたので、再起動した後のジョブが送信し、返金しました。',
    down: '決済サービスが停止している間もキャンセルを受け付け、復旧した後に返金しました。',
  },
}
export function runLink(link: Link, trouble: Trouble) {
  const { first, later, again } = records.links.find((l) => l.link === link && l.trouble === trouble)!
  const lanes = lanesOf[link]
  const beat = ([key, code]: string[]): Beat => {
    const [, text, state] = words.find(([pattern]) => pattern.test(code))!
    return { lane: lanes.findIndex(([, keys]) => keys.includes(key)), code, text, state }
  }
  const early = first.beats.map(beat)
  // 復旧した後の処理では、1つの変更だけを囲むBEGINとCOMMITを省く。
  const late = later.beats.filter(([, code]) => code !== 'BEGIN' && code !== 'COMMIT').map(beat)
  if (!later.refunded.length) late.at(-1)!.text = '返金のジョブを実行する。返金待ちの決済はない'
  const state = (s: { reservation: string; payment: string }) => [bookingWords[s.reservation], paymentWords[s.payment]]
  const fit = (later.state.reservation === 'cancelled') === (later.state.payment === 'refunded')
  return {
    names: lanes.map(([name]) => name),
    beats: [...early, ...late],
    early: early.length,
    rows: [
      ['キャンセルの処理の直後', ...state(first.state), '0円'],
      [trouble === 'none' ? 'ジョブを実行した後' : '復旧し、ジョブを実行した後', ...state(later.state), `${later.refunded.reduce((a, b) => a + b, 0)}円`],
    ],
    fit,
    again,
    result: outcomes[link][trouble]!,
  }
}

/* 停止する時間と、サーバーの料金 */
export const plans = [
  { value: 'single', label: '1つのアプリとデータベース' },
  { value: 'sync', label: '決済サービスに直接リクエスト' },
  { value: 'outbox', label: '決済サービスに後から送信' },
  { value: 'clubs', label: '団体ごとにデータベースサーバー' },
] as const
export type Plan = (typeof plans)[number]['value']
/** 第77章の目標。28日間の0.5% */
export const allowed = 28 * 24 * 60 * 0.005
/** データベースサーバー1台の、1時間の料金（架空） */
export const DB_PRICE = 240
const HOURS = 730
export function estimate(plan: Plan, minutes: number, clubs: number) {
  const billing = plan === 'sync' || plan === 'outbox'
  const servers = [
    { name: '予約アプリ', count: 3, price: PRICE },
    { name: plan === 'clubs' ? '団体ごとのデータベース' : '予約のデータベース', count: plan === 'clubs' ? clubs : 1, price: DB_PRICE },
    ...(billing
      ? [
          { name: '決済サービス', count: 2, price: PRICE },
          { name: '決済のデータベース', count: 1, price: DB_PRICE },
        ]
      : []),
  ]
  const booking = [
    { name: '予約アプリ', value: minutes, tone: 0 },
    { name: '予約のデータベース', value: minutes, tone: 1 },
  ] as const
  const paying = [
    { name: '決済サービス', value: minutes, tone: 2 },
    { name: '決済のデータベース', value: minutes, tone: 3 },
  ] as const
  const stopped: BarRow[] = [
    { label: 'キャンセルできない時間', parts: [...booking, ...(plan === 'sync' ? paying : [])] },
    { label: '返金の依頼が届かない時間', parts: [...booking, ...(billing ? paying : [])] },
  ]
  const total = stopped[0].parts.reduce((n, p) => n + p.value, 0)
  const monthly = servers.reduce((n, s) => n + s.count * s.price * HOURS, 0)
  return {
    stopped,
    total,
    fit: total <= allowed,
    servers: servers.map((s) => [s.name, `${s.count}台`, `${(s.count * s.price * HOURS).toLocaleString('ja-JP')}円`]),
    monthly,
    databases: servers.filter((s) => s.price === DB_PRICE).reduce((n, s) => n + s.count, 0),
    apps: billing ? 2 : 1,
    result:
      (total <= allowed
        ? `キャンセルできない時間は28日間に${total}分で、目標の${Math.floor(allowed)}分以内です。`
        : `キャンセルできない時間は28日間に${total}分になり、目標の${Math.floor(allowed)}分を超えます。`) +
      (plan === 'outbox'
        ? '決済側が停止している間もキャンセルを受け付け、返金の依頼は復旧した後に送信します。'
        : plan === 'clubs'
          ? '1つの団体のデータベースが停止しても、ほかの団体は使えます。'
          : ''),
  }
}

/* 条件からADRを書く */
export const facts = [
  { value: 'team', label: '決済だけを担当するチームが、毎週デプロイする' },
  { value: 'gathered', label: '決済のテーブルを参照するコードを、Billingに集めた' },
  { value: 'oncall', label: '決済サービスの障害に、夜間も対応できる' },
  { value: 'contract', label: '契約で、写真クラブのデータの保存場所を分けると決まっている' },
] as const
export type Fact = (typeof facts)[number]['value']
export function writeAdr(known: readonly Fact[]) {
  const [team, gathered, oncall, contract] = facts.map((f) => known.includes(f.value))
  const split = team && gathered && oncall
  const reason = !team
    ? '同じチームが2つのアプリを変更することになり、返金額の変更ではデプロイが2回必要になる。'
    : !gathered
      ? '決済のテーブルを直接参照しているコードが残っているので、先に分けるとそのコードが動かなくなる。'
      : '夜間のオンコール担当が1人しかいないので、決済サービスの停止には対応できない。'
  return {
    split,
    contract,
    result:
      (split ? '決済を別のサービスに分けます。' : gathered ? '決済はモジュールのまま続け、サービスには分けません。' : '決済をモジュールに分け、サービスには分けません。') +
      (contract ? '写真クラブのデータベースは分けます。' : '写真クラブのデータベースは分けません。'),
    sections: [
      [
        '状況',
        [
          team ? '決済だけを担当するチームができ、毎週デプロイしたいと考えている。' : '予約と決済を、同じ5人のチームが開発している。',
          gathered ? '決済のテーブルを参照するコードは、Billingに集めてある。' : '決済のテーブルを、4つのファイルが直接参照している。',
          oncall ? '決済サービスの障害にも、夜間に対応できる担当者がいる。' : '夜間の障害に対応するオンコール担当は、1人だけである。',
          contract
            ? '写真クラブとの契約で、データの保存場所を分けることが決まっている。'
            : '写真クラブの要望は、参加者の名前が別の団体にメールで届いた不具合から出ていた。保存場所を分ける契約や規則はない。',
        ],
      ],
      [
        '決定',
        [
          split
            ? '決済を別のサービスに分ける。返金の依頼は予約のデータベースに保存し、ジョブで送信する。'
            : gathered
              ? '決済はBillingのまま続け、別のサービスやデータベースには分けない。'
              : '決済のコードをBillingに集め、別のサービスやデータベースには分けない。',
          contract
            ? '写真クラブのデータを、別のデータベースサーバーに移す。'
            : '写真クラブのデータは今のデータベースに保存し、団体をまたぐ検索を見つけるテストの結果を写真クラブに説明する。',
        ],
      ],
      [
        '採用しなかった案と理由',
        [
          split
            ? '決済をモジュールのまま続ける案。決済だけをデプロイできず、予約アプリのリリースを待つことになる。'
            : '決済を別のサービスに分ける案。' + reason,
          contract
            ? '今のデータベースに保存し、団体のIDで分ける案。契約の条件を満たさない。'
            : '写真クラブのデータベースを分ける案。マイグレーションとバックアップの対象が増え、募集ページでは2つのデータベースを検索することになる。',
        ],
      ],
      [
        'デメリット',
        [
          split ? '返金の依頼が決済サービスに届くまで遅れる。監視、バックアップ、オンコールの対象も増える。' : '決済だけの変更でも、予約アプリ全体をデプロイする。',
          contract ? 'マイグレーションを2つのデータベースに実行し、片方だけが失敗したときの手順を用意する。' : '団体の条件を書き忘れるとデータが混ざる。CIのテストを続ける。',
        ],
      ],
      [
        '見直す条件',
        [
          split
            ? '10分以上送信できない依頼が1か月に2回発生した場合。'
            : !team
              ? '決済だけを担当するチームができた場合。'
              : !gathered
                ? 'Billingの外から決済のテーブルを参照するコードがなくなった場合。'
                : '決済サービスの夜間の当番が決まった場合。',
          contract ? '写真クラブとの契約が変わった場合。' : '契約や法令で、保存場所を分ける必要が生じた場合。',
        ],
      ],
    ] as [string, string[]][],
  }
}
