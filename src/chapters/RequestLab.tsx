import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, RotateCcw, Route, Waypoints } from 'lucide-react'
import { Execute, Workshop } from '../components/Workshop'
import { Check, Choice } from '../components/controls'
import { useRunner } from '../labs/useRunner'
import { rackHosts, rackPresets, rackResult, rackSource, type RackExercise } from '../labs/rackRuby'
import {
  findings,
  layerNames,
  layersFor,
  layerStates,
  marksFor,
  narrate,
  notes,
  orders,
  pickRequest,
  requests,
  routeMeaning,
  routeResult,
  routeTargets,
  type RequestName,
  type RouteView,
} from '../labs/request'

export function RackLab() {
  const runner = useRunner()
  const [code, setCode] = useState<string>(rackPresets[0][1])
  const [host, setHost] = useState<(typeof rackHosts)[number]>('events.test')
  const input: RackExercise = { lang: 'Ruby', exercise: 'rack', code, host }
  const result = runner.result
  const output = result?.version && result.text ? rackResult(result.text) : null
  function edit(text: string) {
    runner.finish()
    setCode(text)
  }
  return (
    <div className="method-ruby rack-lab">
      <Workshop
        label="名簿を返すアプリをミドルウェアでラップする"
        mode="ブラウザで実行"
        left={
          <>
            <Choice
              label="開くホスト名"
              options={rackHosts.map((value) => ({ value, label: value }))}
              value={host}
              onChange={(value) => {
                runner.finish()
                setHost(value)
              }}
            />
            <div className="row" role="group" aria-label="ミドルウェアの組み合わせの例">
              {rackPresets.map(([label, text]) => (
                <button key={label} aria-pressed={code.replaceAll(' ', '') === text} onClick={() => edit(text)}>
                  {label}
                </button>
              ))}
            </div>
            <Execute runner={runner} label="Rubyを実行" execute={() => runner.run(input)} />
            <div className="method-program">
              {rackSource(input).map((line, i) => (
                <div key={i}>
                  <span aria-hidden>{i + 1}</span>
                  {i === 23 ? (
                    <label>
                      {'app = '}
                      <input
                        spellCheck={false}
                        aria-label="appに代入する式"
                        maxLength={80}
                        value={code}
                        onChange={(e) => edit(e.target.value)}
                      />
                    </label>
                  ) : (
                    <code>{line}</code>
                  )}
                </div>
              ))}
            </div>
          </>
        }
        right={
          <div className="method-observe" aria-live="polite">
            <h3>app.call が返した3つの要素</h3>
            {result?.error ? (
              <p role="alert" className="method-error">
                {result.error}
              </p>
            ) : output ? (
              <>
                <dl className="rack-response">
                  <div>
                    <dt>ステータスコード</dt>
                    <dd className={output.status === '200' ? 'ok' : 'stopped'}>{output.status}</dd>
                  </div>
                  <div>
                    <dt>ヘッダー</dt>
                    <dd>{output.headers || '空'}</dd>
                  </div>
                  <div>
                    <dt>レスポンスボディ</dt>
                    <dd>{output.body}</dd>
                  </div>
                </dl>
                <h3>呼び出された順番</h3>
                <ol className="rack-calls">
                  {output.calls.map((c, i) => (
                    <li key={i} className={c.at}>
                      {c.at === 'enter' ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
                      <code>{c.name}</code>
                      <span>{c.at === 'enter' ? '呼び出された' : c.value + ' を返した'}</span>
                    </li>
                  ))}
                </ol>
                <p>
                  {output.calls.some((c) => c.name === 'roster')
                    ? '名簿を返す roster まで呼び出されました。'
                    : '名簿を返す roster は呼び出されていません。'}
                  {output.headers
                    ? 'ヘッダーに x-request-id が付いています。'
                    : 'ヘッダーに x-request-id は付いていません。'}
                </p>
              </>
            ) : (
              <p>
                実行すると、呼び出された順番と、それぞれが返した値がここに表示されます。24行目の式は書き換えられます。
              </p>
            )}
          </div>
        }
      />
    </div>
  )
}

export function RouteLab({ view, select }: { view: RouteView; select: (v: RouteView) => void }) {
  const result = routeResult(view)
  return (
    <section className="surface request-lab" aria-label="ルートの順番と、呼び出されるアクションを調べる">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Route />
          どのルートに一致するかを調べる
        </h2>
        <span className="badge">Railsの実行記録</span>
      </div>
      <div className="route-options">
        <Choice
          label="routes.rb の書き方"
          options={orders}
          value={view.order}
          onChange={(order) => select({ ...view, order })}
        />
        <div className="route-targets" role="group" aria-label="送るリクエスト">
          {routeTargets.map((label, i) => (
            <button key={label} aria-pressed={view.target === i} onClick={() => select({ ...view, target: i })}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <ol className="route-lines">
        {result.lines.map((line, i) => (
          <li key={line} className={result.line === i ? 'matched' : ''}>
            <code>{line}</code>
            <span>{result.verdicts[i]}</span>
          </li>
        ))}
      </ol>
      <div className="route-outcome" role="status">
        {result.params ? (
          <dl>
            <div>
              <dt>呼び出すアクション</dt>
              <dd>
                {result.params.controller}#{result.params.action}
              </dd>
            </div>
            <div>
              <dt>params[:id]</dt>
              <dd>{'id' in result.params ? JSON.stringify(result.params.id) : 'なし'}</dd>
            </div>
          </dl>
        ) : (
          <dl>
            <div>
              <dt>呼び出すアクション</dt>
              <dd className="stopped">なし</dd>
            </div>
          </dl>
        )}
        <p>{routeMeaning(result)}</p>
      </div>
    </section>
  )
}

export function JourneyLab({ name, select }: { name: RequestName; select: (name: RequestName) => void }) {
  const [all, showAll] = useState(false)
  const marks = marksFor(name, all)
  // リクエストを選んだ直後は最後まで進めた状態を表示し、必要なら最初から1つずつ進める。
  // 位置はリクエストと組にして保持するので、別のリクエストを選ぶと最後まで進めた状態に戻る。
  const [held, hold] = useState<{ name: RequestName; at: number }>()
  const at = held?.name === name ? held.at : marks.length
  const move = (to: number) => hold({ name, at: to })
  const [inspect, open] = useState<string>()
  const item = pickRequest(name)
  const layers = layersFor(name, all)
  const passed = marks.slice(0, at)
  const states = layerStates(passed)
  const current = passed.at(-1)
  const finished = at === marks.length
  const log = item.log.slice(0, finished ? undefined : (current?.log ?? 0))
  const hidden = layersFor(name, true).length - layersFor(name, false).length
  return (
    <section className="surface request-lab" aria-label="リクエストが通った処理とレスポンスを調べる">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Waypoints />
          リクエストがどこまで届いたかを調べる
        </h2>
        <span className="badge">Railsの実行記録</span>
      </div>
      <div className="request-choices" role="group" aria-label="送ったリクエスト">
        {requests.map((r) => {
          const c = pickRequest(r.value)
          return (
            <button
              key={r.value}
              aria-pressed={r.value === name}
              onClick={() => {
                select(r.value)
                open(undefined)
              }}
            >
              <span>{r.label}</span>
              <small>{r.short}</small>
              <b className={c.status === 200 ? 'ok' : ''}>{c.status}</b>
            </button>
          )
        })}
      </div>
      <div className="journey">
        <div>
          <p className="journey-request">
            <code>
              {item.verb} {item.path}
            </code>
            <small>Host: {item.host}</small>
          </p>
          <div className="journey-nav">
            <button onClick={() => move(0)} disabled={at === 0}>
              <RotateCcw size={14} />
              最初から
            </button>
            <button aria-label="1つ前に戻る" disabled={at === 0} onClick={() => move(at - 1)}>
              <ChevronLeft size={16} />
            </button>
            <button className="primary" disabled={finished} onClick={() => move(at + 1)}>
              次へ
              <ChevronRight size={16} />
            </button>
            <button disabled={finished} onClick={() => move(marks.length)}>
              最後まで
            </button>
          </div>
          <p className="journey-now" role="status">
            {finished ? `ブラウザに ${item.status} のレスポンスが返りました。` : narrate(current, name)}
          </p>
          <ol className="journey-layers">
            {layers.map((layer) => {
              const s = states[layer]
              const note = notes[layer]
              const here = !finished && current?.layer === layer
              return (
                <li
                  key={layer}
                  className={[s ? 'reached' : 'unreached', here ? 'here' : '', note ? '' : 'minor'].join(' ')}
                >
                  <button
                    aria-expanded={note ? inspect === layer : undefined}
                    disabled={!note}
                    onClick={() => open(inspect === layer ? undefined : layer)}
                  >
                    <span className="went">{s ? <ArrowDown size={14} /> : ''}</span>
                    <span className="layer-name">
                      <code>{layer === 'router' ? 'ルーター' : layerNames(layer)}</code>
                      {note && <small>{note[0]}</small>}
                    </span>
                    <span className={'back ' + (s?.error ? 'raised' : '')}>
                      {s?.state === 'done' ? (
                        <>
                          <ArrowUp size={14} />
                          {s.error ? '例外' : (s.status ?? '次へ')}
                        </>
                      ) : s ? (
                        '処理中'
                      ) : finished ? (
                        '未実行'
                      ) : (
                        ''
                      )}
                    </span>
                  </button>
                  {inspect === layer && note && <p>{note[1]}</p>}
                </li>
              )
            })}
          </ol>
          <Check label={`省略した${hidden}個のミドルウェアも表示する`} checked={all} onChange={(v) => { showAll(v); move(marks.length) }} />
        </div>
        <div className="journey-result">
          <h3>ブラウザに返ったレスポンス</h3>
          {finished ? (
            <dl className="rack-response">
              <div>
                <dt>ステータスコード</dt>
                <dd className={item.status === 200 ? 'ok' : 'stopped'}>{item.status}</dd>
              </div>
              <div>
                <dt>X-Request-Id</dt>
                <dd>{item.requestId ?? 'なし'}</dd>
              </div>
              <div>
                <dt>レスポンスボディ</dt>
                <dd>{item.body || '空'}</dd>
              </div>
            </dl>
          ) : (
            <p>レスポンスはまだ返っていません。</p>
          )}
          <h3>Railsのログ</h3>
          {log.length ? (
            <pre className="journey-log">{log.join('\n')}</pre>
          ) : (
            <p>{finished ? 'このリクエストの行はありません。' : 'まだ何も出力されていません。'}</p>
          )}
          {finished && (
            <div className="journey-finding">
              <dl>
                <div>
                  <dt>最も内側で実行された処理</dt>
                  <dd>{findings[name].last === 'router' ? 'ルーター' : layerNames(findings[name].last)}</dd>
                </div>
                <div>
                  <dt>レスポンスを作った処理</dt>
                  <dd>
                    {findings[name].made === 'rescue_with_handler'
                      ? 'rescue_from'
                      : layerNames(findings[name].made)}
                  </dd>
                </div>
              </dl>
              <p>{findings[name].text}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
