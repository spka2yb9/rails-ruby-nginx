import records from '../../../examples/crawlers/records.json'

export const crawlerLog = records.log

export const crawlerWays = [
  { value: 'none', label: '制限しない' },
  { value: 'address', label: '送信元ごとに1秒2件' },
  { value: 'forbidden', label: 'クローラーに403' },
  { value: 'crawler', label: 'クローラーごとに1秒2件' },
] as const
export type CrawlerWay = (typeof crawlerWays)[number]['value']

const senders = [
  { id: 'crawler', name: 'クローラー（12個のIPアドレス）' },
  { id: 'school', name: '学校の40人（1つのIPアドレス）' },
  { id: 'people', name: 'ほかの20人（別々のIPアドレス）' },
] as const

/** 3種類の相手が同時に開いた件数を、Railsへ転送した分と、Nginxが断った分に分ける */
export function crawlerRows(way: CrawlerWay) {
  return senders.map(({ id, name }) => {
    const codes: Record<string, number> = records.ways[way][id].codes
    const passed = codes['200'] ?? 0
    const [code, refused] = Object.entries(codes).find(([status]) => status !== '200') ?? ['', 0]
    const outcome =
      id !== 'crawler'
        ? refused
          ? `${refused}件が開けない`
          : 'すべて開けた'
        : code === '403'
          ? '検索結果から外れる'
          : refused
            ? 'アクセスが減る'
            : '減らない'
    return {
      cells: [name, `${passed}件`, refused ? `${refused}件（${code}）` : '0件', outcome],
      fit: id === 'crawler' ? code === '429' : !refused,
    }
  })
}

export const describeCrawlers: Record<CrawlerWay, string> = {
  none: 'クローラーの40件もすべてRailsに転送しました。',
  address: `クローラーは1件も減らず、学校の${records.ways.address.school.codes['429']}人だけが一覧を開けなくなりました。`,
  forbidden: 'Railsの負荷は下がりますが、サイトのページが検索結果から外れます。',
  crawler: 'クローラーの分だけを減らしました。ほかの人は、これまでどおり開けます。',
}
