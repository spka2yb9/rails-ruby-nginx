import { FileSearch, KeyRound, ShieldAlert, ShieldCheck, UsersRound } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  changeResult,
  changes,
  countResult,
  counts,
  credentials,
  looks,
  orderResult,
  orders,
  restartResult,
  restarts,
  scopeResult,
  stranger,
  type Change,
  type Count,
  type Credential,
  type Look,
  type Order,
  type Restart,
} from '../../labs/incident/leak'

export function OrderLab({ order, select }: { order: Order; select: (v: Order) => void }) {
  const { ok, rows, text } = orderResult(order)
  return (
    <Lab
      title="10時20分の電話の後に行う操作の順番を比べる"
      icon={ShieldAlert}
      badge="実行記録"
      options={<Choice label="対応の順番" options={orders} value={order} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <div className="sorts keep-2">
        <Rows label="電話の後の操作とリクエスト" columns={['時刻', '操作した人', '操作とリクエスト', '結果']} rows={rows} />
      </div>
    </Lab>
  )
}

export function ChangeLab({ change, select }: { change: Change; select: (v: Change) => void }) {
  const { ok, rows, text } = changeResult(change)
  return (
    <Lab
      title="漏れた認証情報が使えるかを調べる"
      icon={KeyRound}
      badge="実行記録"
      options={<Choice label="行った操作（左から順に追加）" options={changes} value={change} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Rows label="操作の後に送ったリクエスト" columns={['リクエスト', '結果', 'ステータスコード']} rows={rows} />
    </Lab>
  )
}

export interface ScopeView {
  credential: Credential
  look: Look
}
export function ScopeLab({ view, select }: { view: ScopeView; select: (v: ScopeView) => void }) {
  const { rows, text } = scopeResult(view.credential, view.look)
  return (
    <Lab
      title="権限の範囲とアクセスログを照合する"
      icon={FileSearch}
      badge="実行記録"
      options={
        <>
          <Choice label="漏れた認証情報" options={credentials} value={view.credential} onChange={(credential) => select({ ...view, credential })} />
          <Choice label="調べる記録" options={looks} value={view.look} onChange={(look) => select({ ...view, look })} />
        </>
      }
      result={text}
    >
      <Rows label="操作ごとの権限とリクエスト" columns={['操作', '権限', `${stranger} からのリクエスト`, '言えること']} rows={rows} />
    </Lab>
  )
}

export function CountLab({ count, select }: { count: Count; select: (v: Count) => void }) {
  const { ok, people, rows, text } = countResult(count)
  return (
    <Lab
      title="名簿を見られた人を数える"
      icon={UsersRound}
      badge="実行記録"
      options={<Choice label="連絡する相手の選び方" options={counts} value={count} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <p className="assumption">
        連絡する相手は<strong>{people}人</strong>です。表には、選び方によって結果が変わる人だけを並べています。
      </p>
      <Rows
        label="選び方によって結果が変わる人"
        columns={['予約番号', 'イベント', 'キャンセルした時刻', '名簿を開かれた記録', '連絡する相手に']}
        rows={rows}
      />
    </Lab>
  )
}

export function RestartLab({ way, select }: { way: Restart; select: (v: Restart) => void }) {
  const { ok, rows, text } = restartResult(way)
  return (
    <Lab
      title="再開した後に届くリクエストを試す"
      icon={ShieldCheck}
      badge="実行記録"
      options={<Choice label="再開するときに確認すること" options={restarts} value={way} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Rows label="再開した後のリクエスト" columns={['送信元', 'IPアドレス', '使う認証情報', '結果']} rows={rows} />
    </Lab>
  )
}
