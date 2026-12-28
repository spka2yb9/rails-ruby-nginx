import migrate from '../../../examples/aftermath/migrate.json'
import switched from '../../../examples/aftermath/switch.json'
import done from '../../../examples/aftermath/done.json'

export const machines = ['app01', 'app02', 'app03', 'job01'] as const
export interface Machine {
  current: string
  running: (string | null)[]
  answers?: string[]
}
export type Servers = Record<(typeof machines)[number], Machine>
export interface State {
  servers: Servers
  releases: string[]
  css: string
  columns: { entry_code: boolean; place: boolean }
  rows: { name: string; entry_code: string | null }[]
  jobs: { name: string; error: string; message: string }[]
  sent: string[]
}
export const aftermath = { migrate, switch: switched, done }

/* 失敗したタイミング */
export const points = [
  { value: 'migrate', label: 'マイグレーション中' },
  { value: 'switch', label: 'Pumaの再起動中' },
  { value: 'done', label: 'デプロイの完了後' },
] as const
export type Point = (typeof points)[number]['value']
export const failed = (point: Point) => aftermath[point].failed as State & { exit: number; tasks: string[]; error?: string | null }
export const answering = (servers: Servers) => [...new Set(machines.flatMap((m) => servers[m].answers ?? []))].sort()
export const running = (servers: Servers) => machines.map((m) => servers[m].running)
export const pointNotes: Record<Point, { ok: boolean; text: string; why: string }> = {
  migrate: {
    ok: true,
    text: 'デプロイは失敗しましたが、3台ともv7のままで、受付は続いています。',
    why: '主催者の集計が events テーブルを使い続けていた',
  },
  switch: {
    ok: false,
    text: 'v7とv8が混在したまま止まりました。app02は、リクエストを処理できるワーカーが1つ減っています。',
    why: 'app02にだけ、地図の設定ファイルがなかった',
  },
  done: {
    ok: false,
    text: 'デプロイは成功しましたが、受付番号のメールに書かれた締め切りが1日違います。',
    why: '締め切りを、前日ではなくイベント当日の日付で計算した',
  },
}
export function pointRows(point: Point) {
  const s = failed(point)
  const added = Object.entries(s.columns).flatMap(([name, on]) => (on ? [name] : []))
  return [
    ['デプロイの結果', s.exit ? `失敗（${s.tasks.at(-1)} で中断）` : '成功'],
    ['ターミナルに出たエラー', s.error ?? 'なし'],
    ['原因', pointNotes[point].why],
    ['追加されたカラム', added.join('、')],
    ['リトライ待ちのジョブ', jobCount(s)],
    ['届いたメール', s.sent.length ? `青木さんへ${s.sent.length}通　${mail(s, '青木')}` : 'なし'],
  ]
}

/* 止まったデプロイの出力。長い行を折り返し、行末に続く = は省く。 */
const { screen } = migrate
const told = /events:prepare|01 bundle check|✔|02 bin\/rails|StandardError|migrated|AddPlaceToEvents: migrating/
const reason = screen.shown.find((line) => line.includes('02 Mysql2::Error::TimeoutError'))!
export const stopped = {
  lines: screen.lines,
  times: screen.times,
  text: [
    ...screen.shown
      .filter((line) => told.test(line) || line === reason)
      .map((line) => line.replace(/ =+$/, '').replace('later migrations', 'later\n         migrations').replace('exceeded; ', 'exceeded;\n         ')),
    '（中略）',
    ...screen.aborted.slice(0, 2).map((line) => line.replace('deploy@app01: ', 'deploy@app01:\n')),
    '（中略）',
    ...screen.aborted.slice(2),
  ].join('\n'),
}

/* deploy:rollback */
export const times = [
  { value: '0', label: '実行する前' },
  { value: '1', label: '1回実行' },
  { value: '2', label: '2回実行' },
] as const
export type Times = (typeof times)[number]['value']
export const rolled = (n: Times) =>
  ({ '0': done.failed, '1': done.rollback, '2': done.twice })[n] as unknown as Pick<State, 'servers' | 'releases'>
