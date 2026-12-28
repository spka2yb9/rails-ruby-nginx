import { useState } from 'react'
import { ArrowRight, ArrowLeft, FileClock, RotateCcw } from 'lucide-react'
import { Choice } from '../components/controls'
import {
  changes,
  environments,
  firstView,
  marks,
  phase,
  pickCase,
  stages,
  takeaway,
  type LoadingView,
  type Side,
} from '../labs/loading'

function Column({ side, view }: { side: Side; view: LoadingView }) {
  const data = pickCase(view.change)
  const config = data[side].boot
  const result = phase(view, side)
  const [inspect, set] = useState<string>()
  return (
    <section className={'load-column ' + side} aria-label={side === 'development' ? '開発環境' : '本番環境'}>
      <h3>
        {side === 'development' ? '開発環境' : '本番環境'}
        <code>{side}</code>
      </h3>
      <div className="load-config">
        <code>eager_load = {String(config.eager)}</code>
        <code>enable_reloading = {String(config.reload)}</code>
      </div>
      <div className={'load-outcome ' + result.kind} role="status">
        <div>{result.body}</div>
        <span>{result.note}</span>
      </div>
      {result.log.length > 0 && (
        <>
          <h4>実行した順番</h4>
          <ol className="load-steps">
            {result.log.map((name, i) => (
              <li key={i}>
                <button
                  className={
                    name === 'model' || (view.change === 'setting' && name === 'initializer') ? 'marked' : ''
                  }
                  aria-expanded={inspect === name}
                  onClick={() => set(inspect === name ? undefined : name)}
                >
                  <span>{i + 1}</span>
                  <code>{marks[name][0]}</code>
                  <span aria-hidden>{inspect === name ? '−' : '＋'}</span>
                </button>
                {inspect === name && <p>{marks[name][1]}</p>}
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}

export function LoadingLab({ view, move }: { view: LoadingView; move: (v: LoadingView) => void }) {
  const { change, step } = view
  const item = pickCase(change)
  const next = (index: number) => move({ ...view, step: index })
  return (
    <section className="surface load-lab" aria-label="開発環境と本番環境の読み込みを比較する">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <FileClock />
          名簿の見出しが変わるタイミングを調べる
        </h2>
        <span className="badge record">Railsの実行記録</span>
      </div>
      <div className="load-options">
        <Choice
          label="試す変更"
          options={changes}
          value={change}
          onChange={(change) => move({ change, step })}
        />
        <div className="change-file">
          <code>{item.file}</code>
          <div>
            <code>{item.from}</code>
            <ArrowRight size={14} />
            <code>{item.to}</code>
          </div>
        </div>
      </div>
      <div className="load-timeline" role="group" aria-label="表示するステップ">
        {stages.map((s, i) => (
          <button key={s} aria-pressed={i === step} onClick={() => next(i)}>
            <span>{i + 1}</span>
            {s}
          </button>
        ))}
      </div>
      <div className="load-nav">
        <button aria-label="前のステップへ戻る" disabled={step === 0} onClick={() => next(step - 1)}>
          <ArrowLeft size={16} />
        </button>
        <span>
          {step === 2
            ? 'ファイルを保存'
            : step === 0 || step === 4
              ? 'Railsの起動'
              : step === 5 && change === 'mismatch'
                ? '開発環境だけで GET /roster'
                : 'GET /roster'}
        </span>
        {step < stages.length - 1 ? (
          <button className="primary" onClick={() => next(step + 1)}>
            {
              ['最初の表示へ', 'ファイルを変更する', 'もう一度表示する', '再起動する', '再起動後に表示する'][
                step
              ]
            }
            <ArrowRight size={16} />
          </button>
        ) : (
          <button onClick={() => move(firstView)}>
            <RotateCcw size={15} />
            最初の起動に戻す
          </button>
        )}
      </div>
      <div className="load-columns">
        {environments.map((side) => (
          <Column key={side + change + step} side={side} view={view} />
        ))}
      </div>
      <div className="load-walk">
        <p>{takeaway(view)}</p>
        {step >= 2 && (
          <details key={change}>
            <summary>変更後に bin/rails zeitwerk:check を実行した結果</summary>
            <pre>{item.check}</pre>
            <p>
              {change === 'mismatch'
                ? 'roster_title.rb で RosterTitle が定義されていないため、エラーになりました。'
                : '対象のファイルをすべて読み込めました。見出しが正しいかどうかは、実際に名簿を開いて確認します。'}
            </p>
          </details>
        )}
      </div>
    </section>
  )
}
