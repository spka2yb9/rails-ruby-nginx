import { ArrowRight, ChevronLeft, FileClock, FileText, Play, RotateCcw, Server } from 'lucide-react'
import { assetPath, folders, stages } from '../labs/release'
import records from '../../examples/release_records.json'

export function ReleaseLab({ step, open }: { step: number; open: (step: number) => void }) {
  const s = folders(step)
  const stage = stages[step]
  const end = step === stages.length - 1
  return (
    <section className="surface release-lab" aria-label="初回のデプロイの実行記録">
      <div className="bar panel-head">
        <h2 className="panel-title">
          <FileClock />
          初回のデプロイを1段階ずつ確認する
        </h2>
        <span className="badge record">実行記録と操作の再現</span>
      </div>
      <div className="release-map">
        <section>
          <h3>
            <FileText size={16} />
            デプロイ先　/srv/events
          </h3>
          <code>
            {s.release ? 'releases/' + records.firstDir : s.created ? 'releases/　空' : 'releases/　未作成'}
          </code>
          <code>
            {s.release ? 'log → /srv/events/shared/log' : s.created ? 'shared/log/' : 'shared/　未作成'}
          </code>
          <span>
            {s.prepared ? 'テーブルとCSSを準備済み' : s.release ? 'v1のファイルを配置済み' : 'アプリは未配置'}
          </span>
        </section>
        <ArrowRight size={17} aria-hidden />
        <section className={s.published ? 'ready' : ''}>
          <h3>current のリンク先</h3>
          <code>{s.published ? 'v1' : 'まだありません'}</code>
          <span>{s.published ? 'NginxがCSSを返せる' : '切り替え前'}</span>
        </section>
        <ArrowRight size={17} aria-hidden />
        <section className={s.running ? 'ready' : step === 6 ? 'attention' : ''}>
          <h3>
            <Server size={16} />
            Puma　{s.running ? '稼働中' : '停止中'}
          </h3>
          <code>{s.workingDirectory}</code>
          <span>
            {s.checked
              ? 'HTTP 200　v1'
              : s.running
                ? 'レスポンスは未確認'
                : step === 6
                  ? '起動に失敗'
                  : '作業ディレクトリ'}
          </span>
        </section>
      </div>
      <div className="release-replay">
        <div className="release-caption">
          <span>
            {step + 1} / {stages.length}
          </span>
          <h3>{stage.title}</h3>
          <p role="status">{stage.note}</p>
        </div>
        <div className="release-record">
          <span>{stage.place}</span>
          <pre>{stage.code}</pre>
        </div>
      </div>
      <div className="release-buttons">
        <button disabled={step === 0} onClick={() => open(step - 1)}>
          <ChevronLeft size={16} />
          1つ前に戻る
        </button>
        <div className="release-progress" aria-hidden>
          {stages.map(({ title }, n) => (
            <i key={title} className={n <= step ? 'done' : ''} />
          ))}
        </div>
        <button className="primary" onClick={() => open(end ? 0 : step + 1)}>
          {end ? <RotateCcw size={15} /> : <Play size={15} />}
          {stage.next}
        </button>
      </div>
      {s.published && (
        <details className="release-tree">
          <summary>current のリンク先にあるファイルを表示する</summary>
          <pre>
            {'current → releases/' +
              records.firstDir +
              '\n  ├─ REVISION　v1\n  ├─ Gemfile\n  ├─ config/puma.rb\n  ├─ public' +
              assetPath +
              '\n  └─ log → /srv/events/shared/log'}
          </pre>
        </details>
      )}
    </section>
  )
}
