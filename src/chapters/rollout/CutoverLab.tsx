import { FileClock, Palette, RefreshCw, Trash2, Workflow } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  after,
  endings,
  hosts,
  isAdded,
  jobBeats,
  keeps,
  logRows,
  moments,
  people,
  pickAsset,
  releaseRows,
  restartBeats,
  sentTo,
  signals,
  stageNotes,
  stages,
  workerRows,
  type AssetWay,
  type Ending,
  type HostView,
  type Keep,
  type Moment,
  type Signal,
  type Stage,
} from '../../labs/rollout/cutover'

export interface LogView {
  stage: Stage
  host: HostView
}
export function LogLab({ view, select }: { view: LogView; select: (v: LogView) => void }) {
  const rows = logRows(view.stage, view.host)
  const now = after(view.stage)
  return (
    <Lab
      title="デプロイのログを読む"
      icon={FileClock}
      badge="実行記録"
      options={
        <>
          <Choice label="段階" options={stages} value={view.stage} onChange={(stage) => select({ ...view, stage })} />
          <Choice
            label="サーバー"
            options={[{ value: 'all', label: 'すべて' }, ...hosts.map((h) => ({ value: h, label: h }))]}
            value={view.host}
            onChange={(host) => select({ ...view, host })}
          />
        </>
      }
      result={stageNotes[view.stage]}
    >
      <ol className="deploy-log" aria-label="デプロイのログ">
        {rows.map((r) => (
          <li key={r.task + r.number}>
            <span className="deploy-task">
              {r.task}
              {isAdded(r.task) && <small>追加したタスク</small>}
            </span>
            <span className="deploy-hosts">
              {hosts.map((h) => (
                <i key={h} className={r.on.includes(h) ? 'on' : ''}>
                  {h}
                </i>
              ))}
            </span>
            <code>{r.command}</code>
          </li>
        ))}
        {!rows.length && <li className="none">このサーバーで実行したコマンドはありません。</li>}
      </ol>
      <Rows
        label="この段階が終わった時点の状態"
        columns={['実行ユーザー', 'current が指すバージョン', 'Pumaで動作中のバージョン']}
        rows={[['deploy', now.current, now.puma]]}
      />
    </Lab>
  )
}

export interface AssetView {
  way: AssetWay
  moment: Moment
}
export function AssetLab({ view, select }: { view: AssetView; select: (v: AssetView) => void }) {
  const r = pickAsset(view.way, view.moment)
  const pages = [
    { label: '今開いた画面', css: r.css, status: r.status },
    { label: 'デプロイ前に開いた画面', css: r.old_css, status: r.old_status },
  ]
  const broken = pages.filter((p) => p.status !== 200)
  return (
    <Lab
      title="2つの画面からCSSをリクエストする"
      icon={Palette}
      badge="実行記録"
      options={
        <>
          <Choice
            label="CSSの置き場所"
            options={[
              { value: 'separate', label: 'リリースごと' },
              { value: 'shared', label: '共有ディレクトリ' },
            ]}
            value={view.way}
            onChange={(way) => select({ ...view, way })}
          />
          <Choice label="時点" options={moments} value={view.moment} onChange={(moment) => select({ ...view, moment })} />
        </>
      }
      tone={broken.length ? 'bad' : 'good'}
      result={
        broken.length
          ? `${broken.map((p) => p.label).join('と')}で、CSSのリクエストが${broken[0].status}になりました。`
          : 'どちらの画面も、CSSを取得できました。'
      }
    >
      <div className="page-pair">
        {pages.map((p) => (
          <figure key={p.label}>
            <figcaption>{p.label}</figcaption>
            <div className={'mini-page' + (p.status === 200 ? '' : ' bare')}>
              <b>天体観測会</b>
              <span>8月21日 19:00〜21:00</span>
              <span>申し込む</span>
            </div>
            <p>
              <code>{p.css.replace('/assets/', '')}</code>　{p.status}
            </p>
          </figure>
        ))}
      </div>
      <Rows
        label="この時点のサーバーの状態"
        columns={['current が指すバージョン', '画面を返したバージョン', 'NginxがCSSを探すディレクトリ']}
        rows={[[r.current, r.page, view.way === 'shared' ? 'shared/public/assets' : `${r.current}の public/assets`]]}
      />
    </Lab>
  )
}

