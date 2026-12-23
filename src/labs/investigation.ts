import record from '../../examples/investigation/records.json'

export const filters = [
  { value: 'list', label: 'なし（一覧）' },
  { value: '2', label: '2番' },
  { value: '3', label: '3番' },
  { value: '1', label: '1番' },
  { value: '4', label: '4番' },
  { value: '2x', label: '2x' },
] as const

export type Query = {
  number: (typeof filters)[number]['value']
  role: 'host' | 'other'
  version: 'before' | 'after'
}
export const initialQuery: Query = { number: 'list', role: 'host', version: 'before' }
export type RequestRecord = (typeof record.cases)[number]
export function requestFor({ number, role, version }: Query) {
  const request = record.cases.find(
    (c) => c.version === version && c.role === role && c.number === (number === 'list' ? null : number),
  )
  if (!request) throw new Error('この条件の実行記録がありません。')
  return request
}

export const entries = {
  event: [
    'イベントを取得する',
    'ログイン中の主催者が担当するイベントから、IDが7のイベントを取得します。別の主催者の場合は、この行で処理が止まります。',
  ],
  number: [
    'パラメータの番号を調べる',
    '番号を指定しなければ nil になります。番号を指定したときは、値を囲む引用符にも注目してください。',
  ],
  rows: [
    '取得した名簿を見る',
    '予約番号と名前の組が並んでいます。検索する番号がここにあれば、DBからの取得までは成功しています。',
  ],
  index: [
    '番号で名前を検索する',
    '検索する番号は、キーの一覧にありません。修正前と修正後で、この次の処理を比べてみましょう。',
  ],
  name: [
    '見つかった名前を確認する',
    '名前が見つかれば表示します。名簿にない番号なら nil になるので、この行で404を返します。',
  ],
}

export function moment(step: RequestRecord['steps'][number]) {
  const variable = step.values[0]?.[0]
  if (variable === 'number') return step.values.length > 1 ? 'index' : 'number'
  if (variable === 'name' || variable === 'rows') return variable
  return 'event'
}

export function explainStep(step: RequestRecord['steps'][number]) {
  const key = moment(step)
  if (key === 'index' && step.values[2]) {
    const [expression, , type] = step.values[2]
    const same = step.values[0][2] === type
    return (
      'number と ' +
      expression +
      ' を比べましょう。' +
      (same
        ? 'どちらも文字列です。番号と型が一致するので、名前が見つかります。'
        : '同じ数字に見えても、文字列と整数は別のキーとして扱われます。')
    )
  }
  return entries[key][1]
}

export function conclusion(item: RequestRecord) {
  if (item.error)
    return '番号に対応する名前を取り出すところで例外が発生しました。直前の値とバックトレースを調べましょう。'
  if (item.role === 'other') return 'この主催者は天体観測会を担当していないので、名簿を取得する前に404を返しました。'
  if (item.number === null)
    return '予約中の2人が表示されました。次は主催者とコードを変えずに「2番」を選んでください。'
  if (item.status === 200)
    return '番号に対応する名前が返りました。「1番」を選び、キャンセル済みの予約が検索結果に出ないことも確認しましょう。'
  if (item.number === '1') return '1番はキャンセル済みです。レコードは残っていますが、当日の名簿には載りません。'
  if (item.number === '4') return '4番は写真教室の予約なので、天体観測会の名簿には含まれません。'
  return '2x という予約番号はありません。2番の伊藤さんの名前も返していません。'
}
export function frames(item: RequestRecord) {
  return item.frames.map((f) => f.method + '　' + f.file + ':' + f.line).join('\n')
}
export const failed = requestFor({ ...initialQuery, number: '2' })
export const repaired = requestFor({ ...initialQuery, number: '2', version: 'after' })
