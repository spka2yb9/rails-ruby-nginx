import data from '../../../examples/upgrade/records.json'
import type { Example } from '../windows/trial'
import { addDays, dateName, daysTo } from './calendar'

export const upgradeData = data

/* サポート期限と脆弱性 */
export const today = '2027-07-26'
/** Rails 8.1の期限。rubyonrails.org/maintenance の表の値 */
export const rails81 = { bugs: '2027-07-01', security: '2027-10-10' }

/** 作業を始める日と期間から、新しいバージョンに切り替わる日を求める。 */
export function planUpgrade(wait: number, weeks: number) {
  const from = addDays(today, wait)
  const to = addDays(from, weeks * 7)
  const spare = daysTo(to, rails81.security)
  const exposed = Math.max(0, -spare)
  return {
    from,
    to,
    spare,
    exposed,
    fit: exposed === 0,
    result: exposed
      ? `${dateName(from)}に始めると、終わるのは${dateName(to)}です。10月11日${exposed > 1 ? `からの${exposed}日間` : ''}は、新しい脆弱性が見つかっても修正が公開されません。`
      : `${dateName(from)}に始めると、${dateName(to)}に終わります。${spare ? `セキュリティ修正が終わる日まで${spare}日あります` : 'セキュリティ修正が終わるのと同じ日です'}。`,
  }
}

export type Version = '8.1.2' | '8.1.2.1' | '8.1.4.1'
export const versions = data.audit.map((a) => ({ value: a.version as Version, label: a.version }))
export const auditOf = (version: Version) => data.audit.find((a) => a.version === version)!.output
export const advisories = [
  { cve: 'CVE-2026-33168', target: 'ユーザーがHTMLの属性名を指定できるアプリ', fixed: '8.1.2.1' },
  { cve: 'CVE-2026-66066', target: 'libvipsで画像を処理し、信頼できないユーザーから画像のアップロードを受け付けるアプリ', fixed: '8.1.3.1' },
]
/** 見つかった脆弱性ごとに、予約サービスが対象かどうかを判定する。 */
export function judge(version: Version, photos: boolean) {
  const found = advisories.filter((a) => auditOf(version).includes(a.cve))
  const hit = photos && found.some((a) => a.cve === 'CVE-2026-66066')
  return {
    rows: found.map((a, i) => [a.cve, a.target, a.fixed, (i === found.length - 1 && hit) ? '対象になる' : '対象にならない']),
    hit,
    result: hit
      ? 'CVE-2026-66066の条件に当てはまります。予定していたデプロイを待たずに、修正されたバージョンへ更新します。'
      : found.length
        ? `${found.length}件見つかりました。今の予約サービスは対象になりません。理由を記録し、次のデプロイで更新します。`
        : '用意した2件の脆弱性はどちらも修正されています。',
  }
}

/* 非推奨の警告 */
export type Setup = 'log_all' | 'raise_all' | 'raise_fixed'
export type Code = 'before' | 'labels' | 'seat_map' | 'done'
export const setups: { value: Setup; label: string }[] = [
  { value: 'log_all', label: 'ログに書く' },
  { value: 'raise_all', label: 'すべて例外にする' },
  { value: 'raise_fixed', label: '直した警告だけを例外にする' },
]
export const codes: { value: Code; label: string }[] = [
  { value: 'before', label: '直す前' },
  { value: 'labels', label: '名札を直した' },
  { value: 'seat_map', label: 'ほかの担当者が座席表を追加した' },
  { value: 'done', label: '2か所とも直した' },
]
/** 複数の行に分かれた警告を1件にまとめ、同じ警告の回数を数える。 */
const warnings = (log: string[]) => {
  const all = log.join('\n').split(/\n(?=DEPRECATION WARNING:)/).filter(Boolean).map((w) => w.replaceAll('\n', ' '))
  return [...new Set(all)].map((text) => ({ text, times: all.filter((t) => t === text).length }))
}
export function runTests(setup: Setup, code: Code) {
  const got = data.deprecations.find((d) => d.setup === setup && d.code === code)!
  const examples: Example[] = got.examples
  const failed = examples.filter((e) => !e.passed)
  const logged = warnings(got.log)
  return {
    examples,
    failed,
    logged,
    result: `${examples.length}件のテスト${failed.length ? `のうち${failed.length}件が失敗しました` : 'がすべて成功しました'}。ログに書かれた警告は${logged.length ? `${logged.length}種類です` : 'ありません'}。`,
  }
}