export const rolledText: Record<Times, string> = {
  '0': 'v8が動いています。1つ前のリリースはv7です。',
  '1': 'v7に戻りました。v8のリリースは圧縮され、ディレクトリは削除されました。',
  '2': 'v6まで戻り、v7のリリースも削除されました。',
}
/** デプロイとロールバックで実行されたタスク。どちらかにしかないものが分かるように並べる。 */
export function taskRows() {
  const back = done.rollback.tasks
  const notes: Record<string, string> = {
    'git:create_release': '新しいリリースを作成する',
    'events:prepare': 'gemの確認、マイグレーション、プリコンパイル',
    'deploy:symlink:release': 'current のリンク先を切り替える',
    'sidekiq:restart': 'Sidekiqを再起動する',
    'puma:roll': 'Pumaを1台ずつ再起動する',
    'deploy:cleanup_rollback': 'ロールバック前のリリースを圧縮して削除する',
  }
  return Object.entries(notes).map(([task, note]) => [
    task,
    note,
    done.failed.tasks.includes(task) ? '実行する' : '実行しない',
    back.includes(task) ? '実行する' : '実行しない',
  ])
}

/* 戻らないもの */
export const leftPoints = points.filter((p) => p.value !== 'migrate')
export type LeftPoint = (typeof leftPoints)[number]['value']
const person = (s: State, name: string) => s.rows.find((r) => r.name === name)
const code = (s: State, name: string) => person(s, name)?.entry_code ?? 'なし'
const job = (s: State) => (s.jobs.length ? `リトライ待ち　${s.jobs[0].error.split('::').at(-1)}` : 'なし')
const jobCount = (s: State) => (s.jobs.length ? `${s.jobs[0].name}が${s.jobs.length}件` : 'なし')
const mail = (s: State, name: string) => s.sent.find((m) => m.startsWith(name))?.split('　').slice(1).join('　') ?? '届いていない'
const web = (s: State) =>
  (['app01', 'app02', 'app03'] as const).map((m) => [...new Set(s.servers[m].running.map((v) => v ?? '起動失敗'))].join('と')).join('、')
export function leftRows(point: LeftPoint) {
  const before = failed(point) as State
  const after = aftermath[point].rollback as State
  const row = (label: string, get: (s: State) => string) => [label, get(before), get(after)]
  return [
    row('app01〜03のPuma', web),
    row('job01のSidekiq', (s) => s.servers.job01.running.join()),
    row('entry_code カラム', (s) => (s.columns.entry_code ? 'ある' : 'ない')),
    row('青木さんの受付番号', (s) => code(s, '青木')),
    row('青木さんへのメール', (s) => mail(s, '青木')),
    row('森さんへの送信ジョブ', job),
    row('募集ページのCSS', (s) => `${s.css}のCSS`),
  ].map((r) => [...r, r[1] === r[2] ? '変わらない' : r[2].startsWith('リトライ待ち') ? '別のエラー' : '戻った'])
}

/* ロールバックと再デプロイ */
export const fixes: Record<Point, { need: string; result: string; ok: boolean }> = {
  migrate: { need: '集計が終わるのを待つ', result: 'v7が動いているので、ロールバックしても受付は変わりません。原因を取り除いて再デプロイします。', ok: true },
  switch: {
    need: 'app02に設定ファイルを配置する',
    result: '足りないものが分かっていれば、同じバージョンを再デプロイできます。分からなければロールバックします。',
    ok: true,
  },
  done: {
    need: '締め切りの計算を修正したv9を作る',
    result: 'v9ができるまで、申し込みのたびに誤ったメールが増えます。先にロールバックして止めます。',
    ok: false,
  },
}
export function choiceRows(point: Point) {
  const back = aftermath[point].rollback as State
  const again = aftermath[point].again as State
  const row = (label: string, get: (s: State) => string) => [label, get(back), get(again)]
  return [
    ['始める前に必要な作業', 'なし', fixes[point].need],
    row('動いているバージョン', web),
    row('対応後に登録した予約の受付番号', (s) => code(s, '確認用')),
    ...(point === 'migrate'
      ? []
      : [
          row('森さんへの送信ジョブ', job),
          row('森さんへのメール', (s) => mail(s, '森')),
          row('青木さんへのメール', (s) => mail(s, '青木')),
        ]),
  ]
}

