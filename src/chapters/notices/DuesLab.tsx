import { CalendarClock } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { duesResult, duesRows, duesSpans, limits, scenes, type DuesView } from '../../labs/notices/dues'
import { Spans, Verdicts } from '../waiting/parts'

export function DuesLab({ dues, select }: { dues: DuesView; select: (v: DuesView) => void }) {
  const result = duesResult(dues)
  return (
    <Lab
      title="会費の支払いと、申し込める期間を比べる"
      icon={CalendarClock}
      badge="実行記録"
      options={
        <>
          <Choice label="8月のできごと" options={scenes} value={dues.scene} onChange={(scene) => select({ ...dues, scene })} />
          <Choice label="申し込みを止める時期" options={limits} value={dues.limit} onChange={(limit) => select({ ...dues, limit })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Spans label="8月1日0時から31日24時まで" unit="日" end={31} brief rows={duesSpans(dues)} />
      <Verdicts label="できごとと、会員限定の観測会への申し込み" columns={['日時', 'できごと', '申し込み']} rows={duesRows(dues)} />
    </Lab>
  )
}
