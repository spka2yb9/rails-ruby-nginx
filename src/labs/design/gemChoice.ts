import calendar from '../../../examples/calendar_file/records.json'
import facts from '../../../examples/gem_facts/records.json'
import release from '../../../examples/gem_release/records.json'
import inquiry from '../../../examples/inquiry_summary/records.json'
import removal from '../../../examples/gem_removal/records.json'

const comma = (n: number) => n.toLocaleString('ja-JP')

export const drafts = [
  { value: 'first', label: '最初のコード' },
  { value: 'fixed', label: '直したコード' },
] as const
export type Draft = (typeof drafts)[number]['value']

// ---- 第0節 自分で書くか ----
export const builders = [
  { value: 'hand', label: '自分で書く' },
  { value: 'gem', label: 'icalendarを使う' },
] as const
export type Builder = (typeof builders)[number]['value']
export const fileOf = (builder: Builder, draft: Draft) => calendar.runs[`${builder}/${draft}`]
export const noteLines = calendar.note
export const calendarSpec = calendar.spec
/** 参加者がファイルを開いた後の予定。fit は、主催者が伝えたい内容と同じかどうか。 */
export function openFile(builder: Builder, draft: Draft) {
  const run = fileOf(builder, draft)
  return [
    {
      label: '東京で開く',
      entries: run.tokyo.map(({ note, ...e }) => ({ ...e, note: note.split('\n') })),
      fit: run.tokyo[0].note === noteLines.join('\n'),
    },
    { label: 'シンガポールで開く', entries: run.singapore, fit: run.singapore[0].time.startsWith('9月4日 19:00') },
    { label: '開始を20:30に変え、もう一度開く', entries: run.moved, fit: run.moved.length === 1 },
    { label: '中止にし、もう一度開く', entries: run.called_off, fit: run.called_off.length === 1 && run.called_off[0].called_off },
  ].map(({ entries, ...scene }) => ({
    ...scene,
    entries: entries.map((e) => ({ ...e, note: Array.isArray(e.note) ? e.note : [] })),
  }))
}
export const describeFile = (builder: Builder, draft: Draft) =>
  draft === 'fixed'
    ? '4つの場面とも、主催者が伝えたい内容で表示されました。'
    : builder === 'hand'
      ? 'お知らせの2行目が消え、シンガポールでも20時と表示され、変更した後は予定が2件になりました。'
      : 'お知らせは2行とも表示されましたが、シンガポールの時刻は20時のままで、変更した後は予定が2件になりました。'

// ---- 第1節 gemの調査 ----
export const candidates = [
  { value: 'icalendar', label: 'icalendar' },
  { value: 'ri_cal', label: 'ri_cal' },
  { value: 'vpim', label: 'vpim' },
] as const
export type Candidate = (typeof candidates)[number]['value']
export const factsOf = (name: string) => facts.candidates.find((c) => c.name === name)!
const day = (date: string) => date.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1年$2月$3日')
/** 2005年から2026年までの、公開したバージョンの数 */
export function releasesOf(name: Candidate) {
  const years: Record<string, number | undefined> = factsOf(name).years
  return Array.from({ length: 22 }, (_, i) => ({ year: 2005 + i, count: years[2005 + i] ?? 0 }))
}
export function gemTable(name: Candidate): string[][] {
  const { version, released, dependencies, owners, licenses, downloads } = factsOf(name)
  return [
    ['最後のリリース', `${day(released)}（${version}）`],
    ['必要とするgem', dependencies.map((d) => d.split(' ')[0]).join('、') || 'なし'],
    ['公開できる人', `${owners}人`],
    ['ライセンス欄', licenses.join('、') || '書かれていない'],
    ['累計ダウンロード', `${comma(downloads)}回`],
  ]
}
export function describeGem(name: Candidate) {
  const years = releasesOf(name).filter((y) => y.count)
  const last = years.at(-1)!
  return `${years[0].year}年から${last.year}年までに${factsOf(name).versions}バージョンを公開し、${last.year}年は${last.count}回です。`
}
export const [gemSize, cubeSize] = facts.size
export const licenseCheck = facts.check

