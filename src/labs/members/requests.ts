import data from '../../../examples/personal_data/records.json'

/** 第17章「名前が残る場所」と「開示と削除の依頼」の記録。 */
export const { error, restored, again, failure } = data
export const sameWord = data.same_word
/** ログのテストが見つけた、名前の入った行 */
export const logged = data.log_test.written.logged[0].replace(/^\+/, '')

export type View = 'places' | 'file'
export const views: { value: View; label: string }[] = [
  { value: 'file', label: '本人に渡すデータ' },
  { value: 'places', label: '名前が残っている場所' },
]
const found = { before: data.before, ...data.ways }
export type Way = keyof typeof found
export const moments: { value: Way; label: string }[] = [
  { value: 'before', label: '削除する前' },
  { value: 'row', label: '予約番号12を削除した後' },
]
export const ways: { value: Way; label: string }[] = [
  { value: 'row', label: '予約番号12を削除' },
  { value: 'account', label: '会員の行も削除' },
  { value: 'list', label: '決めたとおりに処理' },
]
export type Source = 'raw' | 'chosen'
export const sources: { value: Source; label: string }[] = [
  { value: 'raw', label: '見つかった行をそのまま' },
  { value: 'chosen', label: '項目を選んで作る' },
]

/** 消した後に、場所ごとに見つかった値。left は佐々木さんの名前かメールアドレスが残っている場所。 */
export function placesOf(way: Way) {
  const { columns, log, backup, reservations, email } = found[way]
  const name = (id: number) => (reservations.find((row) => row[0] === id)?.[1] ?? '行がない') as string
  const rows: [place: string, value: string, column?: string][] = [
    ['会員のメールアドレス', email ?? '行がない', 'accounts 107 email'],
    ['予約番号8の名前（前の予約）', name(8), 'reservations 8 name'],
    ['予約番号12の名前', name(12), 'reservations 12 name'],
    ['林さんの予約のメモ', '佐々木さんと同じ班を希望します', 'reservations 9 note'],
    ['Railsのログ', `${log.at(-1)}（同じ形の行が${log.length}行）`],
    ['前の日のバックアップ', `会員${backup.accounts}行、予約${backup.reservations}行`],
  ]
  // 決めたとおりに処理した後も残る場所には、これからすることを決めてある
  const plans = way === 'list' ? ['', '', '', '法務の担当者に確認する', '30日後に削除する', '35日後に削除する'] : []
  return rows.map(([place, value, column], i) => {
    const left = !column || columns.includes(column)
    return { place, value, left, state: left ? plans[i] || '残っている' : 'なくなった' }
  })
}
export const historyOf = (way: Way) => found[way].changes.length

const { raw, chosen } = data.files
const cell = (table: string, ids: number[]) => raw.filter((row) => row.table === table && ids.includes(row.id))
const [, , theirs] = raw.filter((row) => row.table !== 'booking_changes')
const actors = [...new Set(raw.flatMap((row) => row.actor_id ?? []))]

/** 渡すデータに入った値と、渡す前に確認すること。 */
export function fileOf(source: Source): { item: string; value: string; check: string; fit: boolean }[] {
  if (source === 'raw')
    return [
      { item: '会員', value: `${raw[0].email}、password_digest ${raw[0].password_digest}`, check: 'パスワードのハッシュ値が入っている', fit: false },
      ...cell('reservations', [8, 12]).map((row) => ({ item: `予約番号${row.id}`, value: `${row.name}、${row.note}、${row.status}`, ...own(row.note!) })),
      { item: `予約番号${theirs.id}`, value: `${theirs.name}、${theirs.note}、${theirs.status}`, check: '林さんの予約が入っている', fit: false },
      { item: '変更履歴', value: `actor_id ${actors.join('、')}`, check: `${actors[1]}は主催者の会員ID`, fit: false },
    ]
  return [
    { item: '会員', value: chosen.メールアドレス, check: '渡してよい', fit: true },
    ...chosen.予約.flatMap((row) => [
      { item: `予約番号${row.予約番号}`, value: `${row.イベント}、${row.名前}、${row.貸し出しメモ}、${row.状態}`, ...own(row.貸し出しメモ) },
      { item: '　変更', value: row.変更.join('、'), check: '渡してよい', fit: true },
    ]),
  ]
}
const own = (note: string) =>
  note.includes('林さん') ? { check: '本人が書いた文に林さんの名前がある', fit: false } : { check: '渡してよい', fit: true }

export function summaryOf(view: View, way: Way, source: Source) {
  if (view === 'file')
    return source === 'raw'
      ? 'ほかの人の情報と、社内で使う値が入っています。'
      : '残った確認は予約番号8のメモを渡してよいかの1つです。'
  const left = placesOf(way).filter((row) => row.left).length
  const history = historyOf(way)
  return `${left}か所に残っています。変更履歴は${history === 4 ? '4件とも読めます' : history ? `4件のうち${history}件を読めます` : '4件とも読めません'}。`
}
