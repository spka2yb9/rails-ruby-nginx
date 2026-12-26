import { ArrowRight, FileText, Settings, Server, Play, TriangleAlert } from 'lucide-react'
import type { ServiceAction, ServiceState, Suggestion } from '../labs/serviceGuide'

export function ServiceMonitor({ state }: { state: ServiceState }) {
  const { file, loaded, status, pid, previous, restarts } = state
  const pending = file.cwd !== loaded.cwd || file.retry !== loaded.retry
  return (
    <div className="service-monitor">
      <section>
        <h3>
          <FileText size={17} />
          保存したファイル
        </h3>
        <code>
          WorkingDirectory=
          <wbr />
          <span className={file.cwd !== loaded.cwd ? 'changed' : ''}>{file.cwd}</span>
        </code>
        <code>
          Restart=<span className={file.retry !== loaded.retry ? 'changed' : ''}>{file.retry}</span>
        </code>
      </section>
      <ArrowRight size={17} aria-hidden />
      <section>
        <h3>
          <Settings size={17} />
          systemdが読み込んだ設定
        </h3>
        <code>
          WorkingDirectory=
          <wbr />
          {loaded.cwd}
        </code>
        <code>Restart={loaded.retry}</code>
        {pending && <small>ファイルの変更は未反映</small>}
      </section>
      <ArrowRight size={17} aria-hidden />
      <section className={'service-' + status}>
        <h3>
          <Server size={17} />
          Puma
        </h3>
        <code>
          {status}
          {pid ? '   PID ' + pid : ''}
        </code>
        <span>
          {status === 'failed'
            ? '起動または実行に失敗'
            : status === 'inactive'
              ? '停止中'
              : '稼働中　実行ユーザー deploy'}
        </span>
        {!!previous && !!restarts && (
          <small>
            前のPID {previous}　自動再起動 {restarts}回
          </small>
        )}
      </section>
    </div>
  )
}

export function ServiceChange({
  step,
  busy,
  change,
}: {
  step: Extract<Suggestion, { action: ServiceAction }>
  busy: boolean
  change: (action: ServiceAction) => void
}) {
  const failed = step.action === 'fail'
  return (
    <>
      <h3>
        {failed ? <TriangleAlert size={17} /> : <FileText size={17} />}
        {failed ? 'サービスの異常終了' : 'ユニットファイルの変更'}
      </h3>
      <p>{step.help}</p>
      {!failed && (
        <pre>
          {step.action === 'fix'
            ? '- WorkingDirectory=/srv/event\n+ WorkingDirectory=/srv/events'
            : '- Restart=no\n+ Restart=on-failure'}
        </pre>
      )}
      <button className="primary" disabled={busy} onClick={() => change(step.action)}>
        <Play size={15} />
        {step.label}
      </button>
    </>
  )
}
