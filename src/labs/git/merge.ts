import data from '../../../examples/merge/records.json'

/** examples/merge/record.rb で記録した、gitとRSpecの出力。 */
export type Who = 'deadline' | 'roster' | 'shared'
export interface Repo {
  /** git log --graph の出力 */
  log: string[]
  /** どのブランチからもたどれないコミット */
  lost: string[]
}
export interface Spec {
  name: string
  passed: boolean
  message?: string
}
export type Area = 'head' | 'index' | 'file'
export interface Frame {
  who?: Who
  cmd?: string
  out?: string
  code?: number
  /** 編集したファイル */
  edited?: string
  files?: { path: string; lines: string[] }[]
  tests?: Spec[]
  areas?: Record<Area, string[]>
  /** git bisect log の出力 */
  bisect?: string
  /** git bisect run がテストしたコミット */
  tested?: string
  repos: Partial<Record<Who, Repo>>
}
export type SceneName = keyof typeof data.scenes
export const records = data as unknown as {
  versions: Record<'git' | 'ruby' | 'active_record' | 'rspec', string>
  scenes: Record<SceneName, Frame[]>
  commits: Record<string, { by: Exclude<Who, 'shared'>; parents: string[] }>
  ids: typeof data.ids
  checks: typeof data.checks
}
export const { ids, checks } = records

export const people: Record<Who, string> = {
  deadline: '締め切りの担当者',
  roster: '名簿の担当者',
  shared: '共有リポジトリ',
}

/* ---- コミットの図 ---- */
export interface Dot {
  id: string
  title: string
  /** ブランチの名前。今のブランチには「HEAD → 」が付く */
  refs: string[]
  /** 左から何番目の線に置くか */
  lane: number
  parents: string[]
  by: Exclude<Who, 'shared'>
  lost: boolean
}
const LINE = /^([|\\/ ]*)\*[|\\/ ]*([0-9a-f]{7}) (?:\(([^)]*)\) )?(.*)$/

/** git log --graph の出力から、コミットの行だけを取り出す。位置と名前は出力のとおりにする。 */
export const dots = ({ log, lost }: Repo): Dot[] =>
  log.flatMap((line) => {
    const m = LINE.exec(line)
    if (!m) return []
    const [, left, id, refs, title] = m
    return {
      id,
      title,
      refs: refs ? refs.split(', ').map((r) => r.replace('->', '→')) : [],
      lane: left.length / 2,
      ...records.commits[id],
      lost: lost.includes(id),
    }
  })

/** 図に表示する、一番古いコミット。これより前は省略する。 */
const [changed] = records.commits[ids.rebased].parents
const [merged] = records.commits[changed].parents
const oldest: Partial<Record<SceneName, string>> = {
  ours: ids.button,
  theirs: ids.button,
  both: ids.button,
  combined: ids.button,
  renamed: merged,
  take_merge: merged,
  take_rebase: merged,
  fixup: changed,
  force: changed,
  lease: changed,
  fetched: changed,
  take: changed,
  revert: changed,
  soft: ids.reverted,
  mixed: ids.reverted,
  hard: ids.reverted,
  plain: ids.reverted,
  skip: ids.reverted,
}
export interface Graph {
  dots: Dot[]
  /** 表示を省略した、古いコミットの数 */
  older: number
}
/** ステップ at の時点の、who のリポジトリ */
export function graphAt(name: SceneName, who: Who, at: number): Graph {
  const all = dots(records.scenes[name].slice(0, at + 1).findLast((f) => f.repos[who])!.repos[who]!)
  // 共有リポジトリの HEAD は作業中のブランチを表さないので、表示しない。
  if (who === 'shared') for (const d of all) d.refs = d.refs.map((r) => r.replace('HEAD → ', ''))
  const last = oldest[name] ? all.findIndex((d) => d.id === oldest[name]) + 1 : all.length
  return { dots: all.slice(0, last), older: all.length - last }
}

/** 1つ前のステップから変わった所。新しく表示されたコミットと、別のコミットへ移った名前。 */
export function changes(before: Dot[], now: Dot[]) {
  const bare = (ref: string) => ref.replace('HEAD → ', '')
  const old = new Map(before.flatMap((d) => d.refs.map((r) => [bare(r), d.id])))
  const head = before.flatMap((d) => d.refs).find((r) => r.startsWith('HEAD'))
  return {
    fresh: now.filter((d) => !before.some((b) => b.id === d.id)).map((d) => d.id),
    moved: now.flatMap((d) =>
      d.refs.filter((r) => old.get(bare(r)) !== d.id || (r.startsWith('HEAD') && r !== head)).map((r) => `${d.id} ${r}`),
    ),
  }
}

