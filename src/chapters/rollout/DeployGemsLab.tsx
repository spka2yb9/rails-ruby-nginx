import { PackageOpen } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { appsOf, deployWith, noteOf, setups, type App, type Setup } from '../../labs/rollout/deployGems'
import { Spans } from '../waiting/parts'

export interface GemView {
  setup: Setup
  app: App
}
export function DeployGemsLab({ view, select }: { view: GemView; select: (v: GemView) => void }) {
  const got = deployWith(view.setup, view.app)
  const good = view.setup === 'wait' || (view.setup === 'socket' && view.app === 'starts')
  return (
    <Lab
      title="gemのタスクでデプロイする"
      icon={PackageOpen}
      badge="実行記録"
      options={
        <>
          <Choice
            label="Pumaの設定"
            options={setups}
            value={view.setup}
            onChange={(setup) => select({ setup, app: setup === 'preload' ? 'starts' : view.app })}
          />
          <Choice label="新しいバージョン" options={appsOf(view.setup)} value={view.app} onChange={(app) => select({ ...view, app })} />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={noteOf(view.setup, view.app)}
    >
      <Spans label="Pumaを再起動するタスクが始まってからの時間" unit="秒" rows={got.rows} end={got.end} now={got.finish} />
      <p className="spans-key">縦の線は、デプロイが終わった{got.finish.toFixed(1)}秒の時点です。</p>
      <Rows label="デプロイの結果" columns={['デプロイの結果', '終わったときのPuma', '最後に開いた募集ページ']} rows={[got.after]} />
    </Lab>
  )
}
