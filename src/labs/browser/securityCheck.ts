import records from '../../../examples/security_check/records.json'

export const checkData = records

/* 届いた報告と、公開までの計画 */
export const workdays = 5
export type ReportId = 'api' | 'csp' | 'redirect' | 'photo' | 'import' | 'guess' | 'number'
export type Action = 'before' | 'remove' | 'after' | 'never'
interface Report {
  id: ReportId
  title: string
  grade: '高' | '中' | '低'
  /** 直すのにかかる日数。教材で決めた見積もり */
  days: number
  /** 送ったリクエストと結果 */
  evidence: [string, string][]
  /** 選んだ対応のまま公開すると、何が起きるか */
  effects: Partial<Record<Action, string>>
}
const { api, headers, redirect, import: imported, guesses, numbers } = records.reports_before
const [attempts] = Object.entries(guesses)
const read = imported.host
export const reports: Report[] = [
  {
    id: 'api',
    title: 'APIがCSRFトークンを確認しない',
    grade: '高',
    days: 1,
    evidence: [
      ['主催者のブラウザから、CookieだけでPOST', `${api.cookie}。予約は登録されない`],
      ['案内サイトから、APIのトークンを付けてPOST', `${api.bearer}。予約を登録する`],
      ['CSRFトークンの検証を追加し、案内サイトからPOST', `${records.reports_csrf.api.bearer}。予約は登録されない`],
    ],
    effects: {
      before: '案内サイトからの申し込みがすべて422で失敗する。',
      after: '公開した後のある日から、案内サイトからの申し込みがすべて422で失敗する。',
      never: 'Cookieだけでは予約を登録できないので、被害はない。',
    },
  },
  {
    id: 'csp',
    title: 'CSPのヘッダーがない',
    grade: '中',
    days: 3,
    evidence: [['募集ページを開く', headers['content-security-policy'] ?? 'Content-Security-Policyヘッダーがない']],
    effects: {
      before: '名前などに書かれたJavaScriptを、ブラウザが止める。',
      after: 'エスケープを忘れた画面があったときに、JavaScriptを止める設定がまだない。',
      never: 'エスケープを忘れた画面があったときに、JavaScriptを止める設定がない。',
    },
  },
  {
    id: 'redirect',
    title: 'ログイン後に外部サイトへ移れる',
    grade: '中',
    days: 0.5,
    evidence: [['return_toに外部のURLを付けてログイン', `${redirect.status}。${new URL(redirect.location).host}へ移動した`]],
    effects: {
      before: 'ログインの後は許可したサイトだけに移動する。',
      after: '参加者が本物のログインの後に、偽の画面へ移される。',
      never: '参加者が本物のログインの後に、偽の画面へ移される。',
    },
  },
  {
    id: 'photo',
    title: '写真のURLで社内の情報を読める',
    grade: '高',
    days: 2,
    evidence: [
      ['社内のサーバーを指すURLを登録', '管理画面のHTMLを読めた'],
      ['169.254.169.254のURLを登録', 'サーバーの認証情報を読めた'],
    ],
    effects: {
      before: '社内のアドレスからは取得しない。',
      remove: '写真のURLを受け取らないので、サーバーから取得することもない。',
      after: '主催者の入力だけで、サーバーの認証情報を読まれる。',
      never: '主催者の入力だけで、サーバーの認証情報を読まれる。',
    },
  },
  {
    id: 'import',
    title: 'ほかの主催者の名簿を開ける',
    grade: '高',
    days: 0.5,
    evidence: [
      ['天体観測会の主催者が、写真教室のインポート結果のURLを開く', `${read.status}。${read.rows.length}人の名前とメールアドレスを読めた`],
    ],
    effects: {
      before: '担当していないイベントでは404を返す。',
      after: '主催者なら誰でも、ほかのイベントの参加者の名前とメールアドレスを読める。',
      never: '主催者なら誰でも、ほかのイベントの参加者の名前とメールアドレスを読める。',
    },
  },
  {
    id: 'guess',
    title: 'ログインの試行回数に上限がない',
    grade: '中',
    days: 0.5,
    evidence: [[`間違ったパスワードを${attempts[1]}回送る`, `${attempts[1]}回とも${attempts[0]}。毎回パスワードを照合した`]],
    effects: {
      before: '続けて間違えると、しばらくログインを受け付けない。',
      after: '1つのアカウントに、パスワードを何回でも試せる。',
      never: '1つのアカウントに、パスワードを何回でも試せる。',
    },
  },
  {
    id: 'number',
    title: '予約番号が連番で推測できる',
    grade: '低',
    days: 2,
    evidence: [
      ['伊藤さんが、青木さんの予約番号を開く', String(numbers.other)],
      ['伊藤さんが、存在しない予約番号を開く', String(numbers.missing)],
    ],
    effects: {
      before: '番号からは推測できなくなる。読める情報は変わらない。',
      after: '番号を推測されても、返るのは404だけ。',
      never: '番号を推測されても、返るのは404だけ。',
    },
  },
]
export const actionNames: Record<Action, string> = {
  before: '公開前に直す',
  remove: '機能を公開から外す',
  after: '公開後に直す',
  never: '直さない',
}
export const actionsOf = (id: ReportId) =>
  (Object.keys(actionNames) as Action[])
    .filter((value) => value in reports.find((r) => r.id === id)!.effects)
    .map((value) => ({ value, label: actionNames[value] }))
