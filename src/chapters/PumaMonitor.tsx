import { ArrowRight, CircleOff, Play, Server } from 'lucide-react'
import { launch, type PumaStatus, type Connection } from '../labs/pumaGuide'

export function Connections({ history, repeat }: { history: Connection[]; repeat: (line: string) => void }) {
  if (history.length < 2) return null
  return (
    <div className="puma-history">
      <table aria-label="直近5回の接続の結果">
        <thead>
          <tr>
            <th>ターミナルAのPuma</th>
            <th>接続先</th>
            <th>ページ</th>
            <th>結果</th>
            <th>コマンド</th>
          </tr>
        </thead>
        <tbody>
          {history.map(({ port, event, pid, status }, i) => (
            <tr key={i}>
              <td>{pid ? 'PID ' + pid : '停止中'}</td>
              <td>
                <code>127.0.0.1:{port}</code>
              </td>
              <td>
                <code>/events/{event}</code>
              </td>
              <td>{status ? 'HTTP ' + status : '接続失敗'}</td>
              <td>
                <button onClick={() => repeat('curl -i http://127.0.0.1:' + port + '/events/' + event)}>
                  入力欄にコピー
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PumaMonitor({ state, busy, start }: { state: PumaStatus; busy: boolean; start: () => void }) {
  const { pid, log, request } = state
  const failed = !!request && !request.status
  return (
    <div className="puma-monitor">
      <div className="puma-launch">
        <div className="bar">
          <h3>
            <Server size={17} />
            ターミナルA　Puma
          </h3>
          {pid ? (
            <span>稼働中　PID {pid}</span>
          ) : (
            <button disabled={busy} onClick={start}>
              <Play size={14} />
              Pumaを起動
            </button>
          )}
        </div>
        <pre>{'$ ' + launch}</pre>
        {log && <pre>{log}</pre>}
        {!pid && (
          <small>
            {log
              ? 'Pumaは終了しました。もう一度起動できます。'
              : 'まだ起動していません。先にターミナルBで接続を試せます。'}
          </small>
        )}
      </div>
      <div className="puma-path" role="group" aria-label="直前のリクエストの接続先と結果">
        <h3>{request ? '直前のリクエストの結果' : 'web01 の中での接続'}</h3>
        <div className={'endpoint' + (failed ? ' missed' : '')}>
          <div>
            <small>ターミナルB</small>
            <code>{request ? '/events/' + request.event : 'curl'}</code>
          </div>
          <ArrowRight size={17} aria-hidden />
          <div>
            <small>接続先</small>
            <code>127.0.0.1:{request?.port ?? 9292}</code>
          </div>
          {failed ? <CircleOff size={17} aria-hidden /> : <ArrowRight size={17} aria-hidden />}
          <div>
            <small>{request?.status ? 'Rails' : failed ? '接続' : 'Puma'}</small>
            <span>
              {request?.status ? 'HTTP ' + request.status : failed ? '失敗' : pid ? '待ち受け中' : '停止中'}
            </span>
          </div>
        </div>
        <small>
          {failed
            ? '接続に失敗したので、HTTPのレスポンスはありません。'
            : request?.status === 404
              ? 'イベント8が見つからず、Railsが404を返しました。'
              : request?.status === 200
                ? 'Railsがイベント7の名前を返しました。'
                : 'ターミナルAとBは、どちらも web01 に接続しています。'}
        </small>
      </div>
    </div>
  )
}
