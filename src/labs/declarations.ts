import data from '../../examples/runtime/methods.json'

export type Selection = { many: boolean; one: boolean; scope: 'none' | 'direct' | 'concern' }
export type Call = 'access' | 'ids' | 'parent' | 'all' | 'roster'
export type View = Selection & { call: Call }
export const full: Selection = { many: true, one: true, scope: 'direct' }
export const probes = [
  ['access', 'event.reservations', 'event.reservations.class.name'],
  ['ids', 'event.reservation_ids', 'event.reservation_ids.sort'],
  ['parent', 'reservation.event', 'reservation.event.id'],
  ['all', 'Reservation.confirmed', 'Reservation.confirmed.order(:id).ids'],
  ['roster', 'event.reservations.confirmed', 'event.reservations.confirmed.order(:id).ids'],
] as const

export function sampleFor({ many, one, scope }: Selection) {
  const sample = data.samples.find((s) => s.many === many && s.one === one && s.scope === scope)
  if (!sample) throw Error('この組み合わせの実行記録がありません。')
  return sample
}
export type RecordSet = ReturnType<typeof sampleFor>
type Reading = RecordSet[Call]
export function summary(result: Reading) {
  if (result.missing) return '呼び出せません'
  if (Array.isArray(result.value)) return '[' + result.value.join(', ') + ']'
  return typeof result.value === 'string' ? 'CollectionProxy' : 'イベント' + result.value
}
export function explainCall(readings: RecordSet, call: Call) {
  const result = readings[call]
  if (result.missing) {
    return {
      reservations: 'イベントから予約を取得するには、Event に has_many :reservations を書きます。',
      reservation_ids:
        '予約番号をまとめて取得する reservation_ids も、Event に has_many :reservations を書くと使えます。',
      event: '予約からイベントを取得するには、Reservation に belongs_to :event を書きます。',
      confirmed: '予約中のレコードに絞り込むには、Reservation に confirmed スコープを定義します。',
    }[result.missing]
  }
  switch (call) {
    case 'access':
      return 'イベント7の予約を扱うオブジェクトが返りました。この時点では、まだ予約を読み込んでいません。'
    case 'ids':
      return 'イベント7の予約番号です。キャンセル済みの1番も、このイベントの予約として残っています。'
    case 'parent':
      return '2番の予約の event_id は7です。この値を使って、イベント7を検索しました。'
    case 'all':
      return '予約中という条件だけで検索すると、写真教室の4番も含まれます。'
    case 'roster':
      return 'イベント7の予約から予約中のものだけに絞り込むと、2番と3番が残ります。'
  }
}
