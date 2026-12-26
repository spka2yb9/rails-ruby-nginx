import records from '../../../examples/period/records.json'

export type Find = keyof typeof records.finds
export const findNames: Record<Find, string> = {
  closed: '開始時刻を .. で探す',
  open: '開始時刻を ... で探す',
  overlap: '重なりの条件で探す',
}
/** 天体観測会の時間帯 */
export const search = { from: 19, to: 21 }

const titles = (ids: number[]) =>
  records.events
    .filter((e) => ids.includes(e.id))
    .map((e) => `「${e.title}」`)
    .join('と')
/** 天体観測会と時間が重なるイベントと、見つかったイベントを比べる。 */
export function describeFind(find: Find) {
  const { ids } = records.finds[find]
  const same = records.events.filter((e) => e.from < search.to && e.to > search.from).map((e) => e.id)
  const missed = same.filter((id) => !ids.includes(id))
  const extra = ids.filter((id) => !same.includes(id))
  return [
    `見つかったのは${titles(ids)}です。`,
    missed.length ? `時間が重なる${titles(missed)}が抜けています。` : '時間が重なるイベントがすべて入っています。',
    extra.length ? `天体観測会の後に始まる${titles(extra)}が入っています。` : '',
  ].join('')
}
