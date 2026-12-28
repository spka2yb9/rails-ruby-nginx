import { Panel } from '../components/Lab'
import { useEffect, useRef, useState } from 'react'
import { Terminal, Server, ArrowRight, Activity, Square, TriangleAlert, Check } from 'lucide-react'
import { Hint, Reading } from '../components/Lesson'
import { Decision } from '../components/Workshop'
import { Choice } from '../components/controls'
import {
  blocked,
  check,
  commands,
  control,
  curl,
  instruction,
  listener,
  live,
  scenarios,
  type Host,
  type Job,
  type Method,
  type Scenario,
  type DeployState,
} from '../labs/deploy'
import type { Snapshot } from '../labs/terminal'

const hosts = { local: 'ローカル', staging: 'デプロイ先' }
const tools = [
  ['実行環境', check],
  ['Pumaの設定', 'cat /srv/events/current/config/puma.rb'],
  ['サービスの状態', 'systemctl status puma.service'],
  ['プロセス', 'ps aux | grep puma'],
  ['待ち受けポート', 'ss -lnt | grep 9292'],
  ['ワーカーの状態', control + 'stats'],
  ['HTTPレスポンス', curl],
  ['Pumaのログ', 'journalctl -u puma.service'],
  ['Nginxの設定', 'sudo nginx -T'],
]

function guide(s: DeployState) {
  if (s.failed)
    return s.current === 'v2'
      ? 'v2を起動できませんでした。再起動を中断し、ログで原因を調べてからv1にロールバックします。'
      : 'current のリンク先をv1に戻しました。Pumaを再起動し、v1がレスポンスを返すかを確認します。'
  if (s.active === 'phased')
    return s.stage === 1
      ? 'v1とv2のワーカーが同時に動いています。どちらのコードでも同じ予約を扱える必要があります。'
      : '片方のワーカーを入れ替えている間は、もう片方がリクエストを処理します。'
  if (s.active === 'hot')
    return 'マスタープロセスのPIDは変わらず、待ち受けも続いています。リクエストを処理するワーカーがない間に、curl が待つ1秒の制限を超えました。'
  if (s.active === 'systemd')
    return 'サービスが停止し、Nginxの転送先がなくなりました。次に、新しいマスタープロセスを起動します。'
  if (s.needsRestart)
    return 'current のリンク先と、ワーカーが動かしているバージョンを比べてください。リンク先を切り替えても、起動済みのワーカーが動かすコードは変わりません。'
  if (s.verified)
    return (
      s.current +
      ' からレスポンスが返りました。下の表で、再起動の途中にもエラーや遅延がなかったかを確認してください。'
    )
  if (s.deployed) return 'ワーカーが2つとも起動しました。Pumaの stats と、Nginx経由のレスポンスを照合します。'
  return s.inspected
    ? 'デプロイ先は web01 です。ローカルでCapistranoを実行し、current のリンク先を切り替えます。'
    : '最初にデプロイ先で、実行ユーザー、ホスト名、作業ディレクトリ、current のリンク先を確認します。'
}

function Status({ s }: { s: DeployState }) {
  const last = s.history.at(-1)!
  return (
    <div className="monitor" aria-live="polite">
      <h3>
        <Server size={18} />
        デプロイ先　web01
      </h3>
      <div className="stats">
        <div>
          current <code>releases/{s.current}</code>
        </div>
        <div>
          マスタープロセス <code>{s.master ? 'PID ' + s.master : '停止中'}</code>
        </div>
        <div>
          待ち受け <code>{listener(s) ? '127.0.0.1:9292' : 'なし'}</code>
        </div>
      </div>
      <div className="bar">
        <h3>ワーカー</h3>
        <span>起動済み {live(s).length} / 2</span>
      </div>
      <div className="workers">
        {s.workers.map((w, i) => (
          <div key={i} className={!w ? 'offline' : w.version === 'v2' ? 'new' : ''}>
            {w ? (
              <>
                {w.version}
                <code>PID {w.pid}</code>
              </>
            ) : (
              <>
                停止中<code>PID —</code>
              </>
            )}
          </div>
        ))}
      </div>
      <h3>
        <Activity size={17} />
        直近のHTTPレスポンス
      </h3>
      <div className={last.status === 200 ? 'good' : 'bad'}>
        {last.status ? 'HTTP ' + last.status : 'タイムアウト'}　{last.version}　{last.ms} ms
      </div>
    </div>
  )
}

