import { useRef } from 'react'
import { FileClock, RotateCcw, TriangleAlert } from 'lucide-react'
import { decide, evidence, inspect, startInspection, trials, type Inspection } from '../labs/inspection'

export function InspectionLab({ state, select }: { state: Inspection; select: (s: Inspection) => void }) {
  const { trial, phase, feedback } = state
  const { target, running, reservations, lastRead, rolled, stopped, stale } = inspect(state)
  const card = evidence(state)
  const heading = useRef<HTMLHeadingElement>(null)
  function advance(next: Inspection) {
    select(next)
    if (!next.feedback) heading.current?.focus({ preventScroll: true })
  }
  return (
    <section className="surface inspect-lab" aria-label="デプロイした後の確認と判断を練習する">
      <div className="bar panel-head">
        <h2 className="panel-title">
          <FileClock />
          デプロイの結果を確認して次の対応を決める
        </h2>
        <span className="badge record">実行記録を使った演習</span>
      </div>
      <div className="inspect-switch">
        <div role="group" aria-label="使う実行記録">
          {trials.map((t) => (
            <button key={t} aria-pressed={t === trial} onClick={() => select(startInspection(t))}>
              記録{t}
            </button>
          ))}
        </div>
        <button onClick={() => select(startInspection(trial))}>
          <RotateCcw size={14} />
          この記録をやり直す
        </button>
      </div>
      <dl className="inspect-facts">
        <div>
          <dt>current のリンク先</dt>
          <dd>{target}</dd>
        </div>
        <div className={stale || stopped ? 'attention' : 'ready'}>
          <dt>レスポンスを返したアプリ</dt>
          <dd>{running}</dd>
        </div>
        <div>
          <dt>events_staging の予約</dt>
          <dd>{reservations.length}件</dd>
        </div>
        <div className={lastRead === '500' ? 'attention' : lastRead === '200' ? 'ready' : ''}>
          <dt>予約番号2の完了画面</dt>
          <dd>{lastRead ? 'HTTP ' + lastRead : '未確認'}</dd>
        </div>
      </dl>
      <div className="inspect-action">
        <div className="release-record">
          <span>
            {phase === 'complete'
              ? '確認したレスポンス'
              : '記録' + trial + '　' + (rolled ? 'ロールバック後' : 'ステージング環境')}
          </span>
          <pre>{card.log}</pre>
          {card.diagnostic && (
            <>
              <span>
                {phase === 'complete'
                  ? 'Railsのログ'
                  : phase === 'saved'
                    ? 'Railsのログとcurlの所要時間'
                    : 'Railsのログとテストの結果'}
              </span>
              <pre>{card.diagnostic}</pre>
            </>
          )}
        </div>
        <div className="inspect-choice">
          <div aria-live="polite">
            <h3 tabIndex={-1} ref={heading}>
              {card.title}
            </h3>
            <p>{card.prompt}</p>
          </div>
          <div className="row">
            {card.choices.map((choice) => (
              <button
                key={choice.label}
                className={card.choices.length === 1 ? 'primary' : ''}
                onClick={() => advance(decide(state, choice))}
              >
                {choice.label}
              </button>
            ))}
            {phase === 'complete' && (
              <button
                className="primary"
                onClick={() => advance(startInspection(trials[(trials.indexOf(trial) + 1) % trials.length]))}
              >
                次の記録を試す
              </button>
            )}
          </div>
        </div>
      </div>
      {feedback && (
        <p className="inspect-feedback" role="status">
          <TriangleAlert size={17} />
          {feedback}
        </p>
      )}
    </section>
  )
}
