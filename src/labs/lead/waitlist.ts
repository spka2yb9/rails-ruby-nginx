import data from '../../../examples/waitlist/records.json'
import { lanes, type Turn } from '../timeline'
import { dateName } from './calendar'

export const waitlistData = data

/** '2027-08-18 18:20' を「8月18日18時20分」にする。 */
export const timeName = (at: string) => {
  const [hour, minute] = at.slice(11).split(':').map(Number)
  return `${dateName(at.slice(0, 10))}${hour}時${minute ? `${minute}分` : ''}`
}
const START = Date.parse('2027-08-16T18:00Z')
const HOUR = 3_600_000
/** 8月16日18時から数えた時間。締め切りの8月20日18時は96になる。 */
export const hoursOf = (at: string) => (Date.parse(at.replace(' ', 'T') + 'Z') - START) / HOUR
export const atHours = (hours: number) => new Date(START + Math.round(hours * 60) * 60_000).toISOString().slice(0, 16).replace('T', ' ')
export const CLOSE = 96
export const span = (hours: number) => {
  const minutes = Math.round(hours * 60)
  return [minutes >= 60 && `${Math.floor(minutes / 60)}時間`, (minutes % 60 || !minutes) && `${minutes % 60}分`].filter(Boolean).join('')
}
const people: Record<string, string> = { 伊藤: '伊藤さん', '青木 葵': '青木さん', 森: '森さん' }
const nameOf = (name: string) => people[name] ?? '別の参加者'
const confirmed = (rows: { id: number; name: string; status: string }[]) => rows.filter((r) => r.status === 'confirmed')

/* 順番と返事の期限 */
export type Rule = 'merged' | 'until_moved' | 'waiting'
export type Scene = 'expired' | 'held' | 'alone'
const operations: Record<string, string> = {
  '伊藤/cancel': '伊藤さんが予約番号1をキャンセルする',
  'other/book': 'キャンセル待ちに登録していない参加者が、募集ページから申し込む',
  'staff/next': '受付担当が「次の人に案内する」ボタンを押す',
  '森/accept': '森さんが案内を承諾する',
  'holder/hold': 'ある参加者が仮予約する。支払いの期限は12時15分',
  '青木/join': '青木さんがキャンセル待ちに登録する',
  '青木/accept': '青木さんが案内を承諾する',
}
interface Step {
  who: string
  act: string
  seats: number
  result: string | boolean
  offered: string[]
}
function outcome(step: Step, booked?: number) {
  const offered = step.offered.map((n) => `${nameOf(n)}に案内した`).join('、')
  if (step.act === 'cancel') return offered || 'キャンセルした'
  if (step.act === 'next') return offered || '空席がないので、誰にも案内できない'
  if (step.act === 'hold') return '仮予約した'
  if (step.act === 'join') return '登録した'
  if (step.result === true || step.result === 'ok') return `予約番号${booked}が確定した`
  return step.result === false ? '案内されていないので、承諾できない' : `${step.result} のエラーを返した`
}
const seatResults: Record<Rule, Record<Scene, string>> = {
  merged: {
    expired: '返事の期限が過ぎた席に、キャンセル待ちに登録していない参加者の予約が入りました。待っていた森さんには案内できません。',
    held: '仮予約の期限が過ぎた席に、キャンセル待ちに登録していない参加者の予約が入りました。待っていた青木さんには案内できません。',
    alone: 'ほかに待っている人がいないので、期限が過ぎた席は募集ページから予約できます。',
  },
  until_moved: {
    expired: '期限を過ぎた後も満席として扱ったので、次に待っていた森さんが予約できました。',
    held: '仮予約の期限切れは数えていないので、待っていた青木さんより先に、別の参加者の予約が入りました。',
    alone: '次に待っている人がいないのに、満席のエラーを返しました。受付担当がボタンを押すまで、この席は誰も予約できません。',
  },
  waiting: {
    expired: '待っている人がいる間は新しい申し込みを受け付けないので、森さんが予約できました。',
    held: '仮予約の期限が切れた席も、待っていた青木さんが予約できました。',
    alone: 'ほかに待っている人がいないので、期限が過ぎた席は募集ページから予約できます。',
  },
}
export function playSeat(rule: Rule, scene: Scene) {
  const got = data.rules.find((r) => r.rule === rule && r.scene === scene)!
  const winner = confirmed(got.reservations)[0]
  const good = !!winner && !got.entries.some((e) => e.state === 'waiting')
  const actions = (id: number) =>
    got.history
      .filter((h) => h.id === id)
      .map((h) => h.action)
      .join(' → ')
  // 案内されなかった人は、席が移った順番には入らない。
  const stops: { name: string; lines: string[]; tone: 'good' | 'bad' | 'wait' }[] = [
    { name: '予約番号1', lines: scene === 'held' ? ['支払わなかった参加者', 'held'] : ['伊藤さん', actions(1)], tone: 'wait' },
    ...got.entries.flatMap((e, i) =>
      e.until
        ? [
            {
              name: `キャンセル待ちの${i + 1}番目`,
              lines: [nameOf(e.name), ['waiting', 'offered', ...(e.state === 'offered' ? [] : [e.state])].join(' → '), `返事の期限は${timeName(e.until)}`],
              tone: e.state === 'accepted' ? ('good' as const) : ('wait' as const),
            },
          ]
        : [],
    ),
    winner
      ? { name: `予約番号${winner.id}`, lines: [nameOf(winner.name), actions(winner.id)], tone: good ? 'good' : 'bad' }
      : { name: '空いた席', lines: ['予約なし'], tone: 'bad' },
  ]
  return {
    stops,
    rows: got.steps.map((s) => [timeName(s.at), operations[`${s.who}/${s.act}`], `${s.seats}席`, outcome(s, winner?.id)]),
    result: seatResults[rule][scene],
    good,
  }
}
/** 案内中の青木さんが募集ページからも申し込んだ場合。マージしたコードと、修正したコードを比べる。 */
export function ownBooking(code: 'merged' | 'fixed') {
  const got = data.own.find((o) => o.code === code && o.scene === 'page')!
  const step = (act: string) => got.steps.find((s) => s.who === '青木' && s.act === act)!
  const says = ({ result }: { result: string | boolean }) =>
    result === true || result === 'ok' ? `予約番号${confirmed(got.reservations)[0].id}が確定する` : `${String(result).replace('ActiveRecord::', '')} のエラーになる`
  return [says(step('book')), says(step('accept')), `${step('accept').seats}席`]
}

