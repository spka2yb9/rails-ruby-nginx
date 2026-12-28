import data from '../../../examples/three_domains/records.json'
import { lanes, type Turn } from '../timeline'
import { dateName } from './calendar'

export const domainsData = data

const yen = (amount: number) => amount.toLocaleString('ja-JP') + '円'
const timeName = (at: string) => {
  const [hour, minute] = at.slice(11).split(':').map(Number)
  return `${dateName(at.slice(0, 10))}${hour}時${minute ? `${minute}分` : ''}`
}
/** SQLのカラム名の前に付くテーブル名を省く。 */
const short = (sql: string) => sql.replace(/\b(?:products|orders|allocations|expense_requests|approvals)\.(?=[a-z])/g, '')
const played = (beats: { who: string; sql: string; state: string }[], describe: (turns: Turn[], t: Turn, i: number) => string) => {
  const turns = beats.map((t) => ({ ...t, sql: short(t.sql) })) as Turn[]
  return lanes(turns, (t, i) => describe(turns, t, i))
}
const numberIn = (sql: string, column: string) => Number(new RegExp(`\\b${column} = (\\d+)`).exec(sql)?.[1])

/* 商品在庫の引き当て */
export type Way = 'like_booking' | 'adapted'
export type Order = 'last' | 'cross' | 'again' | 'twice' | 'count'
const products = ['', '星座早見盤', 'ヘッドライト']
const describeStock = (scene: Order) => (turns: Turn[], { who, sql, state }: Turn, i: number) => {
  const next = turns.slice(i + 1).find((t) => t.who === who)
  const wait = state === 'waiting'
  if (sql === 'BEGIN') return 'トランザクションを開始しました。'
  if (sql === 'COMMIT') return 'コミットし、ロックを解放しました。'
  if (sql === 'ROLLBACK') return 'ロールバックしました。この処理の変更は残りません。'
  if (sql.includes('FROM products')) {
    const name = products[numberIn(sql, 'id')]
    if (wait) return `もう一方の処理が${name}の行をロックしているので、解放されるまで待ちます。`
    if (state === 'refused') return 'MySQLがデッドロックを検出し、この処理をロールバックしました。'
    if (next?.sql !== 'ROLLBACK') return `${name}の行をロックし、個数を読み取りました。`
    return `${name}の行をロックしました。${scene === 'count' ? '入力した2個は、引き当て済みの3個より少ないので、エラーにします。' : '販売できる個数は0個なので、在庫切れのエラーにします。'}`
  }
  if (sql.startsWith('INSERT INTO orders')) {
    if (wait) return 'もう一方の処理が、会員IDと冪等キーが同じ注文を保存しています。コミットされるまで待ちます。'
    return state === 'refused' ? '会員IDと冪等キーが同じ注文があるので、重複エラーになりました。' : '注文の行を追加しました。'
  }
  if (sql.startsWith('INSERT INTO allocations'))
    return state === 'refused' ? '同じ会員がこの商品をすでに注文しています。ユニークインデックスの重複エラーになりました。' : '注文した1個の引き当てを記録しました。'
  if (sql.includes('SET on_hand')) return `倉庫にある個数を、数えた${numberIn(sql, 'on_hand')}個に変えました。`
  if (sql.includes('SET allocated')) return `引き当て済みの個数を${numberIn(sql, 'allocated')}個に変えました。`
  if (sql.includes('backordered')) return '最後に受け付けた注文を、入荷待ちに変えました。'
  return sql.includes('FROM orders') ? '会員IDと冪等キーで検索し、先に受け付けた注文を見つけました。' : '引き当て済みの注文を、新しい順に検索しました。'
}
const stockLanes: Record<Order, string[]> = {
  last: ['会員ID 1の注文', '会員ID 2の注文'],
  cross: ['星座早見盤、ヘッドライトの順の注文', 'ヘッドライト、星座早見盤の順の注文'],
  again: ['会員ID 1の注文', '会員ID 1の翌日の注文'],
  twice: ['会員ID 1の注文', '同じ注文の2回目のリクエスト'],
  count: ['倉庫の担当者が個数を入力する処理'],
}
const stockStarts: Record<Order, string> = {
  last: '倉庫にある星座早見盤は1個です。2件の注文はまだ始まっていません。',
  cross: '倉庫には2つの商品が5個ずつあります。2件の注文はまだ始まっていません。',
  again: '倉庫にあるヘッドライトは5個です。注文はまだ始まっていません。',
  twice: '倉庫にあるヘッドライトは5個です。2つのリクエストはまだ始まっていません。',
  count: 'データベースには、ヘッドライトが倉庫に3個あり、3件の注文に1個ずつ引き当て済みと保存されています。倉庫で数えると2個でした。',
}
const stockResults: Record<Way, Record<Order, string>> = {
  like_booking: {
    last: '2件目の注文は、1件目がコミットされてから個数を調べました。在庫切れのエラーを返し、1個を2人に販売していません。',
    cross: '在庫は5個ずつあるのに、2件目の注文がデッドロックのエラーになりました。',
    again: '在庫は4個残っているのに、翌日の注文が重複エラーになりました。',
    twice: '注文は1件です。ただし、2回目のリクエストは重複エラーになり、受け付けた注文番号を返せません。',
    count: '入力した個数は保存されず、データベースの個数は3個のままです。倉庫には3件目の注文に発送するヘッドライトがありません。',
  },
  adapted: {
    last: '2件目の注文は、1件目がコミットされてから個数を調べました。在庫切れのエラーを返し、1個を2人に販売していません。',
    cross: 'どちらも商品IDの順にロックしたので、2件目の注文は待った後に受け付けられました。',
    again: '翌日の注文は冪等キーが違うので、別の注文として受け付けました。',
    twice: '2回目のリクエストは1回目がコミットされるまで待ち、同じ注文番号1を返しました。注文は1件です。',
    count: '数えた2個を保存し、最後に受け付けた注文を入荷待ちにしました。引き当て済みの個数は倉庫にある個数と同じです。',
  },
}
export function order(way: Way, scene: Order) {
  const got = data.stock.find((s) => s.way === way && s.scene === scene)!
  const ok = got.said.every((s) => s === 'ok')
  const items = got.orders.flatMap((o) => o.items as [string, number, string][])
  const ordered = (name: string) => items.reduce((sum, [n, count, state]) => (n === name && state === 'allocated' ? sum + count : sum), 0)
  const fits = got.products.every((p) => p.allocated === ordered(p.name) && p.allocated <= p.on_hand)
  const good = fits && { last: got.orders.length === 1, cross: ok, again: ok, twice: ok && got.orders.length === 1, count: got.products[1].on_hand === 2 }[scene]
  return {
    names: stockLanes[scene],
    start: stockStarts[scene],
    beats: played(got.beats, describeStock(scene)),
    products: got.products.map((p) => [p.name, `${p.on_hand}個`, `${p.allocated}個`, `${p.on_hand - p.allocated}個`]),
    orders: got.orders.map((o) => [
      `注文番号${o.id}`,
      `会員ID ${o.account}`,
      (o.items as [string, number, string][]).map(([name, count]) => `${name} ${count}個`).join('、'),
      o.items.some((item) => item[2] === 'backordered') ? '入荷待ち' : '引き当て済み',
    ]),
    result: stockResults[way][scene],
    good,
  }
}

