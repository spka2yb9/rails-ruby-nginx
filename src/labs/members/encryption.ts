import records from '../../../examples/note_encryption/records.json'

/** 第17章「カラムの暗号化」「暗号化の移行と鍵」の記録。 */
export const { modes, migration } = records
export const illness = 'ぜんそくがあるので、吸入器を持って行きます'

export type Saving = keyof typeof modes
export const savings: { value: Saving; label: string }[] = [
  { value: 'plain', label: 'そのまま保存する' },
  { value: 'encrypted', label: 'encrypts :note' },
  { value: 'deterministic', label: 'deterministic: true も付ける' },
]

/** 表に収まるように、暗号文の途中を省く。 */
export const short = (text: string) => text.replaceAll('`', '').replace(/(\{\\?"p\\?":\\?"[^"\\]{8})[^}]*\}\}/g, '$1…')

export interface Sight {
  who: string
  how: string
  value: string
  readable: boolean
  /** 仕事でメモを読む必要がある人 */
  needed: boolean
}
/** 森さんのメモが、見る人と方法ごとにどう見えたか。 */
export function sightsOf(saving: Saving): Sight[] {
  const record = modes[saving]
  const rows: [string, string, string][] = [
    ['DBの管理者', 'テーブルを SELECT で読む', record.select],
    ['バックアップを預かる会社', 'ダンプしたファイルを開く', record.dump],
    ['開発者', '開発環境のSQLのログを読む', record.sql],
    ['開発者', 'コンソールで ticket を表示する', record.inspect],
    ['開発者', 'コンソールで ticket.note を実行する', record.note],
    ['貸し出し担当', '予約の画面を開く', record.screen],
  ]
  return rows.map(([who, how, value]) => ({
    who,
    how,
    value: short(value),
    readable: value.includes(illness),
    needed: who === '貸し出し担当',
  }))
}

const list = (ids: number[]) => (ids.length ? '予約番号' + ids.join('と') : '見つからない')
export function searchesOf(saving: Saving): [code: string, found: string][] {
  const { where, like, same } = modes[saving]
  return [
    ['where(note: "双眼鏡を借りたい")', list(where)],
    ['where("note LIKE ?", "%双眼鏡%")', list(like)],
    ['保存された値が同じ予約', same.length ? list(same[0]) : 'なし'],
  ]
}

export type Code = keyof typeof migration.states.before.read
export const codes: { value: Code; label: string }[] = [
  { value: 'plain', label: 'encrypts なし' },
  { value: 'encrypted', label: 'encrypts :note' },
  { value: 'migrating', label: 'support_unencrypted_data: true も付ける' },
]
export type Stage = keyof typeof migration.states
export const stages: { value: Stage; label: string }[] = [
  { value: 'before', label: '暗号化する前' },
  { value: 'during', label: '一部だけ暗号文' },
  { value: 'after', label: 'すべて暗号文' },
]

export type Outcome = 'text' | 'cipher' | 'error'
const outcomeOf = (shown: string): Outcome => (shown.startsWith('ActiveRecord::') ? 'error' : shown.startsWith('{"p":') ? 'cipher' : 'text')
/** 例外は、クラスの名前だけを残す。 */
export const plainly = (shown: string) => short(shown.replace(/ \(.*\)$/, ''))

/** 選んだコードで読んだときに、画面に出る値。 */
export const readNotes = (code: Code, stage: Stage) => {
  const { raw, read } = migration.states[stage]
  return read[code].map(([id, shown], i) => ({
    id: Number(id),
    raw: short(String(raw[i][1])),
    shown: plainly(String(shown)),
    outcome: outcomeOf(String(shown)),
  }))
}

export function summaryOf(code: Code, stage: Stage) {
  const rows = readNotes(code, stage)
  const count = (outcome: Outcome) => rows.filter((row) => row.outcome === outcome).length
  if (count('error')) return count('error') + '件のメモを復号できず、例外が発生しました。'
  if (count('cipher')) return count('cipher') + '件のメモが、暗号文のまま画面に表示されました。'
  const { left } = migration.states[stage]
  return 'すべてのメモを読めました。' + (left ? 'テーブルには平文のメモが' + left + '件残っています。' : 'テーブルに平文のメモは残っていません。')
}

const keyLabels = { old: '古い鍵だけ', both: '古い鍵、新しい鍵の順', new: '新しい鍵だけ' }
/** 鍵の設定ごとに、古い鍵で保存した予約1と、新しい鍵で保存した予約5を読んだ結果。 */
export const keyRows = (['old', 'both', 'new'] as const).map((setting) => [
  keyLabels[setting],
  ...migration.keys[setting].map(([, shown]) => plainly(String(shown))),
])
