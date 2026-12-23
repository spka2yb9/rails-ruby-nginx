import { Database, FileUp, SearchCheck, Unplug } from 'lucide-react'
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
      options={<Choice label="proxy_buffering" options={buffers} value={mode} onChange={select} />}
      tone={mode === 'on' ? 'good' : 'bad'}
      result={`Pumaのスレッドは、写真の書き出しに${r.held}ミリ秒かかりました。募集ページを開いた人は${r.wait}ミリ秒待ちました。`}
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
        lang="txt"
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