export type Plan = Record<ReportId, Action>
export const plans = {
  /** 届いた直後の案。7件すべてを公開前に直す */
  all: { api: 'before', csp: 'before', redirect: 'before', photo: 'before', import: 'before', guess: 'before', number: 'before' },
  /** 深刻度の高い順に、5日に入るだけ直す */
  grade: { api: 'before', csp: 'after', redirect: 'before', photo: 'before', import: 'before', guess: 'before', number: 'after' },
  /** 再現した結果で決めた案 */
  evidence: { api: 'never', csp: 'after', redirect: 'before', photo: 'remove', import: 'before', guess: 'before', number: 'never' },
} satisfies Record<string, Plan>
/** 機能を公開から外す作業は、教材では0.5日と見積もる */
export const daysOf = (report: Report, action: Action) => (action === 'before' ? report.days : action === 'remove' ? 0.5 : 0)
export function judgePlan(plan: Plan) {
  const days = reports.reduce((n, r) => n + daysOf(r, plan[r.id]), 0)
  /** 公開した日に、読まれたり止まったりするもの。CSPだけは、単独では被害が出ない */
  const harms = reports.filter(({ id }) =>
    id === 'api' ? plan[id] !== 'never' : id !== 'csp' && id !== 'number' && (plan[id] === 'after' || plan[id] === 'never'),
  )
  return { days, fits: days <= workdays, harms }
}
export function describePlan(plan: Plan) {
  const { days, fits, harms } = judgePlan(plan)
  const load = days ? `公開前の作業は${days}日です。${fits ? `${workdays}営業日に収まります。` : `${workdays}営業日に収まりません。`}` : '公開前の作業はありません。'
  if (!harms.length) return `${load}再現した被害は公開した後には起きません。`
  return `${load}公開した後に困る報告は${harms.length}件です（報告${harms.map((r) => reports.indexOf(r) + 1).join('、')}）。`
}