/* ロールバック後の確認 */
export function checkRows() {
  const s = done.rollback as State
  return [
    ['3台のバージョン', '各サーバーの X-Events-Release ヘッダー', answering(s.servers).join('、')],
    ['Sidekiqのバージョン', 'job01で動いているリリース', s.servers.job01.running.join()],
    ['申し込み', '確認用の予約を1件登録し、レコードを見る', `保存された。受付番号は${code(s, '確認用')}`],
    ['残ったジョブ', 'リトライ待ちのジョブの種類と件数', jobCount(s)],
    ['誤ったメールを受け取った人', '受付番号のメールの送信記録', `${s.sent.length}人（青木さん）`],
  ]
}

/* 連絡メール */
export const parts = [
  { key: 'what', label: '何が起きたか', without: '何についての連絡かが伝わりません。' },
  { key: 'who', label: '対象と正しい内容', without: '自分が対象かどうかを判断できません。' },
  { key: 'now', label: '現在の状態', without: '予約が有効かどうかの問い合わせが増えます。' },
  { key: 'ask', label: 'してほしいこと', without: '念のために、もう一度申し込む人が出ます。' },
  { key: 'next', label: '次の連絡の予定', without: 'いつまで待てばよいかが分かりません。' },
] as const
export type Part = (typeof parts)[number]['key']
export const readers = [
  { value: 'aoki', label: '青木さん' },
  { value: 'mori', label: '森さん' },
  { value: 'host', label: '主催者' },
] as const
export type Reader = (typeof readers)[number]['value']
/** lack には、項目が抜けたときに困ることのうち、送信先によって parts の without と違うものを書く。 */
export const letters: Record<Reader, { why: string; subject: string; lack?: Partial<Record<Part, string>> } & Record<Part, string>> = {
  aoki: {
    why: '誤った締め切りのメールを受け取った',
    subject: '【訂正】「夜の天体観測会」予約変更の締め切り',
    what: '7月7日にお送りした受付番号のメールで、予約変更の締め切りを誤ってご案内しました。申し訳ありません。',
    who: '正しい締め切りは8月20日18時です。メールには8月21日18時と記載していました。',
    now: 'ご予約と受付番号A002は有効です。',
    ask: '予約を変更する場合は、8月20日18時までに予約の画面からお手続きください。もう一度申し込む必要はありません。',
    next: 'この件についてのご連絡は、このメールで最後です。',
    lack: { who: '正しい締め切りが分かりません。', next: 'この件の連絡がまだ続くのかが分かりません。' },
  },
  mori: {
    why: '受付番号のメールが届いていない',
    subject: '「夜の天体観測会」受付番号のご案内が遅れています',
    what: '受付番号のメールを、まだお送りできていません。申し訳ありません。',
    who: '7月7日14時から15時までに申し込んだ方のうち、メールが届いていない方にご連絡しています。',
    now: 'ご予約は確定しています。',
    ask: 'もう一度申し込む必要はありません。',
    next: '7月9日12時までに、受付番号をお送りします。',
  },
  host: {
    why: '参加者からの質問に答える',
    subject: '受付番号のメールの誤りと、現在の受付状況について',
    what: '7月7日14時の更新後に送った受付番号のメールに、誤った締め切り（8月21日18時）を記載しました。正しくは8月20日18時です。',
    who: '誤ったメールを受け取った方は1人、メールが届いていない方は1人です。どちらの方にも個別に連絡しました。',
    now: '15時に更新前の状態へ戻しました。申し込みは受け付けています。受付番号の発行はしばらく停止します。',
    ask: '締め切りについて質問を受けたら、8月20日18時とお答えください。',
    next: '7月9日12時までに、受付番号の発行を再開する予定をご連絡します。',
    lack: {
      who: '影響を受けた人数と、連絡が済んでいるかどうかが分かりません。',
      now: '今も申し込みを受け付けているのかが分かりません。',
      ask: '参加者からの質問に、どう答えればよいかが分かりません。',
    },
  },
}
