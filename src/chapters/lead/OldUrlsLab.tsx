import { CornerUpRight } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { openOld, pages, ways, type OldPage, type Way } from '../../labs/lead/oldUrls'

export function OldUrlsLab({ way, page, select }: { way: Way; page: OldPage; select: (way: Way, page: OldPage) => void }) {
  const got = openOld(way, page)
  return (
    <Lab
      title="検索結果から前のURLを開く"
      icon={CornerUpRight}
      badge="実行記録"
      options={
        <>
          <Choice label="前のURLの扱い" options={ways} value={way} onChange={(v) => select(v, page)} />
          <Choice label="開くページ" options={pages} value={page} onChange={(v) => select(way, v)} />
        </>
      }
      tone={way === 'page' ? 'good' : 'bad'}
      result={got.note}
    >
      <Rows
        label="ブラウザのリクエストと、届いたレスポンス"
        columns={['リクエストしたURL', 'ステータスコード', '転送先（Location）']}
        rows={got.hops.map((h) => [h.url, h.status, h.next])}
      />
      <Rows label="表示されたページ" columns={['ページの題', '申し込みのリンク']} rows={[[got.title, got.open ? 'ある' : 'ない']]} />
    </Lab>
  )
}
