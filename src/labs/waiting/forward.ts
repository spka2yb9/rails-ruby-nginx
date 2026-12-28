import records from '../../../examples/forward/records.json'

export const forwardData = records

/** 転送先が2台とも停止したときのエラーログ。クライアントなどの項目は省く。 */
export const stoppedLog = records.stopped
  .slice(0, 3)
  .map((line) => line.replace(/, client: .*, upstream: ("[^"]*").*/, ',\n        upstream: $1'))
  .join('\n')

export const urls = [
  { value: '/events/12', label: '/events/12' },
  { value: '/events/12/photo.png', label: '/events/12/photo.png' },
  { value: '/assets/app.css', label: '/assets/app.css' },
  { value: '/up', label: '/up' },
] as const
export type Url = (typeof urls)[number]['value']
export const hosts = [
  { value: 'events.example.com', label: 'events.example.com' },
  { value: 'old.example.com', label: 'old.example.com' },
] as const
export type Host = (typeof hosts)[number]['value']
export const keeps = [
  { value: 'no', label: '変更前' },
  { value: 'yes', label: '^~ を追加' },
  { value: 'try', label: 'try_files を使う' },
] as const
export type Keep = (typeof keeps)[number]['value']
export interface Pick {
  url: Url
  host: Host
  keep: Keep
}

const blocks = [
  { name: '= /up', kind: 'exact', value: '/up', to: 'Pumaに転送' },
  { name: '/assets/', kind: 'prefix', value: '/assets/', to: 'public のファイルを返す' },
  { name: '^~ /events/', kind: 'stop', value: '/events/', to: 'Pumaに転送' },
  { name: '~* \\.(png|css|js)$', kind: 'regex', value: '\\.(png|css|js)$', to: 'public のファイルを返す' },
  { name: '/', kind: 'prefix', value: '/', to: 'Pumaに転送' },
] as const

/** public にファイルがあるパス。try_files はファイルを返し、ほかのパスは @puma に進む。 */
const inPublic = (url: Url) => url === '/assets/app.css'
const tryBlocks = (file: boolean) => [
  {
    name: '/',
    to: 'public のファイルを返す',
    note: file ? 'public に同じパスのファイルがあるので、それを返す' : 'public に同じパスのファイルがないので、@puma に進む',
    chosen: file,
  },
  { name: '@puma', to: 'Pumaに転送', note: file ? '使わない' : 'try_files から呼び出された', chosen: !file },
]

/** Nginxが location を選ぶ順番を再現する。完全一致、最も長い前方一致、正規表現の順に調べる。 */
export function choose({ url, host, keep }: Pick) {
  const known = host === 'events.example.com'
  if (keep === 'try') {
    const rows = tryBlocks(inPublic(url)).map((b) => (known ? b : { ...b, note: '調べない', chosen: false }))
    return { rows, chosen: rows.find((b) => b.chosen) }
  }
  const list = blocks.filter((b) => keep === 'yes' || b.kind !== 'stop')
  if (!known)
    return { rows: list.map((b) => ({ ...b, note: '調べない', chosen: false })), chosen: undefined }
  const exact = list.find((b) => b.kind === 'exact' && b.value === url)
  const prefix = list
    .filter((b) => (b.kind === 'prefix' || b.kind === 'stop') && url.startsWith(b.value))
    .sort((a, b) => b.value.length - a.value.length)[0]
  const stop = exact || prefix?.kind === 'stop'
  const regex = stop ? undefined : list.find((b) => b.kind === 'regex' && new RegExp(b.value, 'i').test(url))
  const chosen = exact ?? regex ?? prefix
  const rows = list.map((b) => {
    const fits =
      b.kind === 'exact'
        ? url === b.value
        : b.kind === 'regex'
          ? new RegExp(b.value, 'i').test(url)
          : url.startsWith(b.value)
    const skipped = (exact && b !== exact) || (b.kind === 'regex' && stop)
    const note = skipped
      ? '調べない'
      : !fits
        ? '一致しない'
        : b === chosen
          ? b.kind === 'exact'
            ? 'パス全体が一致したので、これを使う'
            : b.kind === 'regex'
              ? '正規表現に一致したので、候補より優先して使う'
              : b.kind === 'stop'
                ? '最も長い前方一致。^~ が付いているので、正規表現は調べない'
                : '一致する正規表現がないので、最も長い前方一致を使う'
          : b === prefix
            ? '前方一致の中で最も長いので、候補にする'
            : '一致するが、もっと長い前方一致がある'
    return { ...b, note, chosen: b === chosen }
  })
  return { rows, chosen }
}
export const pickLocation = ({ url, host, keep }: Pick) =>
  records.locations.find((l) => l.path === url && l.host === host && l.keep === keep)!

export const rewrites = records.rewrites.map((r, i) => ({
  value: String(i),
  label: `${r.location} と ${r.target.replace('http://', '')}`,
  ...r,
}))
export const pools = [
  { value: 'both', label: '稼働中' },
  { value: 'one', label: '停止中' },
] as const
export type PoolState = (typeof pools)[number]['value']
export const turnRows = (state: PoolState) =>
  records.turns[state].map((t, i) => [
    i + 1 + '件目',
    t.to.replaceAll(', ', '、次に '),
    t.upstream.replaceAll(', ', '、次に '),
    t.status,
  ])

export const settings = [
  { value: 'none', label: 'ヘッダーの設定なし' },
  { value: 'same', label: '第24章と同じ' },
  { value: 'trust', label: 'ロードバランサーだけを信頼' },
  { value: 'anyone', label: 'すべての接続元を信頼' },
] as const
export type Setting = (typeof settings)[number]['value']
export const ways = [
  { value: 'usual', label: '通常の申し込み' },
  { value: 'fake', label: '偽のIPアドレスを付ける' },
  { value: 'direct', label: '偽のIPアドレスを付け、app01に直接送る' },
] as const
export type Way = (typeof ways)[number]['value']
export const visitor = '203.0.113.10'
/** 実行記録の値が、実際の接続元やURLと一致するかを調べる。直接送った場合は、HTTPSかどうかを判定に含めない。 */
export function headerRows(setting: Setting, way: Way) {
  const r = records.headers.find((h) => h.setting === setting && h.way === way)!
  const site = 'https://events.example.com/reservations/5'
  const direct = way === 'direct'
  return [
    { name: 'Railsに届いた X-Forwarded-For', value: r.rails.forwarded, ok: true },
    { name: 'Nginxが記録した接続元', value: r.nginx, ok: r.nginx === visitor },
    { name: 'request.remote_ip', value: r.rails.ip, ok: r.rails.ip === visitor },
    { name: 'request.host', value: r.rails.host, ok: r.rails.host === 'events.example.com' },
    { name: 'request.ssl?', value: r.rails.https + (direct ? '（HTTPで直接送ったので、正しい値）' : ''), ok: direct || r.rails.https },
    { name: '完了画面のURL', value: r.to, ok: direct || r.to === site },
  ]
}

export const edits = [
  { value: 'right', label: '正しく直した' },
  { value: 'port', label: 'ポート番号を間違えた' },
  { value: 'colon', label: 'セミコロンを忘れた' },
  { value: 'name', label: '転送先の名前を間違えた' },
] as const
export type Edit = (typeof edits)[number]['value']
type Step = { cmd: string; code: number; out: string[] }
export interface ReloadBeat {
  lane: number
  code: string
  text: string
  out: string[]
  state: 'done' | 'refused' | 'quiet'
  /** このステップの後の、設定ファイルの転送先、稼働中のNginxの転送先、新しいリクエストの結果 */
  file: string
  live: string
  answer: string
}
export function reloadBeats(edit: Edit): ReloadBeat[] {
  const steps: Step[] = records.reloads.find((r) => r.case === edit)!.steps
  const all = (cmd: string) => steps.filter((s) => s.cmd === cmd)
  const file = all('file')[0].out[0]
  const visits = all('visit').map((s) => s.out[0])
  const [test] = all('nginx -t')
  const [reload] = all('nginx -s reload')
  const slow = all('slow')[0]
  const port = file.match(/\d+(?=;?$)/)![0]
  const show = (v: string) => (v.includes('v') ? v.replace(' ', '　X-Events-Release: ') : v)
  const live = reload.code ? '9292番' : port + '番'
  const beats = [
    {
      lane: 0,
      code: 'vi /etc/nginx/conf.d/events.conf',
      text: 'upstream の転送先を変更して保存しました。',
      out: edit === 'name' ? [file, 'proxy_pass http://pume;'] : [file],
    },
    {
      lane: 1,
      code: 'GET /events/12',
      text: '保存しただけでは、レスポンスは変わりません。',
      out: [show(visits[0])],
    },
    {
      lane: 0,
      code: 'nginx -t',
      text: test.code ? 'チェックでエラーになりました。' : 'チェックに通りました。',
      out: test.out,
      state: test.code ? ('refused' as const) : undefined,
    },
    {
      lane: 1,
      code: 'GET /events/12',
      text: 'チェックしても、レスポンスは変わりません。',
      out: [show(visits[1])],
    },
    {
      lane: 0,
      code: 'nginx -s reload',
      text: reload.code
        ? '設定を読み込めないので、Nginxは前の設定で動き続けます。'
        : '新しい設定でワーカーを起動し、古いワーカーに終了を指示しました。',
      out: reload.out,
      state: reload.code ? ('refused' as const) : undefined,
      live,
      ...(reload.code ? {} : { answer: 'まだ送っていない' }),
    },
    {
      lane: 1,
      code: 'GET /events/12',
      text:
        visits[2] === '502'
          ? 'チェックに通った設定で、502が返りました。'
          : visits[2].endsWith('v2')
            ? 'v2のPumaがレスポンスを返しました。'
            : 'v1のPumaがレスポンスを返しています。',
      out: [show(visits[2])],
      state: visits[2] === '502' ? ('refused' as const) : undefined,
      live,
      answer: visits[2],
    },
    ...(slow
      ? [
          {
            lane: 1,
            code: 'GET /events/12（リロードする前に送ったリクエスト）',
            text: '古いワーカーが最後まで処理し、v1のPumaのレスポンスを返しました。',
            out: [show('200 ' + slow.out[0])],
            state: 'quiet' as const,
            live,
            answer: visits[2],
          },
        ]
      : []),
  ]
  return beats
    .map((b) => ({ state: 'done', live: '9292番', answer: visits[0], ...b, file: port + '番' }))
    .map((b) => ({ ...b, state: b.state ?? 'done' }) as ReloadBeat)
}
export const reloadErrors = (edit: Edit) =>
  records.reloads.find((r) => r.case === edit)!.steps.find((s) => s.cmd === 'error')!.out
export const reloadStep = (edit: Edit, cmd: string, n = 0) =>
  records.reloads.find((r) => r.case === edit)!.steps.filter((s) => s.cmd === cmd)[n]