/* 社内申請の承認 */
export type Request = 'race' | 'edited' | 'later' | 'overdue'
const people: Record<string, string> = { manager: '課長', deputy: '代理承認者', applicant: '申請者', accounting: '経理担当' }
interface Step {
  at: string
  who: string
  act: string
  said: string
  state: string
  amount: number
}
/** 1つの操作を、図の見出しと結果に分ける。 */
function describeStep({ who, act, said, state, amount }: Step): [string, string] {
  const ok = said === 'ok'
  const actor = people[who]
  switch (act) {
    case 'submit':
      return [`${actor}が${yen(amount)}を申請する`, '返事の期限は9月9日18時']
    case 'open':
      return [`${actor}が申請の画面を開く`, `${yen(amount)}と表示`]
    case 'review':
      return [`${actor}が承認する`, ok ? `${yen(amount)}の承認を記録` : 'エラー。画面を開いた後で変更されている']
    case 'return':
      return [`${actor}が差し戻す`, said === 'reviewed' ? 'エラー。すでに承認されている' : 'エラー。画面を開いた後で変更されている']
    case 'change':
      return [`${actor}が${yen(amount)}に変更する`, `状態は${state === 'submitted' ? '承認待ち' : '承認済みのまま'}`]
    case 'overdue':
      return ['期限切れの処理が、返事のない申請を調べる', state === 'reviewed' ? '状態を承認済みに変えた' : '代理承認者に送る連絡を登録した']
    default:
      return [`${actor}が支払いの処理をする`, ok ? `${yen(amount)}を支払った` : 'エラー。承認されていない']
  }
}
const approvalResults: Record<Way, Record<Request, string>> = {
  like_booking: {
    race: '先に保存した承認だけが残り、差し戻しはエラーになりました。課長が画面で見た12,000円を支払っています。',
    edited: '課長が画面で見た金額は12,000円ですが、承認の記録も支払いも48,000円です。',
    later: '承認の記録は12,000円ですが、支払ったのは48,000円です。',
    overdue: '誰も承認していない申請の12,000円を支払いました。',
  },
  adapted: {
    race: '先に保存した承認だけが残り、差し戻しはエラーになりました。課長が画面で見た12,000円を支払っています。',
    edited: '課長の承認はエラーになりました。変更後の48,000円を誰かが承認するまで、支払いません。',
    later: '金額を変更した申請は承認する前の状態に戻りました。もう一度承認されるまで、支払いません。',
    overdue: '期限が過ぎても承認済みにはしません。代理承認者が9月10日に承認した後で、12,000円を支払いました。',
  },
}
export function approve(way: Way, scene: Request) {
  const got = data.approval.find((a) => a.way === way && a.scene === scene)!
  const steps = got.steps as Step[]
  const paid = steps.at(-1)!.state === 'paid' ? steps.at(-1)!.amount : null
  const approved = got.approvals.find((a) => a.action === 'reviewed')?.amount ?? null
  const good = paid === null || (approved === paid && got.seen === paid)
  return {
    stops: steps.map((s, i) => {
      const [name, outcome] = describeStep(s)
      return { name, lines: [timeName(s.at), outcome], tone: i < steps.length - 1 ? ('wait' as const) : good ? ('good' as const) : ('bad' as const) }
    }),
    rows: [[got.seen === null ? '誰も開いていない' : yen(got.seen), approved === null ? 'なし' : yen(approved), paid === null ? 'まだ支払っていない' : yen(paid)]],
    result: approvalResults[way][scene],
    good,
  }
}