/* ログインした後の移動先 */
export const guards = [
  { value: 'allow', label: 'なし' },
  { value: 'prefix', label: '先頭の1文字' },
  { value: 'url_from', label: 'url_from' },
] as const
export type Guard = (typeof guards)[number]['value']
export const targets = [
  { value: 'path', label: '予約アプリのページ' },
  { value: 'partner', label: '案内サイト' },
  { value: 'outside', label: '外部のサイト' },
  { value: 'slashes', label: '//で始まるURL' },
] as const
export type Target = (typeof targets)[number]['value']
const opened = { allow: records.redirect_allow, prefix: records.redirect_prefix, url_from: records.redirect_url_from }
export function pickRedirect(guard: Guard, target: Target) {
  const { value, url, heading } = opened[guard][target]
  const safe = !url.includes('attacker')
  /** 移動してよいURLなら、そのページへ移れたか */
  const kept = target === 'path' || target === 'partner' ? url.endsWith(value) : safe
  return { value, url, heading, safe, kept }
}
export function describeRedirect(guard: Guard, target: Target) {
  const { heading, safe, kept } = pickRedirect(guard, target)
  if (!safe) return '本物のログイン画面でパスワードを入力した後に、偽のログイン画面が開きました。'
  if (!kept) return '許可したい案内サイトにも戻れず、イベントの一覧が開きました。'
  return target === 'path' || target === 'partner' ? `「${heading}」のページへ移りました。` : '渡されたURLを使わずに、イベントの一覧を開きました。'
}

/* 写真のURLからの取得 */
export const fetchers = [
  { value: 'none', label: 'なし' },
  { value: 'text', label: '文字列' },
  { value: 'address', label: 'IPアドレス' },
  { value: 'every', label: '移動先も確認' },
] as const
export type Fetcher = (typeof fetchers)[number]['value']
export const photos = [
  { value: 'public', label: '公開サイトの写真' },
  { value: 'metadata', label: '169.254.169.254' },
  { value: 'name', label: '社内を指すホスト名' },
  { value: 'moved', label: 'リダイレクトするURL' },
] as const
export type Photo = (typeof photos)[number]['value']
interface Fetched {
  url: string
  body?: string
  refused?: string
  hits: { name: string; path: string }[]
}
export function pickFetch(fetcher: Fetcher, photo: Photo) {
  const { url, body, refused, hits } = records.fetch[fetcher][photo] as Fetched
  /** 「メタデータ」という名前は本文に出てこないので、接続したアドレスで表示する。 */
  const servers = hits.map((h) => (h.name === 'メタデータ' ? { ...h, name: '169.254.169.254' } : h))
  return { url, hits: servers, received: body ?? '', refused: refused ?? '', leaked: photo !== 'public' && body !== undefined }
}
export function describeFetch(fetcher: Fetcher, photo: Photo) {
  const { hits, refused, leaked } = pickFetch(fetcher, photo)
  const last = hits.at(-1)?.name
  if (leaked) return `予約アプリのサーバーが「${last}」に接続し、外部の人には見えない内容を受け取りました。`
  if (!refused) return '公開サイトから写真を取得しました。'
  return last ? `「${last}」から別のアドレスへ移動する前に、取得をやめました。` : 'どのサーバーにも接続せずに、取得をやめました。'
}

/* CSP */
export const policies = [
  { value: 'none', label: 'なし' },
  { value: 'report', label: '報告だけ' },
  { value: 'strict', label: '有効（nonceなし）' },
  { value: 'nonce', label: '有効（nonceあり）' },
] as const
export type Policy = (typeof policies)[number]['value']
interface Violation {
  directive: string
  blocked: string
  line: number
}
const applied = { none: records.csp_none, report: records.csp_report, strict: records.csp_strict, nonce: records.csp_nonce }
/** 報告された行に何が書いてあるか */
const sourceOf = ({ directive, line }: Violation, first: number) =>
  directive === 'script-src-attr' ? '名前に書かれたonerror' : line === first ? 'importmap' : 'import "application"'
