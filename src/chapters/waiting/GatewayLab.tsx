import { Cable, Database, FileUp, SearchCheck, Unplug } from 'lucide-react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  bufferPick,
  buffers,
  caseLogs,
  fileSizes,
  incidentLogs,
  incidents,
  limits,
  pickCase,
  sizePick,
  sources,
  trace,
  troubleRows,
  troubles,
  type Buffer,
  type FileSize,
  type Incident,
  type Limit,
  type Source,
  type Trouble,
} from '../../labs/waiting/gateway'
import { gaps, keepalives, pickReuse, type Gap, type Keepalive } from '../../labs/waiting/reuse'
import conf from '../../../examples/gateway/nginx.conf?raw'
import { Logs, Spans } from './parts'

const lit = (lines: string[]) => lines.map((text) => ({ text, on: true }))

export function BufferLab({ mode, select }: { mode: Buffer; select: (v: Buffer) => void }) {
  const r = bufferPick(mode)
  return (
    <Lab
      title="2人が同時に開いた結果"
      icon={Database}
      badge="実行記録"
      options={<Choice label="写真の送信方法" options={buffers} value={mode} onChange={select} />}
      tone={mode === 'off' ? 'bad' : 'good'}
      result={`Pumaのスレッドは、${mode === 'accel' ? 'ファイルの場所を返すの' : '写真の書き出し'}に${r.held.toLocaleString('ja-JP')}ミリ秒かかりました。募集ページを開いた人は${r.wait.toLocaleString('ja-JP')}ミリ秒待ちました。`}
    >
      <Spans label="写真のダウンロード中に募集ページを開く" rows={r.rows} end={r.end} />
      <p>1人が、約105MBの写真を毎秒40MBの速さでダウンロードしています。Pumaのスレッドは1本です。</p>
    </Lab>
  )
}

export interface SizeView {
  limit: Limit
  size: FileSize
}
export function SizeLab({ view, select }: { view: SizeView; select: (v: SizeView) => void }) {
  const r = sizePick(view.limit, view.size)
  const code = extractRegion(conf, 'rosters').replace('PORT', '9292')
  return (
    <Lab
      title="名簿のアップロード"
      icon={FileUp}
      badge="実行記録"
      options={
        <>
          <Choice
            label="client_max_body_size"
            options={limits}
            value={view.limit}
            onChange={(limit) => select({ ...view, limit })}
          />
          <Choice
            label="名簿のサイズ"
            options={fileSizes}
            value={view.size}
            onChange={(size) => select({ ...view, size })}
          />
        </>
      }
      tone={r.status === 201 ? 'good' : 'bad'}
      result={
        r.reached
          ? 'Railsが名簿を受け取り、201を返しました。'
          : `Nginxが${r.status}を返しました。リクエストはRailsに届いていません。`
      }
    >
      <CodeBlock
        title="/etc/nginx/conf.d/events.conf（一部）"
        lang="nginx"
        code={view.limit === 'large' ? code : code.replace(/^ *client_max.*\n/m, '')}
      />
      <Rows
        label="アップロードの結果"
        columns={['ステータスコード', 'Railsのログ', 'Nginxのエラーログ']}
        rows={[[String(r.status), r.reached ? 'あり' : 'なし', r.error || 'なし']]}
      />
    </Lab>
  )
}

export function TroubleLab({ name, select }: { name: Trouble; select: (v: Trouble) => void }) {
  const c = pickCase(name)
  const logs = caseLogs(name)
  return (
    <Lab
      title="申し込みの結果とログ"
      icon={Unplug}
      badge="実行記録"
      options={<Choice label="発生した問題" options={troubles} value={name} onChange={select} />}
      tone={c.status === 201 ? 'good' : 'bad'}
      result={`ユーザーには${c.status ? c.status + 'が返りました' : '何も返っていません'}。予約は${c.saved ? '保存されています' : '保存されていません'}。`}
    >
      <Spans label="申し込みを送信してからの時間" rows={troubleRows(name)} end={2500} />
      <Logs name="Nginx（アクセスログとエラーログ）" lines={lit(logs.nginx)} />
      <Logs name="Rails" lines={lit(logs.rails)} />
    </Lab>
  )
}

export interface SourceView {
  incident: Incident
  source: Source
}
export function SourceLab({ view, select }: { view: SourceView; select: (v: SourceView) => void }) {
  const logs = incidentLogs(view.incident)
  const r = trace(view.incident, view.source)
  return (
    <Lab
      title="502や504を返した場所を調べる"
      icon={SearchCheck}
      badge="架空の事例"
      options={
        <>
          <Choice
            label="失敗した申し込み"
            options={incidents}
            value={view.incident}
            onChange={(incident) => select({ ...view, incident })}
          />
          <Choice
            label="502や504を返したと考える場所"
            options={sources}
            value={view.source}
            onChange={(source) => select({ ...view, source })}
          />
        </>
      }
      tone={r.fits ? 'good' : 'bad'}
      result={(r.fits ? 'ログの内容と一致します。' : 'ログの内容と一致しません。') + r.why}
    >
      <Logs name="ロードバランサー" lines={lit(logs.lb)} />
      <Logs name="app01　Nginx（アクセスログとエラーログ）" lines={lit(logs.nginx)} />
      <Logs name="app01　Rails" lines={lit(logs.rails)} />
    </Lab>
  )
}

export interface ReuseView {
  timeout: Keepalive
  gap: Gap
}
export function ReuseLab({ view, select }: { view: ReuseView; select: (v: ReuseView) => void }) {
  const r = pickReuse(view.timeout, view.gap)
  const end = 9
  return (
    <Lab
      title="同じ接続で2件目のリクエストを送る"
      icon={Cable}
      badge="実行記録"
      options={
        <>
          <Choice
            label="Nginxのkeepalive_timeout"
            options={keepalives}
            value={view.timeout}
            onChange={(timeout) => select({ ...view, timeout })}
          />
          <Choice
            label="1件目が返ってから2件目を送るまで"
            options={gaps}
            value={view.gap}
            onChange={(gap) => select({ ...view, gap })}
          />
        </>
      }
      tone={r.second ? 'good' : 'bad'}
      result={
        r.second
          ? `2件目は${r.reused ? '1件目と同じ' : '新しい'}接続で送り、${r.second}が返りました。`
          : '2件目のレスポンスは返りませんでした。このときロードバランサーは、ユーザーに502を返します。'
      }
    >
      <Spans
        label="1件目が返ってからの時間（縦の線は2件目を送った時刻）"
        unit="秒"
        end={end}
        now={r.sent}
        brief
        rows={[
          {
            name: '1件目の接続',
            spans: [{ name: '開いている', from: 0, to: r.closed ?? end, tone: 1 }],
          },
          {
            name: '新しい接続',
            spans: r.reused ? [] : [{ name: '開いている', from: r.sent, to: end, tone: 2 }],
          },
        ]}
      />
      <Rows
        label="起きたことと時刻"
        columns={['時刻', '起きたこと']}
        rows={r.events.map((e) => [`${e.at.toFixed(2)}秒`, e.text])}
      />
      <Logs name="Nginxのアクセスログ（接続の番号、その接続の何件目か、リクエスト）" lines={lit(r.log)} />
    </Lab>
  )
}