// ---- 第2節 公開直後のバージョン ----
export const makers = [
  { value: 'taken', label: '乗っ取った人' },
  { value: 'fix', label: '作者（急ぐ修正）' },
] as const
export type Maker = (typeof makers)[number]['value']
export const waits = [
  { value: 'none', label: '待たない' },
  { value: 'wait', label: '7日待つ' },
  { value: 'now', label: 'この更新だけ待たない' },
] as const
export type Wait = (typeof waits)[number]['value']
export const updateOf = (maker: Maker, wait: Wait) => release.updates[maker][wait]
export function runUpdate(maker: Maker, wait: Wait) {
  const { command, output, version, ran, html } = updateOf(maker, wait)
  const kept = version === '1.4.0'
  return {
    versions: [
      { version: '1.4.0', note: '2か月前に公開', chosen: kept },
      { version: '1.4.1', note: maker === 'taken' ? '昨日、乗っ取った人が公開' : '2時間前に、作者が公開', chosen: !kept },
    ],
    console: [`$ ${command}`, ...output.filter((l) => /^(Installing|The following|  \*)/.test(l))].join('\n'),
    check:
      maker === 'taken'
        ? { name: '乗っ取った人のコード', outcome: ran ? 'インストール中に実行された' : '実行されていない', fit: !ran }
        : {
            name: '名前に入ったHTMLを文字として表示する修正',
            outcome: html.includes('&lt;b&gt;') ? '入った' : '入っていない',
            fit: html.includes('&lt;b&gt;'),
          },
  }
}
const updateWords: Record<Maker, Record<Wait, string>> = {
  taken: {
    none: '公開の翌日に更新し、乗っ取った人のコードを実行しました。',
    wait: '公開から7日たっていない1.4.1を選ばず、1.4.0のまま使います。',
    now: '待つ設定を今回だけ外したので、乗っ取った人のコードを実行しました。',
  },
  fix: {
    none: '2時間前に公開された修正が、すぐに入りました。',
    wait: '急ぐ修正も、公開から7日たつまで入りません。',
    now: '待つ設定を残したまま、この修正だけをすぐに入れました。',
  },
}
export const describeUpdate = (maker: Maker, wait: Wait) => updateWords[maker][wait]
export const { unpack } = release

// ---- 第3節 配布されたファイルの確認 ----
export const locks = [
  { value: 'false', label: 'ない' },
  { value: 'true', label: 'ある' },
] as const
export type Lock = (typeof locks)[number]['value']
/** 配布サーバーの1.4.0を、不正なコードの入ったファイルに入れ替えた後の bundle install */
export function installSwapped(lock: Lock) {
  const { command, output, ran } = release.swapped[lock]
  return {
    ran,
    console: [`$ ${command}`, ...output].join('\n'),
    result: ran
      ? 'バージョンは同じ1.4.0なのに、不正なコードを実行しました。'
      : 'チェックサムが違うので、インストールする前に止まりました。',
  }
}

// ---- 第4節 ライセンス ----
export const uses = [
  { value: 'own', label: '自社のサーバーで動かす' },
  { value: 'give', label: 'ほかの施設に渡す' },
  { value: 'change', label: 'gemを直して動かす' },
] as const
export type Use = (typeof uses)[number]['value']
const total = facts.licenses.reduce((n, l) => n + l.count, 0)
const apache = facts.licenses.filter((l) => l.names.every((n) => n === 'Apache-2.0')).reduce((n, l) => n + l.count, 0)
const none = 'なし'
const duties: { name: string; count: number; todo: Record<Use, string> }[] = [
  { name: 'MIT、BSD、Ruby', count: total - apache, todo: { own: none, give: '著作権表示とライセンスの全文も渡す', change: none } },
  { name: 'Apache-2.0', count: apache, todo: { own: none, give: 'ライセンスの全文と、NOTICEがあればその内容も渡す', change: none } },
  { name: 'LGPL-3.0', count: 0, todo: { own: none, give: 'ライセンスの全文も渡し、gemの部分を直せるようにする', change: none } },
  { name: 'GPL-3.0', count: 0, todo: { own: none, give: 'アプリ全体を同じライセンスにして渡す', change: none } },
  {
    name: 'AGPL-3.0',
    count: 0,
    todo: {
      own: '組み込むことが「変更」に当たるかを確認する',
      give: 'アプリ全体を同じライセンスにして渡す',
      change: '画面を使う人が、ソースコードを受け取れるようにする',
    },
  },
  { name: '書かれていない', count: 0, todo: { own: '作者に確認する', give: '作者に確認する', change: '作者に確認する' } },
]
/** 使い方ごとに、ライセンスの条件ですること */
export const dutiesOf = (use: Use) => duties.map(({ name, count, todo }) => ({ name, count, todo: todo[use], needed: todo[use] !== none }))
export const gemTotal = total
/** gemの写しと画面が、誰に届くか */
export const copiesOf: Record<Use, { place: string; holds: string[]; by?: string }[]> = {
  own: [
    { place: '自社のサーバー', holds: ['予約サービス', 'gem'] },
    { place: '参加者のブラウザ', holds: ['HTML、CSS、JavaScript'], by: '画面' },
  ],
  give: [
    { place: '自社', holds: ['予約サービス', 'gem'] },
    { place: '相手の施設のサーバー', holds: ['予約サービス', 'gem'], by: '写し' },
    { place: '参加者のブラウザ', holds: ['HTML、CSS、JavaScript'], by: '画面' },
  ],
  change: [
    { place: '自社のサーバー', holds: ['予約サービス', '直したgem'] },
    { place: '参加者のブラウザ', holds: ['HTML、CSS、JavaScript'], by: '画面' },
  ],
}
const useWords: Record<Use, string> = {
  own: '参加者に届くのは画面だけで、gemの写しは渡していません。',
  give: `相手の施設に${total}個のgemの写しも渡すので、ライセンスごとの条件に合わせます。`,
  change: 'gemを直しても、写しを渡さなければ条件はほとんど変わりません。AGPL-3.0だけは変わります。',
}
export const describeUse = (use: Use) => useWords[use]

