import { ArrowLeftRight } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { failover, noteOf, settings, times, ways, type Setting, type Way } from '../../labs/incident/failover'
import { Spans } from '../waiting/parts'

export interface FailoverView {
  way: Way
  setting: Setting
}
export function FailoverLab({ view, select }: { view: FailoverView; select: (v: FailoverView) => void }) {
  const { way, setting } = view
  const got = failover(way, setting)
  return (
    <Lab
      title="DBを切り替えながら申し込みを送る"
      icon={ArrowLeftRight}
      badge="実行記録"
      options={
        <>
          <Choice label="故障したdb01との接続" options={ways} value={way} onChange={(way) => select({ ...view, way })} />
          <Choice label="database.yml" options={settings} value={setting} onChange={(setting) => select({ ...view, setting })} />
        </>
      }
      tone={got.recovered === undefined ? 'bad' : 'good'}
      result={noteOf(way, setting)}
    >
      <Spans label="申し込みと募集ページの表示を、交互に送った結果" unit="秒" rows={got.rows} end={times.last} />
      <Rows
        label="申し込みの結果"
        columns={['失敗した申し込み', '最も長く待った時間', 'Pumaを再起動した後']}
        rows={[
          [
            `${got.failures}件`,
            got.longest >= 1 ? `${got.longest}秒` : '1秒未満',
            `${got.restarted.server}で成功`,
          ],
        ]}
      />
    </Lab>
  )
}
