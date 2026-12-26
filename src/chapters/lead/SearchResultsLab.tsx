import { Image, Search } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { cardNote, cardsOf, heads, places, type Head, type Place } from '../../labs/lead/oldUrls'

export interface CardView {
  head: Head
  place: Place
}
export function SearchResultsLab({ view, select }: { view: CardView; select: (v: CardView) => void }) {
  const cards = cardsOf(view.head)
  const search = view.place === 'search'
  const [first] = cards
  return (
    <Lab
      title="募集ページの題と説明が使われる場所"
      icon={Search}
      badge="シミュレーション"
      options={
        <>
          <Choice label="募集ページのHTML" options={heads} value={view.head} onChange={(head) => select({ ...view, head })} />
          <Choice label="表示される場所" options={places} value={view.place} onChange={(place) => select({ ...view, place })} />
        </>
      }
      tone={view.head === 'titles' ? 'good' : 'bad'}
      result={cardNote(view)}
    >
      <ol className="link-cards" aria-label={search ? '検索結果' : 'チャットに送ったURL'}>
        {cards.map((c) => (
          <li key={c.url}>
            {!search && c.image && (
              <span className="thumb">
                <Image size={22} aria-hidden />
                画像
              </span>
            )}
            <div>
              <small>{c.url}</small>
              <b>{search ? c.title : (c.ogTitle ?? c.title)}</b>
              <p>{c.description ?? '説明は指定されていません。'}</p>
            </div>
          </li>
        ))}
      </ol>
      <Rows
        label="1つ目の募集ページのHTMLに書いた値"
        columns={['名前', '1つ目の募集ページのHTMLに書いた値']}
        rows={[
          ['title', first.title],
          ['description', first.description ?? 'なし'],
          ['canonical', first.canonical ?? 'なし'],
          ['og:title', first.ogTitle ?? 'なし'],
          ['og:image', first.image ?? 'なし'],
        ]}
      />
    </Lab>
  )
}
