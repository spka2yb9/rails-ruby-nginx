import { MousePointerClick } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { describeTiming, pickRepeat, scaleOf, speeds, ways, type Timing } from '../../labs/windows/systemSpec'
import './systemSpec.css'

const ms = (v: number) => v.toLocaleString('ja-JP')

export function TimingLab({ view, select }: { view: Timing; select: (v: Timing) => void }) {
  const { runs, message } = pickRepeat(view)
  const { good, text } = describeTiming(view)
  const end = scaleOf(view)
  const at = (v: number) => `${(100 * v) / end}%`
  return (
    <Lab
      title="申し込むボタンを押してから、テストが確認するまで"
      icon={MousePointerClick}
      badge="実行記録"
      options={
        <>
          <Choice label="予約を確認する時期" options={ways} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice
            label="サーバーの処理を遅らせる時間"
            options={speeds}
            value={view.speed}
            onChange={(speed) => select({ ...view, speed })}
          />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <p className="check-key">
        <i />
        ボタンを押してから予約を保存するまで
        <b />
        テストが確認した時刻
        <small>
          0〜{ms(end)}ミリ秒
        </small>
      </p>
      <ol className="check-runs" aria-label="10回の実行結果">
        {runs.map((r, i) => (
          <li key={i} className={r.passed ? undefined : 'unfit'}>
            <span>{i + 1}回目</span>
            <div aria-hidden>
              <i style={{ width: at(r.saved) }} />
              <b style={{ left: at(r.checked) }} />
            </div>
            <small>
              保存 {ms(r.saved)}ミリ秒、確認 {ms(r.checked)}ミリ秒
            </small>
            <strong>{r.passed ? '成功' : '失敗'}</strong>
          </li>
        ))}
      </ol>
      {message && (
        <>
          <h3>失敗したときのメッセージ</h3>
          <pre className="dark run-output" tabIndex={0}>
            {message}
          </pre>
        </>
      )}
    </Lab>
  )
}
