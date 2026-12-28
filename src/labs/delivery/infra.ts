import records from '../../../examples/infra/records.json'

export const infraData = records

/* 0 app03の作り方。2MBの名簿を続けて6回送り、申し込みを3回送った後のログも調べた */
export const ways = [
  { value: 'runbook', label: '手順書のとおり' },
  { value: 'copy', label: 'app01を複製' },
  { value: 'file', label: 'リポジトリのファイルから' },
] as const
export type Way = (typeof ways)[number]['value']
export const uploadRows = (way: Way) =>
  records.by_hand[way].map(({ server, uploads, logged }) => [server, ...uploads, `${logged}件`])
export function describeWay(way: Way) {
  const names = (test: (s: (typeof records.by_hand)[Way][number]) => boolean) =>
    records.by_hand[way].filter(test).map((s) => s.server)
  const failed = names((s) => s.uploads.includes('413'))
  const logged = names((s) => s.logged > 0)
  return [
    failed.length ? `${failed.join('、')}に届いた名簿は2回とも413になりました。` : '名簿は6回とも成功しました。',
    logged.length ? `${logged.join('と')}のログに、メールアドレスが残っています。` : 'メールアドレスはどのログにも残っていません。',
  ].join('')
}

/* 1と2 planの出力を、同じ種類のリソースごとにまとめる */
export interface Plan {
  code: number
  plan: string
  lines: string[]
  error?: string
  items: { address: string; symbol: string; because?: string[]; diff?: Record<string, unknown[]>; moved_from?: string }[]
}
export const plans = records.plans as unknown as Record<keyof typeof records.plans, Plan>
const quoted = (v: unknown) => (typeof v === 'string' ? `"${v}"` : String(v))
export function planRows({ items }: Plan): string[][] {
  const groups = new Map<string, string[]>()
  for (const { address, symbol, because = [], diff = {}, moved_from } of items) {
    const [name] = address.split('[')
    const settings = [
      ...Object.entries(diff).map(([key, [before, after]]) => `${key}　${quoted(before)} → ${quoted(after)}`),
      ...because.filter((key) => !(key in diff)),
      ...(moved_from ? [`${moved_from.split('[')[0]} から名前だけを変更`] : []),
    ]
    const row = groups.get(symbol + name) ?? [symbol || 'なし', name, '0', settings.join('、')]
    row[2] = String(Number(row[2]) + 1)
    groups.set(symbol + name, row)
  }
  return [...groups.values()]
}
/** planの最後の行を、作成、変更、削除の件数に直す */
export function counts({ plan }: Plan) {
  const found = plan.match(/(\d+) to add, (\d+) to change, (\d+) to destroy/)
  return found ? `作成${found[1]}件、変更${found[2]}件、削除${found[3]}件です。` : '変更はありません。'
}
/** 1つのリソースについて表示した行 */
export function block(lines: string[], address: string) {
  const start = lines.findIndex((l) => l.startsWith(`  # ${address} `))
  const end = lines.findIndex((l, i) => i > start && /^(Plan:| {2}# (?!\())/.test(l))
  return lines.slice(start, end).join('\n')
}

export const changes = [
  { value: 'add', label: 'app03を追加' },
  { value: 'resize', label: 'サーバーの大きさ' },
  { value: 'ami', label: 'AMI' },
  { value: 'rename', label: 'リソースの名前' },
  { value: 'moved', label: '名前（moved）' },
  { value: 'encrypt', label: 'DBの暗号化' },
] as const
export type Change = (typeof changes)[number]['value']
export const edited: Record<Change, string> = {
  add: 'app_servers = ["app01", "app02", "app03"]',
  resize: 'instance_type = "t3.large"',
  ami: 'ami = "ami-0fedcba9876543210"',
  rename: 'resource "aws_instance" "web" {',
  moved: 'resource "aws_instance" "web" { と、movedブロック',
  encrypt: 'storage_encrypted = true',
}
const applied: Record<Change, string> = {
  add: 'app01とapp02のIDは変わりません。',
  resize: 'applyすると、IDは同じままですが、大きさを変える間は3台とも停止しました。',
  ami: 'applyすると、3台を同時に削除してから作り直し、その間は動いているサーバーが0台になりました。',
  rename: 'AWSの設定は同じなのに、3台を削除して作り直します。',
  moved: '今のサーバーのまま、名前だけが変わります。',
  encrypt: '今のDBを削除し、空のDBを作ります。',
}
export const describeChange = (change: Change) => counts(plans[change]) + applied[change]
export const safe = (change: Change) => change === 'add' || change === 'moved'

/* 2 コードを変えていないのに、実物が変わった */
export const drifts = [
  { value: 'rule_changed', label: 'ルールを変えた' },
  { value: 'rule_added', label: 'ルールを追加した' },
  { value: 'resized', label: 'サーバーを大きくした' },
  { value: 'state_lost', label: 'stateを失った' },
] as const
export type Drift = (typeof drifts)[number]['value']
export const happened: Record<Drift, string> = {
  rule_changed: '80番ポートの接続元を0.0.0.0/0に変えた',
  rule_added: '22番ポートへの接続を許可するルールを追加した',
  resized: 'app02をt3.xlargeに変えた',
  state_lost: 'terraform.tfstateを削除した',
}
const compared: Record<Drift, string> = {
  rule_changed: 'applyすると、接続元をコードの値に戻します。',
  rule_added: '追加したルールはplanに表示されません。',
  resized: 'applyすると、app02を停止して元の大きさに戻します。',
  state_lost: 'app01〜app03は動いているのに、もう3台作ります。',
}
/** ECSのサービスで、ほかの仕組みが変えた2つの値。空きを詰め、長い行は途中で改行する */
export const outsideLines = plans.scaled.lines
  .filter((line) => line.startsWith('      ~ '))
  .map((line) => line.trim().replace(/ +=/, ' =').replace(' -> "', '\n    -> "'))
  .join('\n')
export const describeDrift = (drift: Drift) => counts(plans[drift]) + compared[drift]
export const ruleRows = () =>
  records.rules.map(({ port, from, description }) => [String(port), from, description, port === 80 ? 'ある' : 'ない'])

/* 3 Nginxの設定を3台に配布するスクリプト。前後に、2MBと12MBの名簿を各サーバーに送った */
export const scenes = [
  { value: 'first_time', label: '1回目' },
  { value: 'second_time', label: 'もう一度実行' },
  { value: 'direct_edit', label: 'app02を直接変えた後' },
  { value: 'typo', label: '書き間違えた設定' },
] as const
export type Scene = (typeof scenes)[number]['value']
export function sceneRows(scene: Scene) {
  const { before, after, output } = records.distribute[scene]
  return (['app01', 'app02', 'app03'] as const).map((server) => [
    server,
    before[server].join('　'),
    output.find((line) => line.startsWith(server))?.split(' ')[1] ?? '実行していない',
    after[server].join('　'),
  ])
}
export const describeScene: Record<Scene, string> = {
  first_time: '3台とも書き換えました。2MBの名簿はどのサーバーでも成功します。',
  second_time: '3台ともファイルと同じ内容なので、何も変えていません。',
  direct_edit: 'app02だけをリポジトリの内容に戻しました。',
  typo: 'app01の確認で失敗し、そこで止まりました。3台とも前の設定のまま動いています。',
}

/* 4 半年間に変えた回数と、コードに取り込む日数。教材で用意した架空の記録 */
export const targets = [
  { id: 'rules', name: 'セキュリティグループ', changed: 14, days: 2, risk: 'DBに外から接続できるようになる' },
  { id: 'nginx', name: 'Nginxとsystemd', changed: 9, days: 4, risk: '1台だけエラーを返す' },
  { id: 'servers', name: 'サーバーと転送先', changed: 6, days: 3, risk: '追加したサーバーにリクエストが届かない' },
  { id: 'roles', name: 'IAMロール', changed: 5, days: 4, risk: '必要のない操作まで許可する' },
  { id: 'dns', name: 'DNS', changed: 1, days: 1, risk: 'サイトを開けなくなる' },
  { id: 'db', name: 'DB', changed: 1, days: 3, risk: '作り直すとデータを失う' },
  { id: 'network', name: 'VPCとサブネット', changed: 0, days: 4, risk: '作り直すとすべてのサーバーが止まる' },
] as const
export type Target = (typeof targets)[number]['id']
export const total = (picked: readonly Target[]) =>
  targets
    .filter((t) => picked.includes(t.id))
    .reduce((sum, t) => ({ changed: sum.changed + t.changed, days: sum.days + t.days }), { changed: 0, days: 0 })
export const targetRows = (picked: readonly Target[]) =>
  targets.map((t) => [t.name, `${t.changed}回`, `${t.days}日`, t.risk, picked.includes(t.id) ? 'コード' : '手作業'])
export function describeTargets(picked: readonly Target[]) {
  const { changed, days } = total(picked)
  const all = total(targets.map((t) => t.id)).changed
  const kept = !changed
    ? 'のうち、コードの変更として残るものはありません'
    : `${changed === all ? 'すべて' : `のうち${changed}回`}がコードの変更として残ります`
  return picked.length
    ? `半年間の変更${all}回${kept}。取り込みに${days}日かかります。`
    : `半年間の変更${all}回はすべて手作業のままです。`
}
