import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUp, FileText, Laptop, Play, Server, Terminal } from 'lucide-react'
import type { TerminalMode, VisitEntry, VisitJob, VisitMessage, VisitState } from '../labs/visit'
import { ServiceMonitor, ServiceChange } from './ServiceMonitor'
import {
  guideService,
  checkpoints,
  serviceSteps,
  type ServiceAction,
  type ServicePoint,
} from '../labs/serviceGuide'
import { guideVisit, visitSteps } from '../labs/visitGuide'
import { guidePuma, launch, pumaExamples } from '../labs/pumaGuide'
import { PumaMonitor, Connections } from './PumaMonitor'

const initialGuide = {
  step: 0,
  note: '「例を実行」を押すと、表示中のコマンドを実行します。コマンドは自分で入力することもできます。',
}
const navigation: Record<string, string> = {
  ' ': ' ',
  b: 'b',
  q: 'q',
  j: 'j',
  k: 'k',
  g: 'g',
  G: 'G',
  Escape: 'q',
  ArrowDown: 'j',
  ArrowUp: 'k',
  PageDown: ' ',
  PageUp: 'b',
}

function showLatest(el: HTMLDivElement | null, mode: TerminalMode) {
  if (!el) return
  const last = el.lastElementChild
  el.scrollTop =
    mode === 'service' && last && last.clientHeight > el.clientHeight - 24
      ? el.scrollTop + last.getBoundingClientRect().top - el.getBoundingClientRect().top - 12
      : el.scrollHeight
}

type SessionProps = { mode: TerminalMode; checkpoint?: ServicePoint }

