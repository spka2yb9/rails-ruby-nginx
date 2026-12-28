import readme from '../../../examples/onboarding/app/README.md?raw'
import records from '../../../examples/onboarding/records.json'
import type { BarRow } from '../../components/Lab'
import { addDays, dateName } from '../lead/calendar'

/** 手順書どおりに実行して出力されたエラーのうち、原因が分かる行 */
const reason = (step: { lines: string[] }, pattern: RegExp) => step.lines.find((l) => pattern.test(l))!.replace(/ \([A-Z][\w:]+\)$/, '')
export const stops = {
  ruby: reason(records.ruby, /^Your Ruby version/),
  env: reason(records.env, /^KeyError/),
  mysql: reason(records.mysql, /^Mysql2/),
}

/* 手順書。担当Cが書き足した手順には、added の語が入っている。 */
const steps = readme.split('\n').flatMap((l) => /^\d+\. (.+)$/.exec(l)?.[1] ?? [])
const added = { ruby: '.ruby-version', mysql: 'MySQL', env: '環境変数' }
export type Fix = 'told' | 'later' | 'self'
const written: Record<Fix, string[]> = { told: [], later: [added.mysql], self: Object.values(added) }
/** 手順書の行。書き足した行に印を付ける */
export function manual(fix: Fix) {
  const isNew = (s: string) => Object.values(added).some((word) => s.includes(word))
  return steps
    .filter((s) => !isNew(s) || written[fix].some((word) => s.includes(word)))
    .map((s, i) => ({ text: `${i + 1}. ${s}`, state: isNew(s) ? ('on' as const) : undefined }))
}

/* 環境の用意。時間は架空の見積もり。エラーで止まるたびに、30分調べてから質問して返事を待つ。 */
export type Ask = 'anyone' | 'one'
const setupParts = (stopped: number, ask: Ask, writing: number) => [
  { name: '手順の実行', value: 2, tone: 0 as const },
  { name: '調べる、返事を待つ', value: stopped * (0.5 + (ask === 'one' ? 0.5 : 2)), tone: 1 as const },
  { name: '手順書の修正', value: writing, tone: 2 as const },
]
const WRITING = 1.5
/** 手順書を直す人ごとの、担当Cと次に加わる人が環境の用意に使う時間 */
export function setup(fix: Fix) {
  const next = 3 - written[fix].length
  const rows: BarRow[] = [
    { label: '担当C', parts: setupParts(3, 'anyone', fix === 'self' ? WRITING : 0) },
    { label: '次に加わる人', parts: setupParts(next, 'anyone', 0) },
  ]
  return { rows, next }
}

/* 担当Cの1週間。手順書はその場で直す。1日は10時から18時までで、12時からの1時間を除く7時間。 */
export type First = 'report' | 'text'
const DAY = 7
const start = '2027-08-16'
export const friday = addDays(start, 4)
/** 土曜日と日曜日を除いて、n営業日後の日付 */
const workday = (n: number) => addDays(start, n + 2 * Math.floor(n / 5))
/** 作業を始めてからの時間を、終わった日時に変える */
function finish(hours: number) {
  const day = Math.ceil(hours / DAY) - 1
  const rest = hours - day * DAY
  const time = 10 + rest + (rest > 2 ? 1 : 0)
  return { day, text: `${dateName(workday(day))} ${Math.floor(time)}時${time % 1 ? '30分' : ''}` }
}
const work: Record<First, number> = { text: 2 + 1 + 0.5, report: 16 + 4 + 6 + 2 }
export function week(ask: Ask, first: First) {
  const before = setupParts(3, ask, WRITING)
  const ready = before.reduce((n, p) => n + p.value, 0)
  const merged = finish(ready + work[first])
  // デプロイは、マージした次の営業日の10時に行う
  const released = workday(merged.day + 1)
  const parts = [
    ...before,
    { name: '最初の変更とレビュー', value: work[first], tone: 3 as const },
    { name: '2つ目の変更', value: Infinity, tone: 4 as const },
  ]
  // 作業を順番に、7時間ずつの日に割り振る
  let at = 0
  const rows: BarRow[] = [0, 1, 2, 3, 4].map((d) => {
    at = 0
    return {
      label: `${dateName(workday(d))}（${'月火水木金'[d]}）`,
      parts: parts.map((p) => {
        const [from, to] = [at, (at += p.value)]
        return { ...p, value: Math.max(0, Math.min(to, (d + 1) * DAY) - Math.max(from, d * DAY)) }
      }),
    }
  })
  const inTime = released <= friday
  return {
    rows,
    ready: finish(ready).text,
    released: `${dateName(released)} 10時`,
    tone: inTime ? ('good' as const) : ('bad' as const),
    result: inTime ? `最初の変更は、${dateName(released)}に本番へ出ました。` : '最初の変更は最初の週に本番へ出せませんでした。',
  }
}