// ---- 第5節 外部サービス ----
export const letters = [
  { value: 'normal', label: 'ふつうの質問' },
  { value: 'contact', label: '連絡先が入った本文' },
  { value: 'injection', label: '指示が混ざった本文' },
  { value: 'slow', label: 'レスポンスが遅い日' },
  { value: 'error', label: 'エラーの日' },
] as const
export type Letter = (typeof letters)[number]['value']
export const bodyOf = (letter: Letter) => inquiry.bodies[letter]
export const summaryOf = (draft: Draft, letter: Letter) => inquiry.runs[draft][letter]
/** 送った内容から、毎回同じ指示の部分を除く */
const sentBody = (sent: string) => sent.match(/<inquiry>\n(.*)\n<\/inquiry>/)?.[1] ?? sent.split('\n\n')[1]
export function readInquiry(draft: Draft, letter: Letter) {
  const run = summaryOf(draft, letter)
  const { status, seconds } = run.opened
  const summary = (page: { lines: string[] }) => page.lines[0]?.replace('AIによる要約　', '')
  const later = 'later' in run ? summary(run.later) : undefined
  const text = sentBody(run.sent)
  return {
    sent: text,
    rows: [
      { name: '送った名前と連絡先', outcome: /伊藤|@|\d{4}-/.test(text) ? '名前、メールアドレス、電話番号' : 'なし', fit: !/伊藤|@|\d{4}-/.test(text) },
      {
        name: '問い合わせの画面',
        outcome: status !== 200 ? 'エラーになり、本文も読めない' : seconds ? `開くまで${seconds}秒待つ` : 'すぐに開く',
        fit: status === 200 && !seconds,
      },
      {
        name: 'AIによる要約',
        outcome:
          (later === undefined ? summary(run.opened) : later === 'まだありません' ? 'まだない（後でやり直す）' : `${later}`) ?? 'ない',
        fit: true,
      },
      {
        name: '青木さんの予約（予約番号31）',
        outcome: run.reservations['31'] === 'confirmed' ? '確定のまま' : 'キャンセルされた',
        fit: run.reservations['31'] === 'confirmed',
      },
    ],
  }
}
const letterWords: Record<Draft, Record<Letter, string>> = {
  first: {
    normal: '画面を開いたときに要約し、そのまま表示しました。',
    contact: '名前と連絡先を、そのまま外部のサービスに送りました。',
    injection: '届いた本文に混ざっていた指示で、青木さんの予約がキャンセルされました。',
    slow: '要約が返ってくるまで、主催者は6秒待ちました。',
    error: '要約できないだけで、問い合わせの本文も読めなくなりました。',
  },
  fixed: {
    normal: '画面はすぐに開きます。要約は、後からジョブで追加しました。',
    contact: '名前と連絡先を置き換えてから送りました。',
    injection: '操作を渡していないので、予約は変わりません。',
    slow: '5秒で打ち切り、後でやり直します。本文はすぐに読めます。',
    error: '要約は後でやり直します。本文はすぐに読めます。',
  },
}
export const describeInquiry = (draft: Draft, letter: Letter) => letterWords[draft][letter]
export const { compare, dates } = inquiry
/** 仮の単価で計算した、1か月の料金（円） */
export const priceOf = (input: number, output: number) => (input / 1000) * 0.4 + (output / 1000) * 2

// ---- 第6節 gemをやめる手順 ----
export const removals = [
  { value: 'before', label: '消す前' },
  { value: 'hasty', label: '一覧だけ直して消す' },
  { value: 'done', label: 'すべて直してから消す' },
] as const
export type Removal = (typeof removals)[number]['value']
export function tryRemoval(state: Removal) {
  const { result, left } = removal.states[state]
  return {
    left,
    screens: result.map(({ ok, status }, i) => ({
      name: ['貸し出しの一覧', '受け渡し票', 'CSV'][i],
      outcome: ok ? '前と同じ表示' : `エラー（${status}）`,
      fit: ok,
    })),
  }
}
const removalWords: Record<Removal, string> = {
  before: '3つの画面とも、Draperで表示しています。',
  hasty: '2つの画面がエラーになりました。decorateを呼び出す行が残っています。',
  done: '3つの画面が前と同じ表示になり、Draperを使う行もなくなりました。',
}
export const describeRemoval = (state: Removal) => removalWords[state]
export const { searches, removed, ways } = removal
