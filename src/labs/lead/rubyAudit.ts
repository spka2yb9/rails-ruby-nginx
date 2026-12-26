import records from '../../../examples/ruby_version_audit/records.json'

export const rubyVersions = [
  { value: '3.4.8', label: '3.4.8' },
  { value: '3.4.12', label: '3.4.12' },
  { value: '3.4.13', label: '3.4.13' },
] as const
export type RubyVersion = (typeof rubyVersions)[number]['value']

/** 対象になる条件が同じ脆弱性をまとめたもの */
const groups = [
  {
    ids: ['CVE-2026-132825'],
    app: 'ISO-8859-1などの文字コードの文字列を、大文字に変換するアプリ',
    ours: '当てはまる。Rackが変換している',
    hit: true,
  },
  {
    ids: ['CVE-2026-110264', 'CVE-2026-93577', 'CVE-2026-89078', 'GHSA-3p8q-wmhx-vm2w', 'GHSA-7whj-cfh7-xgm4', 'GHSA-7x2q-68qv-6p8x', 'GHSA-wpqw-5qxg-m68r'],
    app: 'ユーザーが入力した文字列を、正規表現として使うアプリ',
    ours: '使っていない',
    hit: false,
  },
  {
    ids: ['GHSA-pvgc-g7gj-pv6h'],
    app: '大文字と小文字を区別しない後方参照の正規表現を、ユーザーの文字列と照合するアプリ',
    ours: 'その書き方の正規表現はない',
    hit: false,
  },
  {
    ids: ['GHSA-87fm-7w84-j2px'],
    app: '変換した後に4GiBを超える文字列の、大文字と小文字を変換するアプリ',
    ours: 'Nginxが10MBを超えるリクエストを拒否する',
    hit: false,
  },
  {
    ids: ['CVE-2026-41316'],
    app: 'ユーザーが送ったデータを Marshal.load に渡すアプリ',
    ours: '渡していない',
    hit: false,
  },
]

export function pickRubyAudit(version: RubyVersion) {
  const { output } = records.find((r) => r.version === version)!
  const entries = output.split('\n\n').filter((e) => e.startsWith('Name:'))
  const ids = entries.map((e) => /^Advisory: (.+)$/m.exec(e)![1])
  const rows = groups.map((g) => ({ ...g, count: g.ids.filter((id) => ids.includes(id)).length })).filter((g) => g.count)
  const urgent = entries.find((e) => e.includes('CVE-2026-132825'))
  return {
    count: entries.length,
    rows,
    /** 予約サービスが条件に当てはまる1件と、最後の行 */
    output: urgent ? `${urgent}\n\n${output.split('\n').at(-1)}` : output,
    result: entries.length
      ? `${entries.length}件のうち1件の条件に、予約サービスが当てはまります。ログインしていない人でも攻撃できます。`
      : 'Ruby本体の脆弱性は見つかりませんでした。',
  }
}