/* 共通する条件と業務ごとの違い */
export type Guard = 'none' | 'lock' | 'version'
export type Domain = 'booking' | 'stock' | 'approval'
export const domainNames: Record<Domain, string> = { booking: '予約', stock: '在庫', approval: '承認' }
export const conditions: Record<Domain, string> = {
  booking: '予約の数が、定員を超えない',
  stock: '引き当て済みの個数が、受け付けた注文の合計と同じで、倉庫にある個数を超えない',
  approval: '承認した人が画面で見た金額と、支払う金額が同じ',
}
const guardLanes: Record<Domain, string[]> = {
  booking: ['会員ID 3の申し込み', '会員ID 5の申し込み'],
  stock: ['会員ID 1の注文', '会員ID 2の注文'],
  approval: ['課長の承認', '申請者による金額の変更'],
}
const guardStarts: Record<Domain, string> = {
  booking: '定員3人のイベントに、予約が2件入っています。2件の申し込みはまだ始まっていません。',
  stock: '倉庫にあるヘッドライトは5個で、引き当て済みは0個です。2件の注文はまだ始まっていません。',
  approval: '申請者が12,000円の経費を申請しました。課長はまだ画面を開いていません。',
}
const describeGuard = (domain: Domain, way: Guard) => (turns: Turn[], { who, sql, state }: Turn, i: number) => {
  const before = turns.slice(0, i)
  if (sql === 'BEGIN') return 'トランザクションを開始しました。'
  if (sql === 'COMMIT') return 'コミットし、ロックを解放しました。'
  if (sql === 'ROLLBACK') return 'ロールバックしました。この処理の変更は残りません。'
  if (sql.includes('COUNT(*)')) {
    const booked = 2 + before.filter((t) => t.sql.startsWith('INSERT INTO reservations')).length
    return `定員3人に対して、予約は${booked}件です。${booked < 3 ? '申し込みを受け付けます。' : '満席のエラーにします。'}`
  }
  if (sql.startsWith('INSERT INTO reservations')) return '予約を追加しました。'
  if (sql.startsWith('INSERT INTO orders')) return '注文を追加しました。'
  if (sql.startsWith('INSERT INTO approvals')) return '48,000円の承認を記録しました。'
  if (sql.startsWith('UPDATE')) {
    if (state === 'waiting') return 'もう一方の処理が同じ行を更新したので、コミットされるまで待ちます。'
    if (way === 'version' && who === (domain === 'approval' ? 'A' : 'B')) return 'lock_version は、もう一方の処理が1に変えています。条件に合う行がないので、更新した行は0件です。'
    if (sql.includes('SET amount')) return '金額を48,000円に変えました。'
    if (sql.includes("SET state = 'reviewed'")) return '状態を承認済みに変えました。'
    if (domain === 'booking') return 'lock_version が0のままなので、1に変えました。'
    const allocated = numberIn(sql, 'allocated')
    return state === 'resumed' && way === 'none' ? '最初に読み取った0個に1個を足したので、引き当て済みの個数は1個のままです。' : `引き当て済みの個数を${allocated}個に変えました。`
  }
  const target = { booking: 'イベント', stock: 'ヘッドライト', approval: '申請' }[domain]
  if (state === 'waiting') return `もう一方の処理が${target}の行をロックしているので、解放されるまで待ちます。`
  if (domain === 'booking') return 'イベントの行をロックしました。'
  if (domain === 'stock') {
    const allocated = sql.includes('FOR UPDATE') && who === 'B' ? 1 : 0
    return `${sql.includes('FOR UPDATE') ? 'ヘッドライトの行をロックしました。' : ''}引き当て済みは${allocated}個なので、販売できる個数は${5 - allocated}個です。`
  }
  if (who === 'B') return '申請者が金額を変更するために、申請の行を読み取りました。'
  if (!before.length) return '課長が画面を開きました。表示した金額は12,000円です。'
  return sql.includes('FOR UPDATE') ? '申請の行をロックしました。金額は48,000円、状態は submitted です。' : '課長が承認のボタンを押しました。読み取った行の金額は48,000円です。'
}
const guardResults: Record<Guard, string> = {
  none: '3つの業務のどれも条件を守れませんでした。',
  lock: '予約と在庫は条件を守れました。課長は画面で見ていない48,000円を承認しています。',
  version: '3つとも条件は守れましたが、在庫では残りが4個あるのに、2件目の注文がエラーになりました。',
}
export const domains = Object.keys(domainNames) as Domain[]
export function guard(domain: Domain, way: Guard) {
  const got = data.guards.find((g) => g.domain === domain && g.way === way)!
  const left = got.left as Record<string, number | null | undefined>
  const refused = got.said.at(-1) !== 'ok'
  const [outcome, fit] = {
    booking: () => [`予約は${left.booked}件。${refused ? '2人目の申し込みはエラー' : '2人とも予約できた'}`, left.booked! <= left.capacity! && (!refused || left.booked === left.capacity)] as const,
    stock: () =>
      [
        `注文は${left.orders}件、引き当て済みは${left.allocated}個。${refused ? '2件目の注文はエラー' : '2件とも受け付けた'}`,
        left.allocated === left.orders && left.allocated! <= left.on_hand! && (!refused || left.allocated === left.on_hand),
      ] as const,
    approval: () =>
      left.approved === null
        ? (['承認はエラー。支払う金額はまだ決まっていない', true] as const)
        : ([`${yen(left.seen!)}の画面を見て、${yen(left.approved!)}を承認した`, left.approved === left.seen] as const),
  }[domain]()
  return { names: guardLanes[domain], start: guardStarts[domain], beats: played(got.beats, describeGuard(domain, way)), outcome, fit }
}
export const guardAll = (way: Guard) => ({
  rows: domains.map((d) => {
    const { outcome, fit } = guard(d, way)
    return { cells: [domainNames[d], conditions[d], outcome], fit }
  }),
  result: guardResults[way],
})

