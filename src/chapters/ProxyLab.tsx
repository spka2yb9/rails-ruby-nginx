import { ArrowRight, Check, CircleOff, FileClock, Play, TriangleAlert } from 'lucide-react'
import { conditions, targets, trace, type Condition, type Target } from '../labs/proxy'

export type Scene = { target: Target; condition: Condition; compare?: boolean }

export function ProxyLab({ scene, select }: { scene: Scene; select: (value: Scene) => void }) {
  const { target, condition, compare } = scene
  const { url, path, steps, failedAt, response, direct, error, note, comparison } = trace(target, condition)
  const broken = condition === 'forward'
  const showDirect = compare && !!direct

  return (
    <section className="surface proxy-lab" aria-label="Nginx経由の結果とPumaの結果を比べる">
      <div className="bar panel-head">
        <h2 className="panel-title">
          <FileClock />
          リクエストがどこまで届いたかを調べる
        </h2>
        <span className={'badge' + (condition === 'dns' ? '' : ' record')}>
          {condition === 'dns' ? '名前解決のシミュレーション' : '実行記録から再現'}
        </span>
      </div>
      <div className="proxy-targets" role="group" aria-label="開くページ">
        {targets.map(([key, label]) => (
          <button key={key} aria-pressed={target === key} onClick={() => select({ target: key, condition })}>
            {label}
          </button>
        ))}
      </div>
      <div className="proxy-main">
        <div className="proxy-controls" role="group" aria-label="接続の条件">
          <h3>接続の条件を変える</h3>
          {conditions.map(([key, label]) => (
            <button
              key={key}
              aria-pressed={condition === key}
              onClick={() => select({ target, condition: key })}
            >
              {label}
              <ArrowRight size={15} aria-hidden />
            </button>
          ))}
        </div>
        <div className="proxy-trace">
          <code className="proxy-url">{url}</code>
          <ol aria-label="名前解決からレスポンスまでの段階">
            {steps.map(([name, value], i) => {
              const failed = failedAt === i
              const pending = failedAt !== undefined && failedAt < i
              const Icon = pending ? CircleOff : failed ? TriangleAlert : Check
              return (
                <li key={name} className={pending ? 'skipped' : failed ? 'blocked' : ''}>
                  <span>
                    <Icon size={14} aria-hidden />
                    {name}
                  </span>
                  <small>{pending ? '未実行' : value}</small>
                </li>
              )
            })}
          </ol>
          <div className="proxy-result" data-ok={response?.head.includes(' 200 ')}>
            {response ? (
              <>
                <code>{response.head}</code>
                {!response.head.endsWith(response.body) && <span>{response.body}</span>}
              </>
            ) : (
              <code>{error}</code>
            )}
          </div>
          <div className="proxy-logs">
            <div>
              <span>access.log</span>
              <code>{response?.access ?? '今回のログはありません'}</code>
            </div>
            {response && error && (
              <div>
                <span>error.log</span>
                <code>{error}</code>
              </div>
            )}
          </div>
          {direct && (
            <div className="proxy-direct">
              <button
                className={showDirect ? '' : 'primary'}
                aria-expanded={showDirect}
                onClick={() => select({ ...scene, compare: !showDirect })}
              >
                {!showDirect && <Play size={14} />}
                {showDirect ? 'Pumaに直接送った結果を閉じる' : 'Pumaに直接リクエストを送る'}
              </button>
              {showDirect && (
                <div>
                  <code>curl -i http://127.0.0.1:9292{path}</code>
                  <span>
                    <code>{direct[0]}</code>　{direct[1]}
                  </span>
                </div>
              )}
              {broken && showDirect && (
                <button onClick={() => select({ ...scene, condition: 'normal' })}>
                  転送先を9292番ポートに戻す
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <p className="proxy-note" role="status">
        {showDirect ? comparison : note}
      </p>
    </section>
  )
}