/* ---- ターミナル ---- */
/** 日時の行を省く。記録に使った日時は、話の日付と合わないため。 */
export const outputOf = (f: Frame) => (f.out ?? '').replace(/^ *Date: .*\n/gm, '')
export const speaker = (f: Frame) => (f.who === 'shared' ? 'CI' : people[f.who!])

const passed = (tests: Spec[]) => tests.filter((t) => t.passed).length
/** 「4件のうち3件が成功」のように数える */
export const tally = (tests: Spec[]) =>
  passed(tests) === tests.length ? `${tests.length}件すべて成功` : `${tests.length}件のうち${tests.length - passed(tests)}件が失敗`
/** テストが失敗した理由。期待した値と実際の値か、例外のメッセージだけにする。 */
export const reason = (t: Spec) => t.message?.split('\n\n')[0].replace(/\s*\n\s*/g, '　')
export const latest = <K extends 'files' | 'tests' | 'areas'>(name: SceneName, at: number, key: K) =>
  records.scenes[name].slice(0, at + 1).findLast((f) => f[key])?.[key]

/** コンフリクトしたファイルの行を、マーカー、自分のブランチの変更、マージするブランチの変更に分ける。 */
export function sides(lines: string[]) {
  const [from, middle, to] = ['<<<<<<<', '=======', '>>>>>>>'].map((m) => lines.findIndex((l) => l.startsWith(m)))
  return lines.map((text, i) => ({
    text,
    side: [from, middle, to].includes(i) ? 'marker' : i > from && i < middle ? 'mine' : i > middle && i < to ? 'theirs' : '',
  }))
}

/* ---- 実習の条件と、ステップごとの説明 ---- */
export const starts = [
  { value: 'ff', label: 'mainが進んでいない' },
  { value: 'moved', label: 'mainに別の変更が入った' },
  { value: 'no_ff', label: '--no-ffを付ける' },
] as const
export type Start = (typeof starts)[number]['value']

export const places = [
  { value: 'line', label: '同じ行' },
  { value: 'files', label: '別のファイル' },
] as const
export const fixes = [
  { value: 'ours', label: '自分の変更だけ残す' },
  { value: 'theirs', label: 'mainの変更だけ残す' },
  { value: 'both', label: '両方の行を残す' },
  { value: 'combined', label: '組み合わせる' },
] as const
export type Fix = (typeof fixes)[number]['value']
export type Conflict = Fix | 'renamed'

export const works = [
  { value: 'take_merge', label: 'mainをマージする' },
  { value: 'take_rebase', label: 'mainにリベースする' },
  { value: 'fixup', label: '修正をまとめる' },
] as const
export type Work = (typeof works)[number]['value']
export const pushes = [
  { value: 'force', label: '--force' },
  { value: 'lease', label: '--force-with-lease' },
  { value: 'fetched', label: 'fetchしてから--force-with-lease' },
  { value: 'take', label: '変更を取り込んでから--force-with-lease' },
] as const
export type Push = (typeof pushes)[number]['value']

export const undos = [
  { value: 'revert', label: 'git revert' },
  { value: 'soft', label: 'git reset --soft' },
  { value: 'mixed', label: 'git reset' },
  { value: 'hard', label: 'git reset --hard' },
] as const
export type Undo = (typeof undos)[number]['value']

export const errors = [
  { value: 'plain', label: '失敗として扱う' },
  { value: 'skip', label: '125を返してスキップする' },
] as const
export type OnError = (typeof errors)[number]['value']