/* 同時の操作 */
export type Overlap = 'next' | 'booking' | 'cancels'
export type RowLock = 'none' | 'entry' | 'event'
export const overlapLanes: Record<Overlap, string[]> = {
  next: ['青木さんの承諾（17時59分59秒）', '受付担当のボタン（18時0分1秒）'],
  booking: ['青木さんの承諾（17時59分59秒）', '別の参加者の申し込み（18時0分1秒）'],
  cancels: ['伊藤さんのキャンセル（18時）', '別の参加者のキャンセル（18時）'],
}
export const overlapStarts: Record<Overlap, string> = {
  next: '青木さんは案内中で、次に森さんが待っています。',
  booking: '青木さんは案内中です。ほかに待っている人はいません。',
  cancels: '青木さん、森さんの順番に待っています。',
}
const idOf = (sql: string) => Number(/\bid = (\d+)/.exec(sql)?.[1])
const waiter = (id: number) => ['', '青木さん', '森さん'][id]
const describe = (turns: Turn[]) => (t: Turn, i: number) => {
  const { sql, state } = t
  const wait = state === 'waiting'
  const has = (...words: string[]) => words.every((w) => sql.includes(w))
  if (sql === 'BEGIN') return 'トランザクションを開始しました。'
  if (sql === 'COMMIT') return 'コミットし、ロックを解放しました。'
  if (sql === 'ROLLBACK') return 'ロールバックしました。この処理の変更は残りません。'
  if (state === 'refused')
    return sql.startsWith('UPDATE') ? 'MySQLがデッドロックを検出し、この処理をロールバックしました。' : '青木さんへの案内メールは相手が保存しているので、重複エラーになりました。'
  if (has('FROM events')) {
    const again = turns.slice(0, i).some((p) => p.who === t.who && p.sql === sql && p.state !== 'waiting')
    return wait ? '相手がイベントの行をロックしているので、解放されるまで待ちます。' : again ? 'イベントの行は、すでにこの処理がロックしています。' : 'イベントの行をロックしました。'
  }
  if (has('FROM reservations', 'FOR UPDATE')) return `予約番号${idOf(sql)}の行をロックしました。キャンセルする予約の行は、どの条件でもロックします。`
  if (sql.startsWith('UPDATE reservations')) return `予約番号${idOf(sql)}をキャンセル済みに変えました。`
  if (has("SET state = 'accepted'")) return wait ? '青木さんの行は相手がロックしているので、解放されるまで待ちます。' : '青木さんの案内を accepted に変えました。'
  if (has("SET state = 'offered'")) return `${waiter(idOf(sql))}を案内中に変え、返事の期限を保存しました。`
  if (has("SET state = 'expired'") || has("state = 'offered'", 'FOR UPDATE')) {
    if (wait) return '期限を過ぎた案内を探しています。相手が行をロックしているので、解放されるまで待ちます。'
    // この後で青木さんの行を変えたかどうかは、森さんを案内中に変えたかどうかで分かる。
    const found = turns.some((p) => p.who === t.who && p.sql.includes("SET state = 'offered'") && idOf(p.sql) === 2) && turns.some((p) => p.sql.includes("'accepted'"))
    // UPDATE と FOR UPDATE は、条件に合わない行も、調べた行をロックしたままにする。
    const blocks = turns.some((p) => p.who !== t.who && p.sql === sql && p.state === 'waiting')
    if (!found) return `期限を過ぎた案内を探しました。該当する行はありません${blocks ? 'が、調べた行はロックしたままです' : ''}。`
    return sql.startsWith('SELECT') ? '期限を過ぎた青木さんの行をロックしました。' : '期限を過ぎた青木さんの案内を expired に変えました。'
  }
  if (has('FROM waitlist_entries WHERE id = 1')) return has('FOR UPDATE') ? '青木さんの行をロックしました。まだ期限内です。' : '青木さんの案内を読み取りました。まだ期限内です。'
  if (has('COUNT(*) FROM reservations')) return '確定した予約と、期限内の仮予約を数えました。'
  if (has('COUNT(*) FROM waitlist_entries')) return '期限内の案内を数えました。'
  if (has('SELECT 1 AS one')) return '待っている人がいるかどうかを調べました。'
  if (has("state = 'waiting' ORDER BY id")) return has('LIMIT 0') ? '空席がないので、次に案内する人は選びません。' : '空席の数だけ、先に登録した人を選びました。'
  if (has('INTO reservations')) return `${has("'青木 葵'") ? '青木さん' : '別の参加者'}の予約を追加しました。`
  return has("'seat_offered'") ? '案内メールの送信予定を保存しました。' : '予約確認メールの送信予定を保存しました。'
}
/** 日時を除いても意味が変わらない部分を省く。 */
const short = (sql: string) =>
  sql
    .replace(/\bwaitlist_entries\.(?=[a-z])/g, '')
    .replace(/, updated_at = '[^']+'/g, '')
    .replace(/, '2027-08-\d\d [\d:]+', '2027-08-\d\d [\d:]+'/, '')
    .replace(/\breservations\.(?=[a-z])/g, '')
