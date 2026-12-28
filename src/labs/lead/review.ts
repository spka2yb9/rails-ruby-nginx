import data from '../../../examples/design_review/records.json'
import { failures, type Example, type Stat } from '../windows/trial'
import { dateName } from './calendar'
import { workdays } from './plan'

export const reviewData = data
export const totals = (files: Stat[]) => ({
  files: files.length,
  added: files.reduce((n, f) => n + f.added, 0),
  removed: files.reduce((n, f) => n + f.removed, 0),
})

/* 意見が割れた設計 */
export type Design = keyof typeof data.designs
export type Evidence = 'diff' | 'spec' | 'sql' | 'page'
export const designNames: Record<Design, string> = {
  held: '仮予約を作る案',
  fixed: '仮予約を作る案（修正後）',
  seats: '案内も数える案',
}
interface Claim {
  who: string
  text: string
  /** 資料ごとの、確認できたこと。書いていない資料では確認できない。 */
  seen: Partial<Record<Evidence, string>>
}
const claims: Record<Design, Claim[]> = {
  held: [
    {
      who: '担当A',
      text: '席を数える4か所を変更しなくて済みます',
      seen: { diff: '確認できた。追加したのは waitlist_entry.rb だけ', spec: '4か所を変更していないのに、「案内中の席」の4件が成功した' },
    },
    {
      who: '決済の担当者',
      text: '期限を過ぎてからでも承諾できてしまいます',
      seen: { spec: '確認できた。「期限を過ぎた承諾を受け付けない」が失敗した' },
    },
    {
      who: '決済の担当者',
      text: '支払いのための仮予約を使うのは、きれいではありません',
      seen: { spec: '「マイページに支払いの案内を表示しない」が失敗した', page: '当日の受付で払う人に、支払いの期限を表示している' },
    },
  ],
  fixed: [
    {
      who: '担当A',
      text: '席を数える4か所を変更しなくて済みます',
      seen: { diff: '確認できた。代わりに、confirm とマイページの表示を変更した', spec: '「案内中の席」の4件が成功した' },
    },
    {
      who: '決済の担当者',
      text: '期限を過ぎてからでも承諾できてしまいます',
      seen: { diff: 'confirm の条件に source を加えた', spec: '解決した。「期限を過ぎた承諾を受け付けない」が成功した' },
    },
    {
      who: '決済の担当者',
      text: '支払いのための仮予約を使うのは、きれいではありません',
      seen: { diff: 'マイページの文を、source で「お返事」と「お支払い」に分けた', spec: '「マイページに支払いの案内を表示しない」が成功した', page: '解決した。返事の期限として表示している' },
    },
  ],
  seats: [
    {
      who: '担当A',
      text: '直す場所が多くて危険です',
      seen: { diff: '4か所を変更している。直し忘れに気づけるかどうかは分からない', spec: '4か所のそれぞれに、対応するテストがある' },
    },
    {
      who: '担当A',
      text: '申し込みが遅くなります',
      seen: { sql: 'SQLは1本増えた。何ミリ秒増えるかは測っていない' },
    },
  ],
}
/** テーブル名とバッククォートを省いて、SQLを短く表示する。 */
const brief = (sql: string) => sql.replace(/`\w+`\.(?=[`*])/g, '').replace(/`/g, '')

export function openEvidence(design: Design, evidence: Evidence) {
  const got = data.designs[design]
  const { files, added, removed } = totals(got.files)
  const all: Example[] = [...got.seat, ...got.accept]
  const failed = failures(all).length
  const result = {
    diff: `変更したファイルは${files}個です。${added}行を追加し、${removed ? `${removed}行を削除しました。` : '削除した行はありません。'}`,
    spec: failed ? `${all.length}件のうち${failed}件が失敗しました。` : `${all.length}件とも成功しました。`,
    sql: `森さんの申し込み1回で発行されたSQLは、トランザクションの開始とコミットを除いて${got.sql.length}本です。`,
    page: got.labels.length ? `青木さんのマイページに「${got.labels[0]}」と表示されました。` : 'マイページの予約の一覧に、青木さんの予約はありません。',
  }[evidence]
  return {
    got,
    sql: got.sql.map(brief),
    labels: got.labels as string[],
    claims: claims[design].map((c) => ({ ...c, found: c.seen[evidence] })),
    result,
    bad: evidence === 'spec' && failed > 0,
  }
}

/* 指摘と提案 */
export type Written = 'none' | 'fix' | 'why'
export type Naming = 'open' | 'must'
const steps = { none: 'first', fix: 'only_hold', why: 'both' } as const
const why =
  '案内中の席に、ほかの人の仮予約が入ります。「ほかの人の仮予約を受け付けない」のテストが失敗しています。席を数えている場所は試作のときと同じように grep -rn holding_seat app で検索できます。案内中の人を数えていない場所が残っていないか、確認してください。'
export interface Post {
  who: string
  text: string
}
/** コメントと修正の1往復に、1営業日かかると仮定する。プルリクエストは8月9日に出し、席の案内は8月10日までに終える。 */
const opened = '2027-08-09'
export const mergeLimit = '2027-08-10'
export function reviewRound(written: Written, naming: Naming) {
  const step = steps[written]
  const posts: Post[] = [
    { who: '担当A', text: '残席数と申し込みで、案内中の人も数えるようにしました。テストはまだ2件失敗しています。ここまでの確認をお願いします。' },
    ...(written === 'fix'
      ? [{ who: 'レビュアー', text: 'Event#hold! でも seats_taken を使ってください。' }]
      : []),
    ...(written === 'why'
      ? [
          { who: 'レビュアー', text: why },
          { who: '担当A', text: '検索したら、hold! のほかに confirm も案内中の人を数えていませんでした。2か所とも修正しました。' },
        ]
      : []),
    ...(written === 'none'
      ? []
      : naming === 'must'
        ? [{ who: 'レビュアー', text: 'seats_taken より occupied_seats のほうが分かりやすいです。変更するまで承認しません。' }]
        : [
            { who: 'レビュアー', text: '提案です。seats_taken は occupied_seats という名前も考えられます。どちらにするかは任せます。' },
            { who: '担当A', text: 'seats_left と並べて読めるので、今の名前にします。' },
          ]),
    ...(written === 'fix'
      ? [{ who: '担当A', text: 'hold! を修正しました。テストがもう1件失敗しています。どこを直せばよいですか。' }]
      : []),
  ]
  const tests: Example[] = data.steps[step].seat
  const failed = failures(tests)
  const rounds = { none: 0, fix: 2, why: 1 }[written] + (written !== 'none' && naming === 'must' ? 1 : 0)
  const merged = workdays[workdays.indexOf(opened) + rounds]
  const late = merged > mergeLimit
  const sum = failed.length ? `テストは4件のうち${failed.length}件が失敗しています。` : 'テストは4件とも成功しました。'
  return {
    step,
    posts,
    tests,
    renamed: data.steps.rename.files,
    rounds,
    merged,
    late,
    good: written !== 'none' && !late && !failed.length,
    result:
      written === 'none'
        ? sum
        : `このコメントに対応した後${failed.length ? 'も' : ''}、${sum}` +
          (late
            ? `コメントと修正が${rounds}往復するので、マージできるのは${dateName(merged)}です。席の案内の期限の8月10日を過ぎます。`
            : 'コメントと修正は1往復で済み、席の案内の期限の8月10日にマージできます。'),
  }
}

/* 後輩との調査 */
export type Taught = 'answer' | 'steps'
export type Caller = 'first' | 'second'
export interface Query {
  sql: string
  columns: string[]
  rows: string[][]
}
export const callers: Record<Caller, { at: string; who: string }> = {
  first: { at: '15時', who: '会員ID 412の参加者' },
  second: { at: '17時', who: '会員ID 430の参加者' },
}
const { first, second } = data.inquiries
const cure = 'ご登録のメールアドレスに、確認メールを送れていませんでした。新しいメールアドレスに変更し、もう一度お送りしました。'
interface Study {
  stops: { name: string; lines?: string[]; tone?: 'good' | 'bad' }[]
  queries: Query[]
  memo: string
  reply: string
  result: string
  good: boolean
}
const names = ['予約', '送信予定', '送信の結果'] as const
const stopsOf = (seen: Partial<Record<(typeof names)[number], { lines: string[]; tone: 'good' | 'bad' }>>) => names.map((name) => ({ name, ...seen[name] }))
export function investigate(taught: Taught, caller: Caller): Study {
  if (taught === 'answer')
    return caller === 'first'
      ? {
          stops: stopsOf({ 送信の結果: { lines: [`failed の行が${first.failed.rows.length}件`], tone: 'bad' } }),
          queries: [first.failed],
          memo: 'メールが届かないときは、outbound_messages の failed の行を探す。宛先を本人に確認し、もう一度送る。',
          reply: cure,
          result: '確認メールが届きました。担当Aのメモには、先輩が見つけた答えだけが残っています。',
          good: true,
        }
      : {
          stops: stopsOf({ 送信の結果: { lines: [`failed の行は${second.failed.rows.length}件`], tone: 'good' } }),
          queries: [second.failed],
          memo: 'failed の行はない。送信に失敗したメールはないので、本人が見落としている。',
          reply: '確認メールは送信済みです。迷惑メールのフォルダもご確認ください。',
          result: '予約が登録されていないことに気づかず、「送信済みです」と返信しました。',
          good: false,
        }
  return caller === 'first'
    ? {
        stops: stopsOf({
          予約: { lines: [`予約番号${first.booking.rows[0][0]}`, first.booking.rows[0][1]], tone: 'good' },
          送信予定: { lines: [`${first.message.rows.length}件`], tone: 'good' },
          送信の結果: { lines: [first.message.rows[0][2]], tone: 'bad' },
        }),
        queries: [first.booking, first.message],
        memo: '予約、送信予定、送信の結果の順番に調べた。予約がなければ、メールを送る処理はまだ動いていない。',
        reply: cure,
        result: '確認メールが届きました。担当Aのメモには、調べた順番と理由が残っています。',
        good: true,
      }
    : {
        stops: stopsOf({ 予約: { lines: ['0件'], tone: 'bad' } }),
        queries: [second.booking],
        memo: '予約がない。メールの前で止まっているので、電話を受けた主催者に確認する。',
        reply: 'お申し込みの登録が終わっていませんでした。主催者に確認し、先ほど登録しました。確認メールをお送りしています。',
        result: '最初の検索で、予約が登録されていないことが分かりました。締め切りの前に登録できました。',
        good: true,
      }
}

/* オンコールの引き継ぎ */
export type Item = 'files' | 'history' | 'normal' | 'look' | 'stop' | 'manual' | 'call'
export const itemNames: Record<Item, string> = {
  files: '変更したファイルの一覧',
  history: '設計を決めた経緯',
  normal: '正常なときの動作',
  look: '最初に見るSQL',
  stop: '止める方法',
  manual: '自動ではできないこと',
  call: '連絡する相手と条件',
}
const [wrong, right] = data.handover
export const wrongError = wrong.error!
export const offers: Query = { sql: right.sql, columns: right.columns!, rows: right.rows! }
const ask = '前の担当者に電話する'
export const situations: { text: string; needs: Item[]; does: string }[] = [
  { text: '409のレスポンスが、いつもの3倍に増えた', needs: ['normal'], does: '500が増えていないことを確認し、そのまま様子を見る' },
  { text: '青木さんから「いつまでに返事をすればよいですか」と問い合わせが届いた', needs: ['look'], does: '8月18日18時までと答える' },
  { text: '主催者から「雨の予報なので、案内を止めたい」と電話があった', needs: ['stop'], does: '新しい案内を止め、送った案内は承諾できることを伝える' },
  { text: '返事の期限を過ぎたのに、次の人に案内されていない', needs: ['manual'], does: '受付担当に、画面のボタンで次の人に案内してもらう' },
  { text: '定員3人に対して、予約が4件ある', needs: ['stop', 'call'], does: '案内を止め、決済の担当者と主催者に電話する' },
]
export function handOver(items: readonly Item[], tried: boolean) {
  const query = tried ? right : wrong
  const rows = situations.map((s) => {
    const written = s.needs.every((n) => items.includes(n))
    const fit = written && (tried || !s.needs.includes('look'))
    return { text: s.text, fit, does: fit ? s.does : written ? `SQLが ERROR 1054 になる。${ask}` : ask }
  })
  const can = rows.filter((r) => r.fit).length
  return {
    sql: query.sql,
    rows,
    can,
    result:
      can === rows.length
        ? `${rows.length}つの状況のすべてに、引き継ぎ文だけで対応できます。`
        : can
          ? `引き継ぎ文だけで対応できるのは、${rows.length}つの状況のうち${can}つです。`
          : `${rows.length}つの状況のどれにも、引き継ぎ文だけでは対応できません。`,
  }
}