function TerminalLab({ scenario, reset }: { scenario: Scenario; reset: () => void }) {
  const [method, setMethod] = useState<Method>('phased')
  const [host, setHost] = useState<Host>('staging')
  const [snap, setSnap] = useState<Snapshot>()
  const [entries, setEntries] = useState<NonNullable<Snapshot['entry']>[]>([])
  const [command, setCommand] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const output = useRef<HTMLDivElement>(null)
  const worker = useRef<Worker | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const input = useRef<HTMLInputElement>(null)
  const history = useRef<string[]>([])
  const cursor = useRef(0)

  function stop() {
    window.clearTimeout(timer.current)
    worker.current?.terminate()
    worker.current = null
  }
  useEffect(() => {
    const term = new Worker(new URL('../labs/terminal.worker.ts', import.meta.url), { type: 'module' })
    worker.current = term
    term.onmessage = ({ data }: MessageEvent<Snapshot & { error?: string }>) => {
      window.clearTimeout(timer.current)
      setBusy(false)
      if (data.error) {
        setError(data.error)
        return
      }
      setSnap(data)
      if (data.entry) setEntries((log) => [...log.slice(-79), data.entry!])
    }
    term.onerror = () => {
      setError('ターミナルを起動できませんでした。')
      setBusy(false)
      stop()
    }
    term.postMessage({ setup: scenario })
    return stop
  }, [scenario])
  useEffect(() => {
    if (output.current) output.current.scrollTop = output.current.scrollHeight
  }, [entries])

  function run(job: Job) {
    if (busy || !worker.current) return
    if ('host' in job) {
      if (!job.command.trim()) return
      setHost(job.host)
      history.current.push(job.command)
      cursor.current = history.current.length
      setCommand('')
    }
    setBusy(true)
    worker.current.postMessage(job)
    timer.current = window.setTimeout(() => {
      stop()
      setBusy(false)
      setError('コマンドの実行に時間がかかりすぎたため、ターミナルを停止しました。')
    }, 10000)
  }

  if (error)
    return (
      <p role="alert">
        {error}
        <button onClick={reset}>ターミナルを初期化</button>
      </p>
    )
  if (!snap) return <p className="loading">仮想Linuxを起動しています…</p>
  const s = snap.state
  const next = instruction(s, method)
  const selected =
    s.failed && s.current === 'v1'
      ? 'systemd'
      : (s.active ?? (s.deployed && !s.needsRestart ? s.lastMethod : null) ?? method)
  const reason = s.needsRestart && !s.failed && !s.active ? blocked(s, method) : ''
  return (
    <>
      <fieldset
        className="method"
        disabled={busy || !!s.active || (s.deployed && !s.needsRestart) || s.failed}
      >
        <Choice
          label="再起動の方法"
          options={[
            { value: 'phased', label: 'phased restart' },
            { value: 'hot', label: 'hot restart' },
            { value: 'systemd', label: 'systemd' },
          ]}
          value={selected}
          onChange={setMethod}
        />
        <p>
          {selected === 'phased'
            ? 'マスタープロセスを残したまま、ワーカーを1つずつ再起動します。'
            : selected === 'hot'
              ? '待ち受けているソケットを引き継いで、Puma全体を再起動します。'
              : 'サービスを停止してから、もう一度起動します。'}
        </p>
      </fieldset>
      <div className="deployment">
        <div className="terminal-main">
          <div className="instructions">
            <p>{guide(s)}</p>
            {reason && (
              <p className="bad">
                <TriangleAlert size={16} /> {reason}
              </p>
            )}
            <div className="job">
              {'host' in next ? (
                <div>
                  <small>{hosts[next.host]}で実行</small>
                  <code>{next.command}</code>
                </div>
              ) : (
                <span>再起動を1段階進めます。</span>
              )}
              <button className="primary" disabled={busy || !!reason} onClick={() => run(next)}>
                {s.verified && <Check size={16} />}
                {next.label}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
          <div className="terminal">
            <div className="term-tabs">
              {(['local', 'staging'] as const).map((h) => (
                <button key={h} onClick={() => setHost(h)} aria-pressed={host === h} disabled={busy}>
                  {hosts[h]}　{h === 'local' ? 'laptop' : 'web01'}
                </button>
              ))}
            </div>
            <div ref={output} className="console" role="log" aria-label="ターミナルの実行履歴" tabIndex={0}>
              {!entries.length && <span>上のボタンで実行するか、下にコマンドを入力してください。</span>}
              {entries.map(({ line, output, failed }, i) => (
                <div key={i}>
                  <div>{line}</div>
                  <pre className={failed ? 'stderr' : ''}>{output}</pre>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                run({ host, command })
              }}
            >
              <label htmlFor="cmd">{snap.prompts[host]}</label>
              <input
                id="cmd"
                aria-label="コマンド"
                ref={input}
                value={command}
                readOnly={busy}
                maxLength={1500}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="none"
                onChange={(e) => setCommand(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault()
                    cursor.current = Math.max(
                      0,
                      Math.min(history.current.length, cursor.current + (e.key === 'ArrowUp' ? -1 : 1)),
                    )
                    setCommand(history.current[cursor.current] ?? '')
                  }
                }}
              />
              {busy ? (
                <button type="button" onClick={reset}>
                  <Square size={12} />
                  停止して初期化
                </button>
              ) : (
                <button disabled={!command.trim()}>実行</button>
              )}
            </form>
          </div>
          <details className="tools-box">
            <summary>デプロイ先を調べるコマンドを選ぶ</summary>
            <div className="row">
              {tools.map(([label, cmd]) => (
                <button
                  key={label}
                  disabled={busy}
                  onClick={() => {
                    setHost('staging')
                    setCommand(cmd)
                    input.current?.focus()
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </details>
        </div>
        <Status s={s} />
      </div>
      <div className="probes">
        <h3>Nginx経由で募集ページを開いた結果</h3>
        <p className="small">
          状態が変わるたびに1回ずつ確認します。結果と所要時間は、この演習のために設定した値です。実際の所要時間は環境やアクセスの量によって変わります。
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>確認した時点</th>
                <th>ステータスコード</th>
                <th>バージョン</th>
                <th>所要時間</th>
              </tr>
            </thead>
            <tbody>
              {s.history.map((p, i) => (
                <tr key={i}>
                  <td>{p.reason}</td>
                  <td className={p.status === 200 ? 'good' : 'bad'}>{p.status || 'タイムアウト'}</td>
                  <td>{p.version ?? '—'}</td>
                  <td>{p.ms} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

export default function Deploy({ tab }: { tab: number }) {
  const [scenario, setScenario] = useState<Scenario>('normal')
  const [run, setRun] = useState(0)
  return (
    <>
      <Panel shared>
        <section className="surface deploy">
          <div className="bar panel-head">
            <h2 className="panel-title">
              <Terminal />
              デプロイとPumaの再起動を試す
            </h2>
            <span className="badge">シミュレーション</span>
          </div>
          <div className="scenario">
            <label>
              試す条件
              <select value={scenario} onChange={(e) => setScenario(e.target.value as Scenario)}>
                {Object.entries(scenarios).map(([key, label]) => (
                  <option value={key} key={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <span>条件を変えると、仮想Linuxを初期化します。実際のサーバーには接続しません。</span>
          </div>
          <TerminalLab key={scenario + run} scenario={scenario} reset={() => setRun((r) => r + 1)} />
        </section>
      </Panel>
      <Reading id="68" tab={tab}>
        <>
          <h2>デプロイしたコードと実際に動いているコード</h2>
          <p>
            第67章で修正したコードや設定は、稼働中のPumaが読み込み直すまで使われません。本番環境の前に、ステージング環境で新しいバージョンのv2をデプロイし、Pumaを再起動する手順を試しましょう。サーバーは <code>web01</code>{' '}
            の1台で、本番環境と同じように、Pumaのマスタープロセスが2つのワーカーを管理しています。
          </p>
          <h3>1　デプロイ先を調べる</h3>
          <p>
            Pumaは起動するときに <code>current</code>{' '}
            のリンク先からアプリを読み込みます。<code>readlink -f current</code> でリンク先を、
            <code>cat current/config/puma.rb</code> でPumaの設定とワーカー数を確認できます。
          </p>
          <h3>2　ローカルでCapistranoを実行する</h3>
          <p>
            <code>bundle exec cap staging deploy</code> を実行すると、ステージング環境にv2が配置され、
            <code>current</code>{' '}
            のリンク先が切り替わります。ここでは、デプロイに合わせてPumaを自動で再起動する設定（フック）を追加していません。そのため、
            <code>curl</code> で募集ページを開いても、アプリのバージョンを示す <code>X-Events-Release</code>{' '}
            はまだ <code>v1</code> です。
          </p>
          <p>
            <code>curl</code> に指定する <code>localhost</code> は、第22章の <code>127.0.0.1</code>{' '}
            と同じく、コマンドを実行したマシン自身を指します。<code>http://localhost/events/7</code>{' '}
            のようにポート番号を省略すると、Nginxが待ち受ける80番ポートに接続します。
          </p>
          <h3>3　Pumaを再起動してレスポンスを確認する</h3>
          <p>
            Pumaが再起動の指示を受け取った時点では、再起動はまだ終わっていません。第67章で使った{' '}
            <code>pumactl</code> の <code>stats</code> の結果で、起動済みのワーカー数（
            <code>booted_workers</code>
            ）が2、再起動前から残っているワーカー数（<code>old_workers</code>
            ）が0になったかを確認します。続いて、2つのワーカーとHTTPレスポンスのバージョンがすべて{' '}
            <code>v2</code> になったかを確認してください。
          </p>
          <Hint>
            この演習のターミナルでは <code>ps aux | grep puma</code>{' '}
            のようなパイプも使えます。サービスの状態とコマンドの出力は、演習用に簡略化しています。HTTPリクエストで確認するのは、募集ページを開くところまでです。
          </Hint>
        </>
        <>
          <h2>何を読み込み直すかで再起動の方法を選ぶ</h2>
          <p>
            次の3つのコマンドはデプロイ先で実行します。<code>-S</code>{' '}
            には、第67章で調べたstateファイルの場所を指定します。
          </p>
          <h3>ワーカーを1つずつ再起動する（phased restart）</h3>
          <pre>{commands.phased}</pre>
          <p>
            マスタープロセスを残したまま、古いワーカーを1つ停止します。新しいワーカーが起動したら、次のワーカーも同じように入れ替えます。その間は新旧のコードが同時に動くので、どちらのコードでも予約データを読み込める必要があります。
          </p>
          <p>
            この方法でアプリを更新するには、ワーカーを使う構成（クラスターモード）で、<code>config/puma.rb</code> に{' '}
            <code>preload_app! false</code> と <code>prune_bundler</code> を書きます。<code>preload_app! false</code>{' '}
            は第65章のプリロードを無効にする指定です。<code>prune_bundler</code>{' '}
            は、マスタープロセスをBundlerの環境から切り離し、ワーカーが起動するたびに新しいリリースのgemを読み込めるようにする設定です。
          </p>
          <p>
            第65章では、本番環境でプリロードを有効にすると説明しました。無効にすると、ワーカーごとにアプリを読み込むので、メモリの使用量が増えます。メモリに余裕があり、再起動の間もレスポンスを返し続けたいなら、無効にしてphased restartを選びます。予約サービスの本番環境でも、第69章からphased restartを使います。
          </p>
          <p>
            プリロードが有効なまま <code>phased-restart</code>{' '}
            を指示すると、Pumaは次に説明するhot restartに切り替えます。この演習では、実行する前に止めて理由を表示します。
          </p>
          <p>
            <code>directory</code> に <code>current</code>{' '}
            を指定しておくと、Pumaは再起動のときにリンク先を調べ直します。マスタープロセスが読み込んだPuma本体は更新できません。
          </p>
          <h3>Puma全体を再起動する（hot restart）</h3>
          <pre>{commands.hot}</pre>
          <p>
            Pumaが <code>exec</code> を使って自分自身を起動し直す方法です。<code>exec</code>{' '}
            は、PIDを変えずに実行中のプログラムを入れ替える仕組みです。接続を受け付けるソケットは起動し直したPumaに引き継がれます。ワーカーを使わない構成（シングルモード）でも実行でき、Puma本体も更新できます。
          </p>
          <p>
            再起動の途中も接続は受け付けますが、新しいワーカーが起動するまでレスポンスを返せません。この演習では{' '}
            <code>curl</code>{' '}
            が待つ時間を1秒に制限しました。ワーカーの起動にそれ以上かかると、タイムアウトになります。
          </p>
          <h3>サービスを停止してから起動する（systemd）</h3>
          <pre>{commands.systemd}</pre>
          <p>
            この構成でソケットを管理しているのはPumaです。Pumaが停止すると転送先がなくなり、Nginxは502を返します。systemdのソケットユニットで待ち受ける構成なら、Pumaの停止中も接続を受け付けられます。第69章で試します。
          </p>
          <Hint>
            シグナルで指示する場合は、hot restartに <code>SIGUSR2</code>、phased restartに{' '}
            <code>SIGUSR1</code> を使います。<code>pumactl</code> の引数は <code>phased-restart</code> です。
            <code>puma:phased_restart</code>{' '}
            のようなCapistranoのタスク名は、使っているプラグインや独自に定義したタスクを確認してください。
          </Hint>
          <Decision
            label="Puma本体を更新するときの再起動"
            hint="病院の予約アプリで、Puma本体を新しいバージョンに更新します。診療時間中に再起動しても、予約の画面でエラーを出したくありません。どの方法を選びますか。"
            options={[
              [
                'phased restart',
                'マスタープロセスは再起動しないので、マスタープロセスが読み込んだPuma本体は古いままです。アプリのコードだけを更新するときに向いています。',
                false,
              ],
              [
                'hot restart',
                'Puma本体も新しくなり、再起動の間に届いた接続も待たせて処理できます。待つ時間はワーカーの起動にかかる時間で決まるので、先にステージング環境で測ります。',
                true,
              ],
              [
                'systemctl restart',
                'サービスが停止してから起動するまでの間は、Nginxが502を返します。診療時間外に行うなら選べる方法です。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>v2の起動に失敗したら再起動を中断する</h2>
          <p>
            実習の条件を「v2の起動に失敗する」に変えます。phased restartでは、v2の起動に失敗しても、残っているv1のワーカーが200を返すことがあります。ステータスコードだけでなく、どのバージョンがレスポンスを返したかと、ワーカーがいくつ起動しているかも確認してください。
          </p>
          <p>
            <code>journalctl -u puma.service</code>{' '}
            で起動に失敗した原因を調べます。今回の原因はv2で使う設定値の不足です。現在のデータをv1で扱えることを確認してから、ローカルで{' '}
            <code>bundle exec cap staging deploy:rollback</code>{' '}
            を実行し、デプロイ先でサービスを再起動します。
          </p>
          <h3>ユーザーへの影響をチームに報告する</h3>
          <p>
            たとえば「v2の起動に失敗した後も、v1のワーカーが1つ残り、確認用のリクエストには200を返しました」と報告します。失敗したリクエストの割合と、復旧後のワーカー数も書いてください。
          </p>
          <p>
            実際の運用では申し込みに成功した件数、二重予約の有無、通知の送信履歴も調べます。リンク先をv1に戻しても、データベースの変更や送信済みの通知は元に戻りません。
          </p>
          <p>
            次の章では、本番環境の3台にデプロイします。この章で手動で実行した再起動とレスポンスの確認も、Capistranoのタスクに加えます。
          </p>
        </>
      </Reading>
    </>
  )
}