/* 任せ方。やり取りと日付は架空の事例。 */
export const header = ['予約番号', 'イベント名', '開催日時', '名前', 'ステータス', '備考']
const booking = ['2', '夜の天体観測会', '2027-08-21 19:00', '青木 葵', 'confirmed', '']
export type Way = 'name' | 'steps' | 'reason' | 'bounds'
interface Job {
  label: string
  /** 依頼文を書いた時間（分） */
  minutes: number
  request: string[]
  posts: { who: string; text: string }[]
  /** 最初のプルリクエストで足した列の位置と、表示した値 */
  at: number
  source: string
  asked: number
  redo: number
  merged: string
  meeting: string
  fit: boolean
  result: string
}
const what = '予約一覧のCSVに、申し込み経路の列を足してください。'
const why = '主催者が次の案内をどこに出すかを決めるために使います。印刷会社が左から4列目を名前として読み取るので、今ある6つの列の位置は変えないでください。'
const C = '担当C'
const lead = '先輩'
export const jobs: Record<Way, Job> = {
  name: {
    label: '作業名だけ',
    minutes: 5,
    request: [what],
    posts: [
      { who: `${C}（24日）`, text: 'プルリクエストを出しました。申し込みの情報なので、予約番号の隣に置きました。' },
      { who: `${lead}（25日）`, text: '印刷会社が4列目を名前として読み取るので、最後の列にしてください。' },
      { who: `${lead}（27日）`, text: 'api では主催者に伝わりません。表示する名前に変えてください。' },
      { who: `${C}（31日）`, text: '直しました。' },
    ],
    at: 1,
    source: 'api',
    asked: 0,
    redo: 2,
    merged: '8月31日',
    meeting: '使えた',
    fit: true,
    result: '2回やり直して、8月31日にマージしました。どちらも、先輩が依頼文に書かなかった条件です。',
  },
  steps: {
    label: '手順を1行ずつ',
    minutes: 50,
    request: [
      what,
      '1. BookingCsv::HEADER の最後に「申し込み経路」を足す',
      '2. BookingCsv.row の最後に reservation.source を足す',
      '3. テストの期待値を直す',
    ],
    posts: [
      { who: `${C}（24日）`, text: '3つとも終わりました。' },
      { who: `${lead}（24日）`, text: 'マージしました。' },
      { who: '主催者（9月3日）', text: 'api とは何のことですか。' },
      { who: `${C}（9月3日）`, text: '作るときに気になっていました。手順に書いてあったので、このままでよいと思いました。' },
    ],
    at: 6,
    source: 'api',
    asked: 0,
    redo: 1,
    merged: '8月24日',
    meeting: '使えなかった',
    fit: false,
    result: '8月24日にマージしましたが、9月3日の打ち合わせでは、列の値が主催者に伝わりませんでした。',
  },
  reason: {
    label: '目的と守る条件',
    minutes: 15,
    request: [what, why],
    posts: [
      { who: `${C}（24日）`, text: '主催者が見るなら、api では伝わらないと思います。表示する名前は、私が決めてもよいですか。' },
      { who: `${lead}（25日）`, text: 'お願いします。主催者にも見てもらってください。' },
      { who: `${C}（9月2日）`, text: 'プルリクエストを出しました。急ぎではないと思い、別の作業を先に終えました。' },
      { who: `${lead}（9月3日）`, text: '打ち合わせは今日の15時です。すぐにレビューします。' },
    ],
    at: 6,
    source: '案内サイト',
    asked: 1,
    redo: 0,
    merged: '9月3日 14時',
    meeting: '1時間前に間に合った',
    fit: true,
    result: 'やり直しはありません。打ち合わせの日を伝えていなかったので、マージしたのは当日の14時です。',
  },
  bounds: {
    label: '決めてよい範囲も',
    minutes: 20,
    request: [
      what,
      why,
      '表示する名前は担当Cが決め、主催者に見せてから使ってください。',
      '列の順番を変えたくなったときと、8月31日までにプルリクエストを出せそうにないときは、その時点で相談してください。9月3日の打ち合わせで使います。',
    ],
    posts: [
      { who: `${C}（24日）`, text: '表示する名前の案を、主催者に送りました。' },
      { who: '主催者（25日）', text: 'api は「案内サイト」にしてください。ほかは分かります。' },
      { who: `${C}（26日）`, text: '名前の隣に置くと見やすいので、列の順番を変えたいです。印刷会社に影響しますか。' },
      { who: `${lead}（26日）`, text: '影響します。備考の右に、最後の列として足してください。' },
    ],
    at: 6,
    source: '案内サイト',
    asked: 1,
    redo: 0,
    merged: '8月27日',
    meeting: '1週間前に渡した',
    fit: true,
    result: '8月27日にマージしました。列の順番を変えたくなった時点で、担当Cから相談が届いています。',
  },
}
/** 最初のプルリクエストで出力したCSVの、見出しと1行目 */
export function sheet(way: Way) {
  const { at, source } = jobs[way]
  const put = (cells: string[], cell: string) => [...cells.slice(0, at), cell, ...cells.slice(at)]
  return { head: put(header, '申し込み経路'), row: put(booking, source) }
}

