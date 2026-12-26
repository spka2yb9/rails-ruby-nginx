import { CopyCheck, FileDiff, GitCompareArrows, KeyRound, ListChecks, ServerCog } from 'lucide-react'
import { Check, Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { accessRows, describeList, lists, type List } from '../../labs/delivery/access'
import {
  changes,
  describeChange,
  describeDrift,
  describeScene,
  describeTargets,
  describeWay,
  drifts,
  edited,
  happened,
  planRows,
  plans,
  ruleRows,
  safe,
  sceneRows,
  scenes,
  targetRows,
  targets,
  uploadRows,
  ways,
  type Change,
  type Drift,
  type Scene,
  type Target,
  type Way,
} from '../../labs/delivery/infra'
import { Verdicts } from '../waiting/parts'

export function WayLab({ way, select }: { way: Way; select: (v: Way) => void }) {
  return (
    <Lab
      title="2MBの名簿を続けて6回送る"
      icon={ServerCog}
      badge="実行記録"
      options={<Choice label="app03の作り方" options={ways} value={way} onChange={select} />}
      tone={way === 'file' ? 'good' : 'bad'}
      result={describeWay(way)}
    >
      <Rows
        label="サーバーごとの結果"
        columns={['サーバー', '1回目の名簿', '2回目の名簿', '申し込みの後、ログに残ったメールアドレス']}
        rows={uploadRows(way)}
      />
    </Lab>
  )
}

const planColumns = ['記号', 'リソース', '数', '変わる設定']

export function ChangeLab({ change, select }: { change: Change; select: (v: Change) => void }) {
  return (
    <Lab
      title="コードを変えて、terraform planを実行する"
      icon={FileDiff}
      badge="実行記録"
      options={<Choice label="変えること" options={changes} value={change} onChange={select} />}
      tone={safe(change) ? 'good' : 'bad'}
      result={describeChange(change)}
    >
      <Rows
        label="変えた行とplanの件数"
        columns={['コードで変えた所', 'planの最後の行']}
        rows={[[edited[change], plans[change].plan]]}
      />
      <Rows label="planに表示されたリソース" columns={planColumns} rows={planRows(plans[change])} />
    </Lab>
  )
}

export function DriftLab({ drift, select }: { drift: Drift; select: (v: Drift) => void }) {
  return (
    <Lab
      title="コードを変えずに、terraform planを実行する"
      icon={GitCompareArrows}
      badge="実行記録"
      options={<Choice label="その前に起きたこと" options={drifts} value={drift} onChange={select} />}
      tone="bad"
      result={describeDrift(drift)}
    >
      <Rows
        label="起きたこととplanの結果"
        columns={['起きたこと', 'planの最後の行', '終了コード']}
        rows={[[happened[drift], plans[drift].plan, String(plans[drift].code)]]}
      />
      {drift === 'rule_added' ? (
        <Rows label="AWSで設定されているルール" columns={['ポート', '接続元', '説明', 'コード']} rows={ruleRows()} />
      ) : (
        <Rows label="planに表示されたリソース" columns={planColumns} rows={planRows(plans[drift])} />
      )}
    </Lab>
  )
}

export function SceneLab({ scene, select }: { scene: Scene; select: (v: Scene) => void }) {
  return (
    <Lab
      title="Nginxの設定を3台に配布する"
      icon={CopyCheck}
      badge="実行記録"
      options={<Choice label="実行する場面" options={scenes} value={scene} onChange={select} />}
      tone={scene === 'typo' ? 'bad' : 'good'}
      result={describeScene[scene]}
    >
      <Rows
        label="サーバーごとの結果"
        columns={['サーバー', '実行前（2MB　12MB）', 'スクリプトの出力', '実行後（2MB　12MB）']}
        rows={sceneRows(scene)}
      />
    </Lab>
  )
}

export function AccessLab({ list, select }: { list: List; select: (v: List) => void }) {
  return (
    <Lab
      title="4つの鍵でdeployに接続する"
      icon={KeyRound}
      badge="実行記録"
      options={<Choice label="サーバーにある公開鍵の一覧" options={lists} value={list} onChange={select} />}
      tone={list === 'applied' ? 'good' : 'bad'}
      result={describeList[list]}
    >
      <Verdicts label="鍵ごとの結果" columns={['鍵の持ち主', '今の役割', '接続の結果']} rows={accessRows(list)} />
    </Lab>
  )
}

export function TargetLab({ picked, select }: { picked: Target[]; select: (v: Target[]) => void }) {
  return (
    <Lab
      title="コードで管理する対象を選ぶ"
      icon={ListChecks}
      badge="架空の事例"
      options={targets.map(({ id, name }) => (
        <Check
          key={id}
          label={name}
          checked={picked.includes(id)}
          onChange={(on) => select(on ? [...picked, id] : picked.filter((t) => t !== id))}
        />
      ))}
      result={describeTargets(picked)}
    >
      <Rows
        label="対象ごとの記録"
        columns={['対象', '半年間の変更', '取り込む日数', '間違えたときの影響', '変え方']}
        rows={targetRows(picked)}
      />
    </Lab>
  )
}
