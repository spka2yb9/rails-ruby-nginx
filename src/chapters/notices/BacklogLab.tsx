import { Hourglass } from 'lucide-react'
import { Choice, Range } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { caps, count, drainResult, queues, rateBars, stackBars, type Pile } from '../../labs/notices/backlog'

export function BacklogLab({ pile, select }: { pile: Pile; select: (v: Pile) => void }) {
  const result = drainResult(pile)
  const range = (label: string, key: 'stack' | 'threads' | 'seconds' | 'arriving', min: number, max: number, step: number, format: (v: number) => string) => (
    <Range label={label} min={min} max={max} step={step} value={pile[key]} onChange={(v) => select({ ...pile, [key]: v })} format={format} />
  )
  return (
    <Lab
      title="たまったジョブが空になるまでの時間を計算する"
      icon={Hourglass}
      badge="シミュレーション"
      options={
        <>
          {range('たまっているお知らせ', 'stack', 5_000, 300_000, 5_000, (v) => count(v) + '件')}
          {range('スレッド', 'threads', 5, 50, 5, (v) => v + '本')}
          {range('1件にかかる時間', 'seconds', 0.05, 1, 0.05, (v) => v.toFixed(2) + '秒')}
          {range('1秒に追加される件数', 'arriving', 0, 40, 5, (v) => v + '件')}
          <Choice label="配信サービスの上限" options={caps} value={pile.cap} onChange={(cap) => select({ ...pile, cap })} />
          <Choice label="確認メールのキュー" options={queues} value={pile.queue} onChange={(queue) => select({ ...pile, queue })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Bars label="1秒あたりの件数" rows={rateBars(pile)} unit="件" />
      <Bars label="たまっている件数の変化" rows={stackBars(pile)} unit="件" />
    </Lab>
  )
}