const branching = [
  '新しいコミットが上に表示されました。左の7文字はコミットを区別するハッシュ値です。',
  'print-deadline ブランチが増えました。コミットは増えず、2つのブランチが同じコミットを指しています。',
  '印刷ボタンの条件を編集しました。@@ の行は変更した場所の行番号です。まだコミットしていないので、図は変わりません。',
]
const conflicting = [
  '名簿の担当者は print-confirmed ブランチで作業しています。main には、締め切りの担当者の変更が先に入りました。',
  'コンフリクトが発生し、マージが途中で止まりました。マージコミットはまだ作られていません。',
  'Unmerged paths の下がコンフリクトを解消していないファイルです。テストのファイルは自動で1つにまとまりました。',
  'コンフリクトしたファイルを変更したコミットが、ブランチの名前と一緒に表示されました。',
]
const failed = [
  'テストが失敗したままでも git add はエラーになりません。',
  'コミットもできました。Gitは直した後のコードが正しく動くかを調べません。',
  'マージコミットには自分のコミットと main のコミットの2つの親があります。',
]
const waiting =
  '締め切りの担当者がコミットをまとめている間に、名簿の担当者が rename にテストを1つ追加してpushしました。'
const rejected =
  '拒否されました。共有リポジトリの rename には、締め切りの担当者のローカルリポジトリにないコミットがあります。'
const gotten = 'origin/rename が名簿の担当者のコミットに進みました。自分の rename にはまだ取り込んでいません。'
const headline = [
  '見出しに並び順の説明を書いてコミットし、続けて印刷の説明も書きました。印刷の説明は、まだコミットしていません。',
  '1文字目が空白で、2文字目が M です。編集したファイルをまだステージしていないことを示します。',
]
const searching = [
  'main の名簿の並び順が変わりました。Revertのコミットまでは、予約番号の順に並んでいました。',
  '調べる範囲のコミットは8つです。',
  '報告された操作をテストに書き、今の main で失敗することを確認しました。',
  '壊れている main と、正常だったコミットを指定しました。ファイルは範囲の中央に近いコミットの内容に変わりました。roughly 2 steps は、このコミットの後に約2回のテストで終わるという見積もりです。',
]