/* Rubyのバージョン */
export type Ruby = '3.3.0' | '3.4.13'
export type Gemfile = 'before' | 'after'
export const rubies: { value: Ruby; label: string }[] = [
  { value: '3.3.0', label: '3.3.0（会場のPC）' },
  { value: '3.4.13', label: '3.4.13（開発環境と本番）' },
]
export const gemfiles: { value: Gemfile; label: string }[] = [
  { value: 'before', label: 'csvがない' },
  { value: 'after', label: 'csvがある' },
]
export function runBadges(ruby: Ruby, gemfile: Gemfile) {
  const got = data.badges.find((b) => b.ruby === ruby && b.gemfile === gemfile)!
  const warned = got.output.includes('warning')
  return {
    output: got.output,
    fit: got.status === 0,
    result: got.status
      ? 'csvを読み込めず、LoadErrorで終了しました。名札は1枚も作られていません。'
      : warned
        ? '名札のデータを出力しました。1行目はRuby 3.4でcsvの扱いが変わることを知らせる警告です。'
        : '名札のデータを出力しました。警告はありません。',
  }
}

/* 設定のデフォルト値 */
export const operations = ['rename', 'callbacks', 'readonly'] as const
export type Operation = (typeof operations)[number]
export const optionNames: Record<Operation, string> = {
  rename: '名前の変更で発行されたSQL',
  callbacks: '予約の作成をコミットした後の処理',
  readonly: '変更できない受付番号に別の値を代入した結果',
}
type Step = (typeof data.steps)[number]
const describe = (step: Step, operation: Operation): string[] => {
  if (operation === 'readonly') return [step.readonly.includes('Error') ? step.readonly : `例外は発生せず、受付番号は${step.readonly}のまま`]
  return step[operation]
}
/** 有効にした設定ごとに、同じ3つの操作の結果を、7.0のデフォルト値の場合と比べる。 */
export function compare(on: readonly Operation[]) {
  const index = operations.flatMap((o, i) => (on.includes(o) ? [i] : []))
  const before = data.steps[0]
  const after = data.steps.find((s) => s.on.join() === index.join())!
  const rows = operations.map((name) => {
    const [x, y] = [describe(before, name), describe(after, name)]
    return { name, before: x, after: y, changed: x.join() !== y.join() }
  })
  const changed = rows.filter((r) => r.changed).length
  return {
    lines: data.options.map((text, i) => ({ text: (index.includes(i) ? '' : '# ') + text, state: index.includes(i) ? ('on' as const) : undefined })),
    rows,
    changed,
    result: changed ? `有効にした設定は${index.length}つ、結果が変わった操作は${changed}つです。` : 'まだどの設定も有効にしていません。3つの操作の結果は7.0のデフォルト値と同じです。',
  }
}

/* 順番とロールバック */
export type Plan = 'once' | 'twice'
export type Stage = 'one' | 'all' | 'back'
export const plans: { value: Plan; label: string }[] = [
  { value: 'once', label: '1回のデプロイで切り替える' },
  { value: 'twice', label: '先に両方の鍵で読めるようにする' },
]
export const stages: { value: Stage; label: string }[] = [
  { value: 'one', label: 'app01だけを切り替えた' },
  { value: 'all', label: '3台とも切り替えた' },
  { value: 'back', label: 'ロールバックした' },
]
type Setting = 'old' | 'old_ready' | 'new' | 'new_ready'
const settingNames: Record<Setting, string> = {
  old: '前の鍵だけ',
  old_ready: '前の鍵で保存、両方を読める',
  new: '新しい鍵だけ',
  new_ready: '新しい鍵で保存、両方を読める',
}
export function signedIn(plan: Plan, stage: Stage) {
  const [before, after]: Setting[] = plan === 'once' ? ['old', 'new'] : ['old_ready', 'new_ready']
  const servers: Setting[] = { one: [after, before, before], all: [after, after, after], back: [before, before, before] }[stage]
  const read = (reader: Setting, cookie: Setting) => data.cookies.find((c) => c.reader === reader)![cookie]
  const rows = [
    { name: '伊藤さん（切り替える前にログイン）', cookie: before },
    { name: '青木さん（切り替えた後のapp01でログイン）', cookie: after },
  ].map((who) => ({ name: who.name, status: servers.map((s) => read(s, who.cookie)) }))
  const lost = rows.filter((r) => r.status.some((s) => s === 401))
  return {
    servers: servers.map((s) => settingNames[s]),
    rows,
    fit: !lost.length,
    result: lost.length
      ? `${lost.map((r) => r.name.slice(0, 4)).join('と')}のCookie${stage === 'one' ? 'を読めないサーバーがあります。そのサーバーに届くと、' : 'は、どのサーバーでも読めません。'}ログインし直すことになります。`
      : 'どのサーバーに届いても、2人ともログインしたままです。',
  }
}
