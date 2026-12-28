import records from '../../../examples/old_urls/records.json'

export const oldUrlData = records

export const ways = [
  { value: 'notice', label: '案内だけを載せる' },
  { value: 'top', label: 'トップページへまとめる' },
  { value: 'page', label: '観察会ごとに転送する' },
] as const
export type Way = (typeof ways)[number]['value']

export const pages = [
  { value: 'coming', label: '9月25日の観察会' },
  { value: 'over', label: '終わった観察会' },
  { value: 'undecided', label: '開催日が未定の観察会' },
  { value: 'top', label: '前のトップページ' },
] as const
export type OldPage = (typeof pages)[number]['value']

interface Hop {
  url: string
  status: number
  location?: string
  title?: string
  open: boolean
}

/** 前のURLを開いてから最後のページが表示されるまでの、リクエストとレスポンス。 */
export function openOld(way: Way, page: OldPage) {
  const hops: Hop[] = records.ways[way][page]
  const last = hops[hops.length - 1]
  return {
    hops: hops.map((h) => ({
      url: h.url.replace('https://', ''),
      status: h.status,
      next: h.location?.replace('https://', '') ?? 'なし',
    })),
    title: last.title ?? '',
    open: last.open,
    note: notes[way][page],
  }
}

const search = '申し込むには予約サービスを開いて観察会を探し直します。'
const list = 'ほかの団体のイベントも並ぶ一覧から、観察会を探し直します。'
/** 予約サービスの一覧に並ぶのは、受付中のイベントだけ。 */
const missing = 'この観察会は、予約サービスの一覧で探しても見つかりません。'
const absent = '開いた一覧に、この観察会は載っていません。'
const notes: Record<Way, Record<OldPage, string>> = {
  notice: { coming: search, over: missing, undecided: missing, top: search },
  top: { coming: list, over: absent, undecided: absent, top: list },
  page: {
    coming: 'そのまま申し込めます。',
    over: '受付が終わったことと、観察会の内容が分かります。',
    undecided: 'ページがないことが分かり、これから開く観察会の一覧へ進めます。',
    top: '里山クラブのこれから開く観察会が並びます。',
  },
}

export const cacheRows = (
  [
    ['Nginxの return 301', records.again.top],
    ['no-cacheの付いた301（Railsのredirect_toと同じ）', records.again.checked],
    ['Nginxの return 302', records.again.temporary],
  ] as const
).map(([name, r]) => [
  name,
  r.cache ?? 'なし',
  r.second.reached ? '届いた' : '届かなかった',
  r.second.reached ? '直した後の転送先' : '直す前の転送先',
])

/* 検索結果とチャットに表示される題 */
export const heads = [
  { value: 'untitled', label: '題を付ける前' },
  { value: 'titles', label: '題を付けた後' },
] as const
export type Head = (typeof heads)[number]['value']
export const places = [
  { value: 'search', label: '検索結果' },
  { value: 'chat', label: 'チャット' },
] as const
export type Place = (typeof places)[number]['value']

/** head の中の meta や link から、指定した名前の値を取り出す。 */
const pick = (head: string[], name: string) =>
  head.find((tag) => tag.includes(`"${name}"`))?.match(/(?:content|href)="([^"]*)"/)?.[1]
export const cardsOf = (head: Head) =>
  records[head].map((p: { url: string; title: string; head: string[] }) => ({
    url: p.url.replace('https://', ''),
    title: p.title,
    description: pick(p.head, 'description'),
    canonical: pick(p.head, 'canonical'),
    ogTitle: pick(p.head, 'og:title'),
    image: pick(p.head, 'og:image'),
  }))
export const cardNote = ({ head, place }: { head: Head; place: Place }) =>
  head === 'untitled'
    ? '2つのページの題が同じなので、どちらが9月25日の観察会か分かりません。'
    : place === 'search'
      ? '題を読むだけで、9月25日の観察会を選べます。'
      : '観察会の名前と画像が表示されます。'