const overlapResults: Record<Overlap, Record<RowLock, string>> = {
  next: {
    none: '定員1人に対して、青木さんの予約と森さんへの案内で2人分になりました。森さんも承諾すれば、予約は2件になります。',
    entry: '期限の前に承諾した青木さんの処理が、デッドロックのエラーになりました。',
    event: '受付担当の処理は、青木さんの承諾がコミットされるまで待ちました。青木さんの予約だけが残り、森さんには案内していません。',
  },
  booking: {
    none: '定員1人のイベントに、予約が2件できました。',
    entry: '申し込みの処理は、青木さんの承諾がコミットされるのを待たずに空席を数えました。定員1人のイベントに、予約が2件できています。',
    event: '申し込みの処理は、青木さんの承諾がコミットされてから空席を数えました。別の参加者には満席のエラーを返します。',
  },
  cancels: {
    none: '2つの処理がどちらも青木さんを選びました。後の処理は案内メールの重複エラーになり、キャンセルもロールバックされました。',
    entry: '後の処理は、先の処理がコミットされるまで待ってから森さんを選びました。2人に1席ずつ案内しています。',
    event: '後のキャンセルは、先のキャンセルと案内がコミットされるまで待ちました。2人に1席ずつ案内しています。',
  },
}
export function runOverlap(overlap: Overlap, lock: RowLock) {
  const got = data.overlaps.find((o) => o.overlap === overlap && o.lock === lock)!
  const turns = (got.beats as Turn[]).map((t) => ({ ...t, sql: short(t.sql) }))
  const booked = confirmed(got.reservations).map((r) => `${nameOf(r.name)}（予約番号${r.id}）`)
  const offered = got.entries.filter((e) => e.state === 'offered').map((e) => nameOf(e.name))
  const capacity = overlap === 'cancels' ? 2 : 1
  const failed = got.results.some((r) => r !== 'ok' && r !== 'Reservation::Conflict')
  return {
    beats: lanes(turns, describe(turns)),
    rows: [[`${capacity}人`, booked.join('、') || 'なし', offered.join('、') || 'なし', `${booked.length + offered.length}人分`]],
    result: overlapResults[overlap][lock],
    good: !failed && booked.length + offered.length <= capacity,
  }
}