function Session({ reset, mode, checkpoint }: SessionProps & { reset: () => void }) {
  const puma = mode === 'puma'
  const [system, show] = useState<VisitState>()
  const [entries, append] = useState<VisitEntry[]>([])
  const [guide, explain] = useState(checkpoint ? checkpoints[checkpoint] : initialGuide)
  const [command, edit] = useState('')
  const [error, fail] = useState('')
  const [page, display] = useState('')
  const [busy, wait] = useState(true)
  const worker = useRef<Worker | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const input = useRef<HTMLInputElement>(null)
  const output = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const offset = useRef(0)
  const draft = useRef('')
  const reading = !!page
  const fromInput = useRef(false)
  const serviceStep = mode === 'service' ? serviceSteps[guide.step] : undefined
  const [example, help] = serviceStep
    ? ['cmd' in serviceStep ? serviceStep.cmd : '', serviceStep.help]
    : puma
      ? pumaExamples(system?.puma)[guide.step]
      : visitSteps[guide.step]
  const starting = example === launch

  function stop(message: string) {
    window.clearTimeout(timer.current)
    worker.current?.terminate()
    worker.current = null
    fail(message)
  }
  function post(job: VisitJob) {
    worker.current?.postMessage(job)
  }
  useEffect(() => {
    const w = new Worker(new URL('../labs/terminal.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    w.onmessage = ({ data }: MessageEvent<VisitMessage>) => {
      window.clearTimeout(timer.current)
      if ('error' in data) {
        stop('ターミナルでエラーが発生しました。初期化するとやり直せます。')
        return
      }
      if ('page' in data) {
        display(data.page)
        return
      }
      display('')
      show(data)
      if (data.entry) {
        const entry = data.entry
        append((list) => [...list.slice(-59), entry])
        explain((prev) => {
          if (data.service) return guideService(prev.step, data.service, entry)
          return data.puma ? guidePuma(prev.step, data.puma, entry) : guideVisit(prev.step, data)
        })
      } else if (data.puma?.pid) explain(guidePuma(0, data.puma))
      else if (data.service?.action) explain(guideService(0, data.service))
      wait(false)
    }
    w.onerror = () => stop('ターミナルを起動できませんでした。')
    post({ visit: 'start', mode, checkpoint })
    timer.current = window.setTimeout(
      () => stop('ターミナルの起動に時間がかかりすぎたため、停止しました。'),
      15000,
    )
    return () => {
      window.clearTimeout(timer.current)
      w.terminate()
      worker.current = null
    }
  }, [mode, checkpoint])
  useEffect(() => {
    if (reading) paper.current?.focus({ preventScroll: true })
    else if (entries.length) {
      showLatest(output.current, mode)
      if (fromInput.current || entries.at(-1)?.viewed) input.current?.focus({ preventScroll: true })
    }
  }, [entries, reading, mode])
  useEffect(() => {
    const revealLatest = () => {
      showLatest(output.current, mode)
    }
    window.addEventListener('resize', revealLatest)
    return () => window.removeEventListener('resize', revealLatest)
  }, [mode])
  function recall(line: string) {
    edit(line)
    offset.current = 0
    input.current?.focus()
  }
  function run(line: string, manual = false) {
    if (busy || !line.trim()) return
    fromInput.current = manual
    wait(true)
    if (manual) edit('')
    offset.current = 0
    post(
      puma && line.trim() === launch && !system?.puma?.pid
        ? { visit: 'launch' }
        : { visit: 'run', command: line.trim() },
    )
    timer.current = window.setTimeout(
      () => stop('コマンドの実行に時間がかかりすぎたため、ターミナルを停止しました。'),
      10000,
    )
  }
  function change(action: ServiceAction) {
    if (busy) return
    wait(true)
    post({ visit: 'change', action })
    timer.current = window.setTimeout(() => stop('サービスの状態を確認できませんでした。'), 10000)
  }
  function sendKey(key: string) {
    post({ visit: 'key', key })
    if (key === 'q') timer.current = window.setTimeout(() => stop('less を終了できませんでした。'), 5000)
  }
  if (error)
    return (
      <div role="alert" className="row visit-loading">
        {error}
        <button onClick={reset}>ターミナルを初期化</button>
      </div>
    )
  if (!system) return <div className="visit-loading">仮想Linuxを起動しています…</div>
  return (
    <>
      {system.service ? (
        <ServiceMonitor state={system.service} />
      ) : system.puma ? (
        <PumaMonitor state={system.puma} busy={busy} start={() => run(launch)} />
      ) : (
        <div className="visit-locations">
          <div className={system.remote ? '' : 'here'}>
            <Laptop size={19} />
            <span>
              ローカル<code>laptop</code>
            </span>
            {!system.remote && <small>操作中</small>}
          </div>
          <span>
            <ArrowRight size={17} />
            SSH
          </span>
          <div className={system.remote ? 'here' : ''}>
            <Server size={19} />
            <span>
              ステージング<code>web01</code>
            </span>
            {system.remote && <small>操作中</small>}
          </div>
        </div>
      )}
      <div className="visit-detail">
        <div className="terminal">
          <div className="visit-caption">
            <span>
              {puma && 'ターミナルB　'}
              {reading ? 'less でログを表示中' : system.user + '@' + system.hostname}
            </span>
            <code>{system.cwd}</code>
            {!reading && entries.length > 0 && (
              <button disabled={busy} onClick={() => recall(entries.at(-1)!.command)}>
                直前のコマンドを編集
              </button>
            )}
          </div>
          {reading ? (
            <div
              ref={paper}
              tabIndex={0}
              className="visit-pager"
              role="group"
              aria-label="less で開いたログ。スペースで次のページ、bで前のページ、qで終了"
              onKeyDown={(e) => {
                if (e.ctrlKey || e.altKey || e.metaKey || e.target !== e.currentTarget) return
                const key = navigation[e.key]
                if (key) {
                  e.preventDefault()
                  sendKey(key)
                }
              }}
            >
              <pre aria-live="polite">{page}</pre>
              <div className="row">
                <button onClick={() => sendKey('b')}>b　前のページ</button>
                <button onClick={() => sendKey(' ')}>Space　次のページ</button>
                <button onClick={() => sendKey('q')}>q　終了</button>
              </div>
            </div>
          ) : (
            <>
              <div className="console" ref={output} role="log" aria-label="コマンドと出力" tabIndex={0}>
                {!entries.length && <span>ここにコマンドと実行結果が表示されます。</span>}
                {entries.map((e, i) => (
                  <div key={i}>
                    <div>
                      {e.prompt}
                      <span>{e.command}</span>
                    </div>
                    {e.stdout && <pre>{e.stdout}</pre>}
                    {e.stderr && <pre className="stderr">{e.stderr}</pre>}
                    {e.viewed && <pre>less を終了しました。</pre>}
                    {!e.viewed && !e.stdout && !e.stderr && <pre>出力なし　終了ステータス {e.code}</pre>}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  run(command, true)
                }}
              >
                <label htmlFor="visit-command">{system.prompt}</label>
                <input
                  ref={input}
                  id="visit-command"
                  aria-label="コマンド"
                  value={command}
                  maxLength={1200}
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  readOnly={busy}
                  placeholder="コマンドを入力"
                  onChange={(e) => {
                    edit(e.target.value)
                    offset.current = 0
                  }}
                  onKeyDown={(e) => {
                    if (!['ArrowUp', 'ArrowDown'].includes(e.key) || e.nativeEvent.isComposing) return
                    e.preventDefault()
                    if (!offset.current) draft.current = command
                    offset.current = Math.max(
                      0,
                      Math.min(entries.length, offset.current + (e.key === 'ArrowUp' ? 1 : -1)),
                    )
                    edit(offset.current ? entries.at(-offset.current)!.command : draft.current)
                  }}
                />
                {busy ? (
                  <button type="button" onClick={reset}>
                    停止して初期化
                  </button>
                ) : (
                  <button disabled={!command.trim()}>実行</button>
                )}
              </form>
            </>
          )}
        </div>
        <div className="visit-guide">
          {reading ? (
            <>
              <h3>
                <FileText size={17} />
                ログを1画面ずつ読む
              </h3>
              <p>1ページに6行ずつ表示します。次のページに進み、リクエストIDが r72 の行を探してください。</p>
              <p>
                最後のページには <code>(END)</code> と表示されます。q を押すと、コマンドの入力に戻ります。
              </p>
            </>
          ) : serviceStep && 'action' in serviceStep ? (
            <ServiceChange step={serviceStep} busy={busy} change={change} />
          ) : (
            <>
              <h3>
                <Terminal size={17} />
                {puma ? (starting ? 'ターミナルAで起動' : 'ターミナルBで確認') : '次に実行するコマンド'}
              </h3>
              <p>{help}</p>
              <pre>{example}</pre>
              <div className="row">
                <button className="primary" disabled={busy} onClick={() => run(example)}>
                  <Play size={15} />
                  {starting ? 'ターミナルAで起動する' : '例を実行'}
                </button>
                {!starting && (
                  <button disabled={busy} onClick={() => recall(example)}>
                    入力欄にコピー
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      {!reading && system.entry?.pipe && !system.entry.stderr && (
        <div className="visit-pipe" aria-label="パイプでつないだ2つのコマンドの出力">
          <section>
            <h3>左のコマンドの出力</h3>
            <code>{system.entry.pipe.from}</code>
            <pre>{system.entry.pipe.output || '該当する行なし'}</pre>
          </section>
          <ArrowRight size={18} />
          <section>
            <h3>右のコマンドの出力</h3>
            <code>{system.entry.pipe.to}</code>
            <pre>{system.entry.stdout || '該当する行なし'}</pre>
          </section>
        </div>
      )}
      <div className="visit-note" role="status">
        <ArrowUp size={17} />
        {reading ? 'スペースキーと b でページを移動します。画面のボタンでも操作できます。' : guide.note}
      </div>
      {system.puma && <Connections history={system.puma.history} repeat={recall} />}
    </>
  )
}
export function VisitTerminal({ mode = 'visit', checkpoint }: Partial<SessionProps>) {
  const [revision, restart] = useState(0)
  const titles = {
    visit: 'ステージングサーバーのログを調べる',
    puma: 'Pumaを起動して募集ページを開く',
    service: 'systemdでPumaを起動する',
  }
  return (
    <section className={'surface visit ' + mode + '-lab'} aria-label={titles[mode]}>
      <div className="bar panel-head">
        <h2 className="panel-title">
          <Terminal />
          {titles[mode]}
        </h2>
        <span className="badge">仮想Linux</span>
      </div>
      <Session key={revision} mode={mode} checkpoint={checkpoint} reset={() => restart(revision + 1)} />
    </section>
  )
}