/* 1on1。やり取りは架空の事例。 */
export type Question = 'progress' | 'stuck' | 'next' | 'lead' | 'style'
export const questions: Record<Question, { label: string; ask: string; reply: string; action: string; keep: string; leave: string }> = {
  progress: {
    label: '進み具合',
    ask: '作業は進んでいますか。',
    reply: 'はい、順調です。',
    action: 'なし',
    keep: '「順調」',
    leave: 'なし',
  },
  stuck: {
    label: '長く止まった作業',
    ask: 'この1週間で、一番長く止まったのは、何をしているときでしたか。',
    reply: '月曜日から、成功したり失敗したりするテストを調べています。ほかの人は失敗しないので、自分の設定が悪いのだと思い、朝は言えませんでした。',
    action: 'このあと1時間、2人で一緒に調べる',
    keep: '失敗するテストの名前と、2人で調べる時間',
    leave: '「朝は言えなかった」という話',
  },
  next: {
    label: 'やってみたい作業',
    ask: '次にやってみたい作業はありますか。',
    reply: 'デプロイを自分でやってみたいです。見ているだけでは何を確認しているのか分かりませんでした。',
    action: '9月8日のデプロイは担当Cが操作し、先輩が隣で見る',
    keep: 'デプロイの日と、操作する人',
    leave: 'なし',
  },
  lead: {
    label: '先輩に変えてほしいこと',
    ask: '私の頼み方や返事で、変えたほうがよいことはありますか。',
    reply: '夜に届くチャットに、すぐ返したほうがよいのか迷います。',
    action: '先輩は、夜に書いた文章を翌朝に送る',
    keep: '夜のチャットには、翌日に返せばよいこと',
    leave: 'なし',
  },
  style: {
    label: '働き方',
    ask: '働き方で、変えたいことはありますか。',
    reply: '家族の看病があるので、9月の中ごろまで17時に帰りたいです。',
    action: '9月17日まで、17時以降に打ち合わせを入れない',
    keep: '9月17日まで、17時以降は打ち合わせを入れないこと',
    leave: '看病のこと。誰に伝えてよいかを本人に聞く',
  },
}