/* 段階的なデプロイ */
export type Version = 'old' | 'new'
export const versionNames: Record<Version, string> = { old: '前のバージョン', new: '新しいバージョン' }
export function rollOut(enabled: boolean, web: Version, job: Version) {
  const got = data.rollout.find((r) => r.enabled === enabled && r.web === web && r.job === job)!
  const count = (state: string) => got.messages.filter((m) => m.state === state).length
  const booked = confirmed(got.reservations)
  const numberOf = (name: string) => `予約番号${booked.find((r) => r.name === name)!.id}が確定した`
  const rows: { cells: string[]; fit: boolean }[] = [
    { cells: ['18時 app01', '伊藤さんが予約番号1をキャンセルする', enabled ? '青木さんに案内した' : '誰にも案内しない'], fit: true },
    {
      cells: ['18時5分 app03', '別の参加者が募集ページから申し込む', got.booked === 'ok' ? numberOf('参加者5') : `${got.booked} のエラーを返した`],
      fit: !(enabled && got.booked === 'ok'),
    },
    ...(enabled ? [{ cells: ['20時 app01', '青木さんが案内を承諾する', numberOf('青木 葵')], fit: true }] : []),
    {
      cells: ['20時1分 job01', '送信予定のメールを送信する', got.sent === 'ok' ? `${count('sent')}件を送信した` : `NoMethodError で停止した。未送信は${count('pending')}件`],
      fit: got.sent === 'ok',
    },
  ]
  const over = booked.length > 1
  const stopped = got.sent !== 'ok'
  return {
    rows,
    booked: booked.length,
    good: !over && !stopped,
    result: !enabled
      ? `${web === 'new' && job === 'new' ? '4台とも新しいバージョンですが、無効なので' : 'バージョンが混ざっていても、'}今までと同じ動作です。空いた席は、先に申し込んだ人が予約します。`
      : over
        ? `app03 が案内中の席を数えないので、定員1人のイベントに予約が${booked.length}件できました。${stopped ? 'job01 も停止し、メールを1件も送信していません。' : ''}`
        : stopped
          ? '予約は1件です。ただし job01 が停止し、案内メールも予約確認メールも送信していません。'
          : '別の参加者には満席のエラーを返し、案内した青木さんの予約が確定しました。',
  }
}

/* 障害と復旧 */
export type Order = 'keep' | 'before' | 'after'
const LIMIT = hoursOf(data.outage.mails.keep.until)
/** 期限を過ぎた後、受付担当が最初にボタンを押す時刻。画面を開くのは毎日18時20分。 */
const nextPress = (limit: number) => Math.ceil((limit - 1 / 3) / 24) * 24 + 1 / 3
const weekdays = '日月火水木金土'
const limitText = (at: string) => {
  const day = new Date(at.slice(0, 10))
  return `${day.getUTCFullYear()}年${day.getUTCMonth() + 1}月${day.getUTCDate()}日（${weekdays[day.getUTCDay()]}）${Number(at.slice(11, 13))}:${at.slice(14)}`
}
/** 案内メールを送信し直す時刻と期限によって、青木さんと、次の森さんが返事できる時間を求める。 */
export function recover(sentAt: number, order: Order) {
  const longer = Math.min(sentAt + 48, CLOSE)
  const saved = order === 'keep' ? LIMIT : longer
  const written = order === 'before' ? longer : LIMIT
  const next = nextPress(saved)
  const aoki = saved - sentAt
  const mori = Math.min(48, Math.max(0, CLOSE - next))
  const { mail } = data.outage.mails.keep
  return {
    aoki,
    mori,
    next,
    saved: atHours(saved),
    written: atHours(written),
    letter: {
      from: '天体観測会の受付 <booking@events.example.com>',
      to: [mail.to],
      subject: mail.subject,
      body: mail.text.replace(limitText(data.outage.mails.keep.until), limitText(atHours(written))),
    },
    good: order !== 'after',
    result:
      order === 'keep'
        ? `青木さんが返事できる時間は${span(aoki)}で、約束した2日より${span(48 - aoki)}短くなります。森さんに残る時間は${span(mori)}です。`
        : order === 'before'
          ? `青木さんは2日考えられます。青木さんから返事がなければ、${mori ? `森さんに残る時間は${span(mori)}です。` : '森さんには締め切りまでに案内できません。'}`
          : `青木さんのメールには、延ばす前の期限が書かれています。残り${span(written - sentAt)}だと考えるので、延ばした分は使われません。`,
  }
}