export function pickPolicy(policy: Policy) {
  const { header, names, title, reports: sent } = applied[policy]
  const violations = sent as Violation[]
  const first = Math.min(...violations.filter((v) => v.directive === 'script-src-elem').map((v) => v.line))
  return {
    header: header as { name: string; value: string } | null,
    names: names as string[],
    attacked: title === '書き換えられた',
    title,
    violations: violations.map((v) => [sourceOf(v, first), v.directive]).sort(),
  }
}
export function describePolicy(policy: Policy) {
  const { names, attacked } = pickPolicy(policy)
  if (!names.length) return '名前に書かれたJavaScriptと一緒に、名簿を表示するJavaScriptも止まりました。'
  return attacked ? '名簿は表示されましたが、名前に書かれたJavaScriptも実行されました。' : '名簿を表示し、名前に書かれたJavaScriptだけを止めました。'
}
export const headerRows = [
  ['X-Frame-Options', headers['x-frame-options'], '別のサイトが枠の中にページを表示すること'],
  ['X-Content-Type-Options', headers['x-content-type-options'], 'Content-Typeと違う種類のファイルとして扱うこと'],
  ['Referrer-Policy', headers['referrer-policy'], '別のサイトへ移るときに、URLのパスまで伝えること'],
  ['Strict-Transport-Security', headers['strict-transport-security'], '次からHTTPで接続すること'],
]
const framed = [
  ['Railsのデフォルト', records.frame_default],
  ['募集ページだけ許可', records.frame_partner],
  ['X-Frame-Optionsを全ページで削除', records.frame_removed],
  ['さらにCookieをSameSite=Noneに変更', records.frame_none],
] as const
export const frameRows = framed.map(([label, { event, cancel }]) => [label, ...[event, cancel].map(({ heading, console }) => (console.length ? '表示しない' : `「${heading}」`))])

/* Brakeman */
export const scans = [
  { value: 'before', label: '報告が届いたコード' },
  { value: 'scope', label: 'UnscopedFindを追加' },
  { value: 'after', label: '直したコード' },
  { value: 'ignored', label: '例外を記録' },
] as const
export type Scan = (typeof scans)[number]['value']
const scanned = { before: records.scan_before, scope: records.scan_scope, after: records.scan_after, ignored: records.scan_ignored }
/** 出力の「Confidence: Weak」のような行を、警告ごとにまとめる */
export function warningsOf(output: string) {
  return output
    .split('\n\n')
    .filter((block) => block.trim().startsWith('Confidence:'))
    .map((block) => Object.fromEntries(block.trim().split('\n').map((l) => l.split(/: (.*)/s, 2))) as Record<'Confidence' | 'Category' | 'Message' | 'Code' | 'File' | 'Line', string>)
}
const verdicts: Record<string, string> = {
  'app/controllers/logins_controller.rb': '本物（報告3）',
  'app/controllers/host/roster_imports_controller.rb': '本物（報告5）',
  'app/controllers/events_controller.rb': '誤検知',
}
export function pickScan(scan: Scan) {
  const { output, status } = scanned[scan]
  return { status, rows: warningsOf(output).map((w) => [w.Category, w.Code, `${w.File.replace('app/controllers/', '')}:${w.Line}`, w.Confidence, verdicts[w.File]]) }
}
export function describeScan(scan: Scan) {
  const { status, rows } = pickScan(scan)
  const count = rows.length ? `警告は${rows.length}件で、` : '警告はなくなり、'
  return `${count}Brakemanの終了ステータスは${status}です。`
}

/* アクセス権のテスト */
export const runs = [
  { value: 'before', label: '報告が届いたコード' },
  { value: 'after', label: '直したコード' },
  { value: 'unlisted', label: 'ページを1つ追加' },
] as const
export type Run = (typeof runs)[number]['value']
const tested = { before: records.access_before, after: records.access_after, unlisted: records.access_unlisted }
export function pickRun(run: Run) {
  const { output, status } = tested[run]
  const listed = output.split('\n\n')[0].trim().split('\n').slice(1)
  const failure = output.match(/Failure\/Error:[\s\S]*?(?=\n +# \.)/)?.[0] ?? ''
  return {
    status,
    examples: listed.map((l) => ({ name: l.trim().replace(/ \(FAILED - \d+\)$/, ''), passed: !l.includes('FAILED') })),
    failure: failure
      .split('\n')
      .map((l) => l.replace(/^ {5}/, ''))
      .filter((l) => l.trim() && !l.includes('compared using'))
      .join('\n'),
    summary: output.match(/^\d+ examples?, .*$/m)![0],
  }
}
export function describeRun(run: Run) {
  const { summary, status } = pickRun(run)
  return `${summary}。RSpecの終了ステータスは${status}です。`
}
