import { LayoutList, Rocket } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  deployResults,
  deployWays,
  describeList,
  listChanges,
  listOf,
  listRow,
  listWays,
  shownRow,
  turnRows,
  type DeployWay,
  type ListView,
} from '../../labs/measure/fragments'

const cards = Array.from({ length: 60 }, (_, i) => i + 1)

export function ListLab({ view, select }: { view: ListView; select: (v: ListView) => void }) {
  const { ok, text } = describeList(view)
  const { drawn } = listOf(view)
  const changed = shownRow(view)
  return (
    <Lab
      title="60件のイベントの一覧を開く"
      icon={LayoutList}
      badge="実行記録"
      options={
        <>
          <Choice label="HTMLの保存" options={listWays} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="前に開いてからの変更" options={listChanges} value={view.change} onChange={(change) => select({ ...view, change })} />
        </>
      }
      result={text}
      tone={ok ? 'good' : 'bad'}
    >
      <Rows label="一覧を開いたときの処理" columns={['SQL', 'Redisの読み取り', '描画したカード', '所要時間']} rows={[listRow(view)]} />
      <figure className="ordered cards">
        <figcaption>
          60枚のカード
          <span>
            <small className="read hit">描画した</small>
            <small className="read">保存済みのHTMLを使った</small>
          </span>
        </figcaption>
        <ol aria-hidden="true">
          {cards.map((id) => (
            <li key={id} className={'read' + (drawn.includes(id) ? ' hit' : '')}>
              {id}
            </li>
          ))}
        </ol>
      </figure>
      {changed && <Rows label="変わった内容の表示" columns={['変わった内容', '一覧の表示', '正しい表示']} rows={[changed]} />}
    </Lab>
  )
}

export function DeployLab({ way, select }: { way: DeployWay; select: (v: DeployWay) => void }) {
  const { ok, text } = deployResults[way]
  return (
    <Lab
      title="デプロイの途中で画面を開く"
      icon={Rocket}
      badge="実行記録"
      options={<Choice label="デプロイで変えたもの" options={deployWays} value={way} onChange={select} />}
      result={text}
      tone={ok ? 'good' : 'bad'}
    >
      <Rows label="開いた順番ごとの結果" columns={['時刻', '開いたサーバー', 'キャッシュ', '画面の表示']} rows={turnRows(way)} />
    </Lab>
  )
}