/* 効果の確認 */
export type Days = 1 | 2
const orderName = (who: number) => ['', '青木さん', '森さん'][who] ?? `${who}番目の人`
export function measure(days: Days, auto: boolean) {
  const got = data.effect.find((e) => e.days === days && e.auto === auto)!
  type Offer = { who: number; from: string; to: string; got: boolean; late?: number }
  let idle = 0
  const seats = got.seats.map((seat, n) => {
    const spans: { name: string; from: number; to: number; tone: 1 | 2 | 4 }[] = []
    const offers = seat.offers as Offer[]
    offers.forEach((o, i) => {
      const [from, to] = [hoursOf(o.from), hoursOf(o.to)]
      spans.push({ name: `${orderName(o.who)}の返事を待つ`, from, to, tone: 2 })
      const end = i + 1 < offers.length ? hoursOf(offers[i + 1].from) : CLOSE
      if (o.got) spans.push({ name: '予約が確定', from: to, to: CLOSE, tone: 1 })
      else if (end > to) {
        spans.push({ name: '誰にも案内していない', from: to, to: end, tone: 4 })
        idle += end - to
      }
    })
    return { name: n ? `${timeName(seat.freed)}に空いた席` : '伊藤さんの席', spans, offers }
  })
  const late = seats.flatMap((s) => s.offers.filter((o) => o.late))
  return {
    seats,
    booked: got.booked,
    total: got.seats.length,
    presses: got.presses,
    idle,
    late,
    rows: seats.flatMap((s) =>
      s.offers.map((o) => [
        s.name,
        orderName(o.who),
        timeName(o.from),
        o.got
          ? `${timeName(o.to)}に承諾`
          : `${hoursOf(o.to) >= CLOSE ? '締め切りまで返事がない' : `${timeName(o.to)}に期限切れ`}${o.late ? `。返事には${span(o.late / 60)}かかる` : ''}`,
      ]),
    ),
    result: `空いた${got.seats.length}席${got.booked === got.seats.length ? 'すべて' : `のうち、${got.booked}席`}に予約が入りました。誰にも案内していなかった時間は合計${span(idle)}です。${
      late.some((o) => o.who === 2) ? '森さんの返事は、期限に間に合いませんでした。' : ''
    }`,
  }
}
export const report = {
  from: '予約サービスの開発チーム',
  to: ['夜の天体観測会の主催者'],
  subject: 'キャンセル待ちの結果と、9月の設定（8月23日）',
  body: [
    '夜の天体観測会のキャンセル待ちについてお知らせします。',
    '結果\nキャンセルで空いた3席のうち、2席に予約が入りました。残りの1席は8月19日に案内した方から、締め切りまでにお返事がありませんでした。',
    'メールの遅れ\nメールの配信サービスが停止し、1人目の方への案内メールが15時間遅れました。今後は、5回送信しても届かないメールがあれば、すぐに担当者へ通知します。',
    '決めていただきたいこと\n9月18日の月の観測会で、返事の期限を2日のままにするか、1日にするかを選んでください。期限が過ぎた席は、9月から自動で次の方に案内します。8月と同じキャンセルで試すと、1日なら3席とも予約が入りました。8月にご案内しなかった方のお返事は、仮に決めて計算しています。また、お返事に1日以上かかる方は予約できません。8月に予約した2人のうち1人は、お返事までに39時間40分かかっています。',
    '9月3日の17時までにお返事をください。お返事がなければ、2日のまま公開します。',
  ].join('\n\n'),
}
