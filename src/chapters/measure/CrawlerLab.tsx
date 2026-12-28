import { Bot } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Verdicts } from '../waiting/parts'
import { crawlerRows, crawlerWays, describeCrawlers, type CrawlerWay } from '../../labs/measure/crawlers'

export function CrawlerLab({ way, select }: { way: CrawlerWay; select: (way: CrawlerWay) => void }) {
  return (
    <Lab
      title="イベントの一覧に100件を同時に送る"
      icon={Bot}
      badge="実行記録"
      options={<Choice label="Nginxの設定" options={crawlerWays} value={way} onChange={select} />}
      result={describeCrawlers[way]}
      tone={way === 'crawler' ? 'good' : 'bad'}
    >
      <Verdicts label="相手ごとの件数" columns={['開いた相手', 'Railsへ転送した', '断った', '結果']} rows={crawlerRows(way)} />
    </Lab>
  )
}
