import { FileCog, Milestone, Split, Tags } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Choice } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  choose,
  edits,
  headerRows,
  hosts,
  keeps,
  pickLocation,
  pools,
  reloadBeats,
  rewrites,
  settings,
  turnRows,
  urls,
  visitor,
  ways,
  type Edit,
  type Pick,
  type PoolState,
  type Setting,
  type Way,
} from '../../labs/waiting/forward'
import none from '../../../examples/forward/app01/none.conf?raw'
import same from '../../../examples/forward/app01/same.conf?raw'
import trust from '../../../examples/forward/app01/trust.conf?raw'
import anyone from '../../../examples/forward/app01/anyone.conf?raw'
import { Verdicts } from './parts'

const confs = { none, same, trust, anyone }

export function LocationLab({ pick, select }: { pick: Pick; select: (v: Pick) => void }) {
  const { rows, chosen } = choose(pick)
  const r = pickLocation(pick)
  const ok = r.status === '200'
  return (
    <Lab
      title="選ばれるlocationを調べる"
      icon={Milestone}
      badge="実行記録"
      options={
        <>
          <Choice
            label="開くパス"
            options={urls}
            value={pick.url}
            onChange={(url) => select({ ...pick, url })}
          />
          <Choice
            label="リクエストのホスト名"
            options={hosts}
            value={pick.host}
            onChange={(host) => select({ ...pick, host })}
          />
          <Choice
            label="設定"
            options={keeps}
            value={pick.keep}
            onChange={(keep) => select({ ...pick, keep })}
          />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={
        chosen
          ? `location ${chosen.name} が選ばれ、${chosen.to === 'Pumaに転送' ? 'Pumaに転送しました' : 'public のファイルを探しました'}。ステータスコードは${r.status}です。`
          : `このホスト名の server がないので、default_server を付けた server が${r.status}を返しました。`
      }
    >
      <table className="verdicts location-steps" aria-label="locationごとの判定">
        <thead>
          <tr>
            <th>location</th>
            <th>判定</th>
            <th>処理</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.name} className={b.chosen ? 'chosen' : undefined}>
              <td>
                <code>{b.name}</code>
              </td>
              <td>{b.note}</td>
              <td>{b.to}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}

export interface PassView {
  view: 'path' | 'turn'
  rewrite: string
  pool: PoolState
}
export function PassLab({ view: v, select }: { view: PassView; select: (v: PassView) => void }) {
  const r = rewrites[Number(v.rewrite)]
  return (
    <Lab
      title="転送後のパスと転送先"
      icon={Split}
      badge="実行記録"
      options={
        <>
          <Choice
            label="調べること"
            options={[
              { value: 'path', label: '転送後のパス' },
              { value: 'turn', label: '転送先の振り分け' },
            ]}
            value={v.view}
            onChange={(view) => select({ ...v, view })}
          />
          {v.view === 'path' ? (
            <Choice
              label="location と proxy_pass の書き方"
              options={rewrites}
              value={v.rewrite}
              onChange={(rewrite) => select({ ...v, rewrite })}
            />
          ) : (
            <Choice
              label="10.0.1.12 のPuma"
              options={pools}
              value={v.pool}
              onChange={(pool) => select({ ...v, pool })}
            />
          )}
        </>
      }
      tone={v.view === 'turn' || r.status === '200' ? 'good' : 'bad'}
      result={
        v.view === 'turn'
          ? v.pool === 'both'
            ? '2台のPumaに交互に転送しました。'
            : '2件目は接続に失敗したので、もう一方のPumaに再送しました。ユーザーには200が返っています。'
          : r.status === '200'
            ? 'Railsのルートに一致するパスが届き、200が返りました。'
            : 'パスが変わったので、一致するルートがなく、Railsが404を返しました。'
      }
    >
      {v.view === 'path' ? (
        <>
          <CodeBlock
            title="/etc/nginx/conf.d/events.conf（一部）"
            lang="nginx"
            code={`location ${r.location} {\n    proxy_pass ${r.target};\n}`}
          />
          <Rows
            label="パスの変化"
            columns={['場所', 'パス']}
            rows={[
              ['案内サイトが送ったパス', '/api/v1/events/12?page=2'],
              ['Railsが受け取ったパス', r.path],
            ]}
          />
        </>
      ) : (
        <Rows
          label="6件のリクエスト"
          columns={['リクエスト', '転送先', '転送先が返した結果', 'ユーザーに返した結果']}
          rows={turnRows(v.pool)}
        />
      )}
    </Lab>
  )
}

export interface HeaderView {
  setting: Setting
  way: Way
}
export function HeaderLab({ view, select }: { view: HeaderView; select: (v: HeaderView) => void }) {
  const rows = headerRows(view.setting, view.way)
  const bad = rows.filter((r) => !r.ok).map((r) => r.name)
  return (
    <Lab
      title="Railsが受け取る接続元とURL"
      icon={Tags}
      badge="実行記録"
      options={
        <>
          <Choice
            label="app01のNginxの設定"
            options={settings}
            value={view.setting}
            onChange={(setting) => select({ ...view, setting })}
          />
          <Choice
            label="リクエストの送り方"
            options={ways}
            value={view.way}
            onChange={(way) => select({ ...view, way })}
          />
        </>
      }
      tone={bad.length ? 'bad' : 'good'}
      result={
        bad.length
          ? `実際と違う項目は、${bad.join('、')}です。${view.setting === 'none' && view.way === 'direct' ? '完了画面のURLは、Nginxが http://puma/ を実際のホスト名に書き換えた後のものです。' : ''}`
          : '接続元、ホスト名、URLは実際と一致しています。'
      }
    >
      <CodeBlock title="/etc/nginx/conf.d/events.conf（一部）" lang="nginx" code={confs[view.setting].trim()} />
      <Verdicts
        label="NginxとRailsが受け取った値"
        columns={['項目', `値（ユーザーのIPアドレスは ${visitor}）`]}
        rows={rows.map((r) => ({ cells: [r.name, r.value], fit: r.ok }))}
      />
    </Lab>
  )
}

export function ReloadLab({ edit, select }: { edit: Edit; select: (v: Edit) => void }) {
  const beats = reloadBeats(edit)
  const last = beats.at(-1)!
  return (
    <Lab
      title="設定のチェックとリロード"
      icon={FileCog}
      badge="実行記録"
      options={<Choice label="設定ファイルの変更" options={edits} value={edit} onChange={select} />}
      tone={edit === 'right' ? 'good' : 'bad'}
      result={
        {
          right: '新しいリクエストはv2が、リロードする前に始まったリクエストはv1が処理しました。',
          port: 'nginx -t のチェックには通りましたが、新しいリクエストは502になりました。',
          colon: 'リロードに失敗したので、Nginxは前の設定のままレスポンスを返しています。',
          name: 'リロードに失敗したので、Nginxは前の設定のままレスポンスを返しています。',
        }[edit]
      }
    >
      <Journey
        id={edit}
        names={['app01で実行したコマンド', 'ユーザーへのレスポンス']}
        beats={beats.map((b) => ({
          lane: b.lane,
          code: b.code,
          state: b.state,
          text: (
            <>
              {b.text}
              {b.out.length > 0 && <span className="beat-out">{b.out.join('\n')}</span>}
            </>
          ),
        }))}
        start="9292番ポートでv1、9293番ポートでv2のPumaが動いています。Nginxは9292番ポートに転送しています。"
      >
        {(at) => (
          <Rows
            label="今の状態"
            columns={['設定ファイルの転送先', '稼働中のNginxの転送先', '新しいリクエストの結果']}
            rows={[
              at
                ? [beats[at - 1].file, beats[at - 1].live, beats[at - 1].answer]
                : ['9292番', '9292番', last ? '200 v1' : ''],
            ]}
          />
        )}
      </Journey>
    </Lab>
  )
}
