import { DoorClosed, Eraser, ToggleRight, Users } from 'lucide-react'
import { Choice, Range } from '../../components/controls'
import { Bars, Journey, Lab, type Beat } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  audiences,
  cacheRows,
  codes,
  describeAudience,
  describeOrder,
  describeStop,
  describeSwitch,
  guestRows,
  methods,
  orders,
  removalTrace,
  scenes,
  shownTo,
  stopBeats,
  switches,
  switchTrace,
  type Audience,
  type Code,
  type Method,
  type Order,
  type Scene,
  type Switch,
} from '../../labs/delivery/featureFlag'
import './pipeline.css'
import './featureFlag.css'

/** 手順を1つずつ進め、その時点の3台の画面を下に並べる。 */
function ServerScreens({ id, names, beats, fleet, start }: { id: string; names: string[]; beats: Beat[]; fleet: boolean[][]; start: string }) {
  return (
    <Journey id={id} names={names} beats={beats} start={start}>
      {(at) => (
        <ol className="fleet short" aria-label="各サーバーの申し込み画面">
          {fleet[at].map((shown, i) => (
            <li key={i} className={shown ? undefined : 'out'}>
              <b>app0{i + 1}</b>
              <em className={shown ? 'v8' : 'down'}>チェックボックス{shown ? 'あり' : 'なし'}</em>
            </li>
          ))}
        </ol>
      )}
    </Journey>
  )
}

export function ReleaseLab({ way, select }: { way: Switch; select: (v: Switch) => void }) {
  return (
    <Lab
      title="「車で来場する」のチェックボックスを公開する"
      icon={ToggleRight}
      badge="実行記録"
      options={<Choice label="切り替え方" options={switches} value={way} onChange={select} />}
      tone={way === 'table' ? 'good' : way === 'none' ? 'bad' : undefined}
      result={describeSwitch[way]}
    >
      <ServerScreens
        id={way}
        names={['デプロイ', '公開と停止']}
        start="3台とも前のバージョンで動いています。"
        {...switchTrace(way)}
      />
    </Lab>
  )
}

export interface AudienceView {
  method: Method
  audience: Audience
  open: number
}
export function AudienceLab({ view, select }: { view: AudienceView; select: (v: AudienceView) => void }) {
  const { method, audience, open } = view
  const shown = shownTo(method, audience, open)
  const first = audience === '50' || audience === '100' ? shownTo(method, '10', 1) : []
  return (
    <Lab
      title="会員100人が申し込み画面を5回ずつ開く"
      icon={Users}
      badge="実行記録"
      options={
        <>
          <Choice label="決め方" options={methods} value={method} onChange={(method) => select({ ...view, method })} />
          <Choice label="公開する相手" options={audiences} value={audience} onChange={(audience) => select({ ...view, audience })} />
          <Range label="画面を開いた回" min={1} max={5} value={open} onChange={(open) => select({ ...view, open })} format={(v) => `${v}回目`} />
        </>
      }
      tone={method === 'rand' && (audience === '10' || audience === '50') ? 'bad' : 'good'}
      result={describeAudience(method, audience)}
    >
      <div className="audience-grid" role="img" aria-label={`${open}回目に表示した会員は${shown.length}人`}>
        {Array.from({ length: 100 }, (_, i) => (
          <i key={i} className={[shown.includes(i + 1) && 'on', first.includes(i + 1) && 'first'].filter(Boolean).join(' ')}>
            {i + 1}
          </i>
        ))}
      </div>
      <p className="small">
        数字は会員ID、紫は{open}回目に表示した{shown.length}人です。
        {first.length > 0 && `線で囲んだ会員は、10%のときの1回目に表示した${first.length}人です。`}
      </p>
      <Rows
        label="3人の画面"
        columns={['会員', '1回目', '2回目', '3回目', '4回目', '5回目']}
        rows={guestRows(method, audience)}
      />
    </Lab>
  )
}

export interface StopView {
  scene: Scene
  code: Code
}
export function StopLab({ view, select }: { view: StopView; select: (v: StopView) => void }) {
  const { scene, code } = view
  return (
    <Lab
      title="1割に公開していた機能を止める"
      icon={DoorClosed}
      badge="実行記録"
      options={
        <>
          <Choice label="調べること" options={scenes} value={scene} onChange={(scene) => select({ ...view, scene })} />
          <Choice label="コード" options={codes} value={code} onChange={(code) => select({ ...view, code })} />
        </>
      }
      tone={code === 'before' ? 'bad' : 'good'}
      result={describeStop(scene, code)}
    >
      {scene === 'cache' ? (
        <Bars label="止めた後も、チェックボックスを表示していた時間" unit="秒" max={60} rows={cacheRows(code)} />
      ) : (
        <Journey
          id={scene + code}
          names={['公開の操作', '森さん', scene === 'form' ? 'アプリ' : 'ジョブ']}
          beats={stopBeats(scene, code)}
          start="フラグは1割の会員に公開しています。森さんはその1割に入っています。"
        />
      )}
    </Lab>
  )
}

export function RemovalLab({ order, select }: { order: Order; select: (v: Order) => void }) {
  return (
    <Lab
      title="全員に公開した後、フラグを削除する"
      icon={Eraser}
      badge="実行記録"
      options={<Choice label="削除の順番" options={orders} value={order} onChange={select} />}
      tone={order === 'code_first' ? 'good' : 'bad'}
      result={describeOrder[order]}
    >
      <ServerScreens
        id={order}
        names={['デプロイ', 'featuresテーブル']}
        start="フラグは全員に公開しています。3台ともフラグを確認するバージョンです。"
        {...removalTrace(order)}
      />
    </Lab>
  )
}