/** ステップごとの説明。0番目は、コマンドを実行する前。 */
export const notes: Record<SceneName, string[]> = {
  ff: [
    'main には2つのコミットがあります。「次へ」で、締め切りの担当者のコマンドを1つずつ実行します。',
    ...branching,
    '新しいコミットができました。今のブランチの print-deadline だけが進み、main は元のコミットを指したままです。',
    'HEAD が main に移りました。ファイルの内容も main のコミットの状態に戻ります。',
    'コミットは増えず、main が print-deadline と同じコミットへ進みました。',
    '履歴は1本の線のままです。図はこのコマンドの出力と同じ順番に並べています。',
  ],
  moved: [
    '締め切りの担当者は、READMEの変更も readme ブランチに用意しています。main にはまだ入っていません。',
    ...branching,
    'print-deadline が新しいコミットへ進みました。同じコミットから、2本の履歴に分かれています。',
    'HEAD が main に移りました。',
    '先に readme をマージしました。main は readme と同じコミットへ進みました。',
    'main には、print-deadline にないREADMEのコミットがあります。2つの履歴を合わせるマージコミットが作られました。ort は、Gitが使ったマージの方法の名前です。',
    '左右に分かれた線が、マージコミットの2つの親につながっています。',
  ],
  no_ff: [
    'main には2つのコミットがあります。「次へ」で、締め切りの担当者のコマンドを1つずつ実行します。',
    ...branching,
    '新しいコミットができました。今のブランチの print-deadline だけが進み、main は元のコミットを指したままです。',
    'HEAD が main に移りました。',
    'main は進んでいませんが、--no-ff を付けたのでマージコミットが作られました。',
    'print-deadline で作ったコミットが、枝分かれした線の上に残っています。',
  ],
  ours: [
    ...conflicting,
    'マーカーと main の変更を消し、自分の変更だけを残しました。',
    '締め切りの担当者が追加したテストが失敗しました。18時より前でも印刷ボタンが表示されます。',
    ...failed,
  ],
  theirs: [
    ...conflicting,
    'マーカーと自分の変更を消し、main の変更だけを残しました。',
    '名簿の担当者が追加したテストが失敗しました。全員がキャンセルしても印刷ボタンが表示されます。',
    ...failed,
  ],
  both: [
    ...conflicting,
    'マーカーの行だけを消し、2人が書いた行を両方残しました。',
    'main の変更だけを残した場合と同じテストが失敗しました。戻り値になるのは下の行の値だけです。',
    ...failed,
  ],
  combined: [
    ...conflicting,
    '2人の条件を && でつなぎ、1つの式にしました。',
    '2人が追加したテストを含めて、4件すべてが成功しました。',
    'コンフリクトを解消したファイルをステージしました。',
    'マージコミットが作られ、マージが終わりました。',
    'マージコミットには自分のコミットと main のコミットの2つの親があります。',
  ],
  renamed: [
    '締め切りの担当者は rename ブランチで、判定メソッドの名前を変えました。main の変更とは別のファイルです。',
    'コンフリクトせずにマージできました。しかし reservation.rb は変更前の名前でメソッドを呼び出しています。',
    '名簿の担当者が追加したテストが NoMethodError で失敗しました。',
  ],
  take_merge: [
    'rename ブランチを作った後に、main へ変更ボタンのコミットが入りました。',
    'main の変更を取り込むマージコミットが増えました。自分のコミットは変わりません。',
    '自分のコミットと main のコミットが、2本の線に分かれて表示されます。',
  ],
  take_rebase: [
    'rename ブランチを作った後に、main へ変更ボタンのコミットが入りました。',
    '自分のコミットが、main の最新のコミットの後に作り直されました。出力の refs/heads/rename は、rename ブランチの正式な名前です。',
    '自分のコミットが、main のコミットの後に1列に並びました。作り直す前のコミットは、どのブランチからもたどれません。',
  ],
  fixup: [
    'main を取り込んだ rename は、共有リポジトリにpush済みです。reservation.rb には変更前のメソッド名が残っています。',
    '呼び出しているメソッドの名前を直しました。',
    '指定したコミットのメッセージに fixup! を付けた、新しいコミットができました。',
    'fixup! のコミットが元のコミットにまとまりました。作り直したので、ハッシュ値は変わります。',
    'main になく、rename だけにあるコミットは1つです。',
    '5件すべてのテストが成功しました。',
    '自分の rename と origin/rename には、互いに相手にないコミットが1つずつあります。',
  ],
  force: [
    waiting,
    rejected,
    '共有リポジトリの rename が、締め切りの担当者のコミットに書き換わりました。名簿の担当者のコミットは、どのブランチからもたどれません。',
    'CIは成功しました。追加されたテストがなくなり、残った5件だけを実行しています。',
    '名簿の担当者がpullすると、ローカルの rename からも自分のコミットが外れました。',
    '外れたコミットのハッシュ値を指定して、同じ変更のコミットを作りました。',
    'rename の先頭に1つ追加しただけなので、通常の git push が成功しました。',
    'CIで実行するテストは6件に戻りました。',
  ],
  lease: [
    waiting,
    rejected,
    '拒否されました。締め切りの担当者の origin/rename と、共有リポジトリの rename が違うためです。',
  ],
  fetched: [
    waiting,
    rejected,
    gotten,
    '拒否されました。origin/rename のコミットを、自分の rename に取り込んでいないためです。',
    '書き換わりました。fetchした後は、origin/rename と共有リポジトリの rename が同じです。',
    'CIは成功しましたが、名簿の担当者のテストはなくなり、5件だけを実行しています。',
  ],
  take: [
    waiting,
    rejected,
    gotten,
    'origin/rename にあり、自分の rename にないコミットです。下は、自分がまとめる前のコミットです。',
    '名簿の担当者のコミットの変更を、自分の rename に追加しました。',
    '共有リポジトリの rename が、2人の変更を含むコミットに変わりました。',
    '名簿の担当者のテストを含めて、6件すべてが成功しました。',
  ],
  revert: [
    'メソッドの名前の変更は main に入り、ほかの担当者にも共有されています。',
    '名前を変えたコミットは、上から2つ目です。',
    '元に戻す変更が、新しいコミットとして追加されました。取り消したコミットも履歴に残ります。',
    '6件すべてのテストが成功しました。後から追加されたテストも残っています。',
    '履歴に1つ追加しただけなので、通常の git push で共有できます。',
  ],
  soft: [
    ...headline,
    'ブランチが1つ前のコミットに戻りました。ステージングエリアとファイルは変わりません。',
    '1文字目の M は、並び順の説明がステージ済みであることを示します。2文字目の M は、まだステージしていない印刷の説明です。',
    '2つの説明を、1つのコミットにまとめました。',
  ],
  mixed: [
    ...headline,
    'ブランチとステージングエリアが、1つ前のコミットに戻りました。ファイルの内容は変わりません。',
    '2つの説明が両方とも、ステージしていない変更になりました。',
    '2つの説明を、1つのコミットにまとめました。',
  ],
  hard: [
    ...headline,
    'ブランチ、ステージングエリア、ファイルのすべてが、1つ前のコミットに戻りました。印刷の説明も消えました。',
    '何も表示されません。コミットしていない変更は残っていません。',
    'HEAD が指したコミットを、新しい順に表示しました。HEAD@{1} が、外れたコミットです。',
    'コミットしていた並び順の説明は戻りました。コミットしていなかった印刷の説明は戻りません。',
  ],
  plain: [
    ...searching,
    'event.rb のかっこが閉じていないので、テストを始められません。終了ステータスが1なので、壊れているコミットと判定されました。',
    'テストが成功しました。原因は、このコミットより後にあります。',
    'テストが成功しました。候補が1つになり、読み込めないコミットが原因として表示されました。',
    '調べる前のブランチへ戻りました。',
  ],
  skip: [
    ...searching,
    'event.rb のかっこが閉じていないので、テストを始められません。終了ステータス125を返したので、判定をせずに別のコミットを調べます。',
    'テストが成功しました。原因は、このコミットより後にあります。',
    'テストが成功しました。候補は、このコミットより新しい3つです。',
    'テストが失敗しました。1つ前のコミットは成功しているので、このコミットが原因です。',
    '調べる前のブランチへ戻りました。',
  ],
}