/* 自分のアプリの確認 */
export type Trait = 'limit' | 'race' | 'screen' | 'outside' | 'deadline' | 'schema'
export interface Inspection {
  trait: string
  look: string
  code: string
  lang: 'sql' | 'sh' | 'txt'
  title: string
  table?: { label: string; columns: string[]; rows: string[][] }
  output?: string[]
  read: string
  links: string[]
}
const query = (name: 'limit' | 'outside' | 'deadline') => {
  const { sql, columns, rows } = data.checks[name]
  return { code: sql, lang: 'sql' as const, table: { label: '練習用のデータベースで実行した結果', columns, rows } }
}
export const inspections: Record<Trait, Inspection> = {
  limit: {
    trait: '数や組み合わせに上限がある',
    look: '上限を超えた行を数える',
    ...query('limit'),
    title: '確定した予約が定員を超えたイベント',
    read: 'イベントID 7は、定員3人に対して予約が4件入っています。行が表示されたら、その予約を保存した処理を調べます。予約が入った後で定員を減らした場合や、修正済みの不具合で保存された場合もあります。同じ組み合わせが2件ないかは、第38章のSQLで調べます。',
    links: ['38/4', '40/1'],
  },
  race: {
    trait: '2つ以上の処理が、同じデータを変更する',
    look: '保存する処理をすべて探し、ロックの中にあるかを調べる',
    code: data.checks.race.command,
    lang: 'sh',
    title: 'Railsアプリのディレクトリで実行するコマンド',
    output: data.checks.race.output,
    read: 'この結果だけでは、保存する行がロックの中にあるかどうかは分かりません。3つのファイルを開くと、申し込み、仮予約、仮予約の確定のどれも、with_lock のブロックの中で保存していました。ブロックの外で保存する行が見つかったら、同時に実行したときの動作をテストします。',
    links: ['41/4', '42/0'],
  },
  screen: {
    trait: '画面を開いてから保存するまでに、ほかの人が同じデータを変更できる',
    look: '古い画面から保存した内容で、上書きされるかを試す',
    code: '1. 2つのタブで、同じデータの編集画面を開く\n2. 1つ目のタブで1つの項目を変更し、保存する\n3. 2つ目のタブは再読み込みせずに、別の項目を変更して保存する',
    lang: 'txt',
    title: 'ステージング環境で行う操作',
    read: '予約サービスのイベントの案内では、3で409を返し、最新の内容を表示します。2で変更した内容が元に戻ったら、画面を開いたときの lock_version を比べていません。承認の画面を調べるときは、別のブラウザで申請者としてログインし、2で金額を変更します。3で承認のボタンを押し、エラーになることを確認します。',
    links: ['41/1'],
  },
  outside: {
    trait: 'メールや、ほかのサービスへのリクエストを送信する',
    look: '送信が終わっていない行と、その古さを調べる',
    ...query('outside'),
    title: '送信が終わっていないメール',
    read: '2027年8月18日9時に実行した結果です。UTCの8月16日9時、日本時間の18時から、1件が送信待ちのままです。予約サービスのジョブは1分ごとに動き、失敗しても3時間以内に5回まで送信します。それより古い行が残っていたら、ジョブが止まっていないか、5回とも失敗していないかを調べます。送信の記録を保存するテーブルがなければ、先に作ります。',
    links: ['56/4', '57/3'],
  },
  deadline: {
    trait: '期限を過ぎると、状態が変わる',
    look: '期限を過ぎたのに、状態が変わっていない行を数える',
    ...query('deadline'),
    title: '期限を過ぎた仮予約',
    read: '期限を過ぎた仮予約が1件残っています。予約サービスは期限内の仮予約だけを数えるので、この行は席を使いません。状態を変える処理が動くまで在庫や席が戻らないアプリなら、その間は誰にも販売できません。',
    links: ['58/0', '102/0'],
  },
  schema: {
    trait: '公開中のアプリが使うテーブルを変更する',
    look: '変更後のテーブルで、公開中のバージョンを動かす',
    code: '1. 本番環境で動いているコミットをステージング環境にデプロイし、Pumaを起動する\n2. Pumaを再起動せずに、追加するマイグレーションだけを実行する\n3. 変更したテーブルを使う画面を開き、入力した内容を保存する',
    lang: 'txt',
    title: 'ステージング環境で行う操作',
    read: 'エラーになる画面があれば、本番環境でもデプロイの途中で同じエラーが発生します。カラムの追加、コードの変更、古いカラムの削除を、別のデプロイに分けます。',
    links: ['70/1', '71/1'],
  },
}
export const traits = Object.keys(inspections) as Trait[]
export function plan(chosen: Trait[]) {
  const picked = traits.filter((t) => chosen.includes(t)).map((t) => inspections[t])
  return {
    picked,
    result: picked.length === 1 ? `調べることは「${picked[0].look}」の1つです。` : picked.length ? `調べることは${picked.length}つです。「${picked[0].look}」から始めます。` : '機能に当てはまる性質を選ぶと、調べることと、読み直す節が表示されます。',
  }
}