export function RestartLab({ ending, select }: { ending: Ending; select: (v: Ending) => void }) {
  const steps = restartBeats(ending)
  return (
    <Lab
      title="デプロイの終了と再起動の完了を比べる"
      icon={RefreshCw}
      badge="実行記録"
      options={<Choice label="デプロイの条件" options={endings} value={ending} onChange={select} />}
      tone={ending === 'wait' ? 'good' : 'bad'}
      result={
        {
          notice: 'デプロイは成功しましたが、レスポンスを返しているのは前のバージョンです。',
          wait: '2つのワーカーが入れ替わったことを確認してから、デプロイを終了しました。',
          timeout: 'current が新しいバージョンを指したまま、デプロイが失敗しました。',
        }[ending]
      }
    >
      <Journey
        id={ending}
        names={['ローカルのCapistrano', 'app01のPuma', 'イベント7の募集ページ']}
        beats={steps.map((s) => s.beat)}
        start="新しいリリースの準備が終わりました。current は前のリリースを指しています。"
      >
        {(at) => {
          const s = steps[Math.max(0, at - 1)]
          return (
            <Rows
              label="app01のワーカー"
              columns={['ワーカー', '状態', 'バージョン']}
              rows={at ? workerRows(s.look) : [0, 1].map((i) => [String(i), '起動済み', '前のバージョン'])}
            />
          )
        }}
      </Journey>
    </Lab>
  )
}
export function SignalLab({ way, select }: { way: Signal; select: (v: Signal) => void }) {
  const steps = jobBeats(way)
  const last = sentTo(way, 'after')
  const twice = people.filter((_, i) => last[i].length > 1)
  const none = people.filter((_, i) => !last[i].length)
  return (
    <Lab
      title="案内メールの送信中にSidekiqを再起動する"
      icon={Workflow}
      badge="実行記録"
      options={<Choice label="停止方法" options={signals} value={way} onChange={select} />}
      tone={way === 'term' || way === 'kill' ? 'bad' : 'good'}
      result={
        {
          tstp: '3人に1通ずつ送信しました。後からキューに入った青木さん宛ての別のジョブは、v3が実行しました。',
          enough: '3人に1通ずつ送信しました。',
          term: `${twice.join('、')}さんにメールが${last[0].length}通届きました。`,
          kill: `${none.map((n) => n + 'さん').join('と')}にメールが届いていません。`,
          split: '3人に1通ずつ送信しました。青木さんの分はv2、残りはv3が送信しています。',
        }[way]
      }
    >
      <Journey
        id={way}
        names={['job01に送ったシグナル', '動作中のSidekiq（v2）', '再起動後のSidekiq（v3）']}
        beats={steps.map((s) => s.beat)}
        start="青木さん、伊藤さん、森さんに、集合時刻の案内メールを順番に送信するジョブを開始します。"
      >
        {(at) => (
          <Rows
            label="送信した案内メール"
            columns={people.map((p) => p + 'さん')}
            rows={[
              at
                ? sentTo(way, steps[at - 1].at).map((v) =>
                    v.length ? v.map((x) => x + 'が送信').join('、') : '未送信',
                  )
                : people.map(() => '未送信'),
            ]}
          />
        )}
      </Journey>
    </Lab>
  )
}

export function KeepLab({ keep, select }: { keep: Keep; select: (v: Keep) => void }) {
  const rows = releaseRows(keep)
  const lost = rows.filter((r) => !r.left && r.users.length)
  return (
    <Lab
      title="残すリリースの数を変える"
      icon={Trash2}
      badge="実行記録"
      options={
        <Choice label="keep_releases" options={keeps.map((k) => ({ value: k, label: k }))} value={keep} onChange={select} />
      }
      tone={lost.length ? 'bad' : 'good'}
      result={
        lost.length
          ? `${lost
              .flatMap((r) => r.users)
              .reverse()
              .join('と')}が使用中のリリースを削除しました。`
          : rows.every((r) => r.left)
            ? '4つのリリースをすべて残しました。'
            : '削除したリリースを使っているプロセスはありません。'
      }
    >
      <ol className="release-shelf" aria-label="サーバーにあるリリース">
        {rows.map((r) => (
          <li key={r.name} className={r.left ? '' : r.users.length ? 'gone used' : 'gone'}>
            <code>{r.name}</code>
            <b>{r.left ? '残る' : '削除'}</b>
            {r.users.map((u) => (
              <span key={u}>{u}</span>
            ))}
            {!r.users.length && <small>使用中のプロセスなし</small>}
          </li>
        ))}
      </ol>
    </Lab>
  )
}