/* 面接。応募者、質問、評価は架空の事例。 */
export type Interview = 'free' | 'same'
export type Scoring = 'talk' | 'alone'
export const topics = ['曖昧な依頼を具体的にする', '差分の問題を見つけて説明する', '問い合わせの原因を調べる', '作業が止まったときに相談する']
/** 面接官1と面接官2が、それぞれ書いた評価と根拠 */
type Note = [good: boolean, why: string]
const notes: [Note, Note][][] = [
  [
    [[true, '誰がどの場面で使うかを、先に聞いた'], [true, '急ぐ理由も聞いた']],
    [[false, 'すぐに画面の案を3つ話した'], [false, '使う人を聞かなかった']],
  ],
  [
    [[true, '2つの問題を見つけた'], [false, '何が起きるかは、聞かれるまで話さなかった']],
    [[true, '1つの問題を、起きることから説明した'], [true, '直し方も2つ比べた']],
  ],
  [
    [[true, '予約があるかを最初に調べると答えた'], [true, '調べる順番を紙に書いた']],
    [[true, 'メールのログを最初に見ると答えた'], [false, '見つからない場合の次の手順がなかった']],
  ],
  [
    [[true, '1時間で相談した例を話した'], [true, '試したことを添えて聞いていた']],
    [[true, '2日悩んだ後、相談する時間を決めたと話した'], [true, '前の失敗から変えた点を話した']],
  ],
]
export const asked: Record<Interview, { who: string; text: string; about: string; fit: boolean }[]> = {
  free: [
    { who: '面接官1 → 応募者1', text: 'ご家族は、この近くにお住まいですか。', about: '家族に関すること', fit: false },
    { who: '面接官1 → 応募者1', text: 'ふだん、どんな本を読みますか。', about: '愛読書などに関すること', fit: false },
    { who: '面接官2 → 応募者2', text: '「メールが届かない」と連絡が来たら、何から調べますか。', about: topics[2], fit: true },
    { who: '面接官2 → 応募者2', text: '尊敬する人は誰ですか。', about: '尊敬する人物に関すること', fit: false },
  ],
  same: [
    { who: '2人 → 全員', text: '「名簿を見やすくしてほしい」と頼まれたら、最初に何を聞きますか。', about: topics[0], fit: true },
    { who: '2人 → 全員', text: '30行の差分を読んで、気づいたことを話してください。', about: topics[1], fit: true },
    { who: '2人 → 全員', text: '「メールが届かない」と連絡が来たら、何から調べますか。', about: topics[2], fit: true },
    { who: '2人 → 全員', text: '作業が止まったときのことを1つ話してください。誰に、何を伝えましたか。', about: topics[3], fit: true },
  ],
}
export function compare(interview: Interview, scoring: Scoring) {
  const cell = (topic: number, person: number) => {
    // 自由に聞いた面接では、応募者2の「問い合わせの原因を調べる」だけを面接官2が聞いている
    if (interview === 'free' && !(topic === 2 && person === 1)) return []
    const [one, two] = notes[topic][person]
    if (interview === 'free') return [{ who: '面接官2', good: two[0], why: two[1] }]
    return [
      { who: '面接官1', good: one[0], why: one[1] },
      scoring === 'talk' ? { who: '面接官2', good: one[0], why: '面接官1と同じ' } : { who: '面接官2', good: two[0], why: two[1] },
    ]
  }
  const rows = topics.map((name, t) => {
    const cells = [cell(t, 0), cell(t, 1)]
    return { name, cells, fit: cells.every((c) => c.length > 0) }
  })
  const ready = rows.filter((r) => r.fit).length
  const split = rows.flatMap((r) => r.cells).filter((c) => c.length === 2 && c[0].good !== c[1].good).length
  return {
    rows,
    ready,
    split,
    tone: !ready ? ('bad' as const) : scoring === 'alone' ? ('good' as const) : undefined,
    result: !ready
      ? '2人の応募者を同じ観点で比べられる所は、1つもありません。'
      : `4つの観点で、2人の応募者を比べられます。面接官の評価が分かれた所は${split ? `${split}か所です` : 'ありません'}。`,
  }
}