/** 条件を選んだときに表示するステップ。結果の違いが分かる所にする。書いていなければ最後のステップ。 */
export const focus: Partial<Record<SceneName, number>> = {
  ff: 6,
  moved: 7,
  no_ff: 6,
  take_merge: 1,
  take_rebase: 1,
  ours: 5,
  theirs: 5,
  both: 5,
  combined: 5,
  fixup: 3,
  force: 3,
  fetched: 4,
  revert: 2,
  soft: 2,
  mixed: 2,
  hard: 2,
  plain: 6,
  skip: 7,
}

/* ---- git bisect run ---- */
export type Verdict = 'good' | 'bad' | 'skip'
/** git bisect run の出力を、テストしたコミットごとに分ける。 */
export function trials(name: OnError) {
  const run = records.scenes[name].find((f) => f.bisect)!
  const chunks = outputOf(run).split(/^(?=running )/m)
  const judged = [...run.bisect!.matchAll(/^# (good|bad|skip): \[([0-9a-f]{7})/gm)].map(([, verdict, id]) => ({
    id,
    verdict: verdict as Verdict,
  }))
  // 最初の2つは、git bisect start で指定したコミット
  return judged.slice(2).map((j, i) => ({ ...j, out: chunks[i] }))
}
/** 実習で進めるステップ。git bisect run は、テストしたコミットごとに分ける。 */
export const stepsOf = (name: SceneName): Frame[] =>
  records.scenes[name].flatMap((f) =>
    f.bisect ? trials(name as OnError).map(({ id, out }, i) => ({ ...f, cmd: i ? undefined : f.cmd, out, tested: id })) : f,
  )
export const titleOf = (f: Frame) =>
  f.tested ? `git bisect run　${f.tested} をテスト` : f.edited ? `${f.edited} を編集` : (f.cmd ?? 'コマンドを実行する前')
export type Mark = Verdict | 'left' | 'cleared'
/** git bisect start の後のステップで、コミットごとの判定と、原因の候補を返す。 */
export function huntAt(name: OnError, at: number) {
  const list = graphAt(name, 'roster', 0).dots.map((d) => d.id)
  const began = records.scenes[name].findIndex((f) => f.cmd?.startsWith('git bisect start'))
  const judged = [
    { id: list[0], verdict: 'bad' as Verdict },
    { id: list.at(-1)!, verdict: 'good' as Verdict },
    ...trials(name).slice(0, Math.max(0, at - began)),
  ]
  if (at < began) return undefined
  const rows = (verdict: Verdict) => judged.filter((j) => j.verdict === verdict).map((j) => list.indexOf(j.id))
  // 新しいコミットが上にある。原因は、一番下の「壊れている」から、一番上の「正常」の手前までにある。
  const [from, to] = [Math.max(...rows('bad')), Math.min(...rows('good'))]
  return {
    marks: list.map((id, i): Mark => judged.find((j) => j.id === id)?.verdict ?? (i > from && i < to ? 'left' : 'cleared')),
    suspects: list.slice(from, to),
  }
}
