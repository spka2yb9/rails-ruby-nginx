import { Cpu, Layers, RefreshCw, Workflow } from 'lucide-react'
import { Choice, Range } from '../../components/controls'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  counts,
  crashBeats,
  kinds,
  kindShapes,
  pickKind,
  pickQueue,
  pickSlow,
  processes,
  queueModes,
  queueShapes,
  reborn,
  size,
  tally,
  type Count,
  type Kind,
  type KindShape,
  type QueueMode,
  type QueueShape,
} from '../../labs/waiting/threads'
import { Spans } from './parts'

export function CrashLab() {
  return (
    <Lab
      title="ワーカーを1つ強制終了する"
      icon={RefreshCw}
      badge="実行記録"
      tone="good"
      result={`マスタープロセスが起動した ${reborn} も、続けてリクエストを処理しています。`}
    >
      <Journey
        id="crash"
        names={['app01のターミナル', 'マスタープロセスのログ', 'レスポンスを返したワーカー']}
        beats={crashBeats}
        start="Pumaを workers 2、threads 5 で起動しました。"
      >
        {(at) => (
          <Rows
            label="稼働中のプロセス"
            columns={['PID', '親プロセスのPID', 'コマンド']}
            rows={at ? crashBeats[at - 1].list : processes.before}
          />
        )}
      </Journey>
    </Lab>
  )
}

export interface QueueView {
  shape: QueueShape
  n: Count
  now: number
}
export function QueueLab({ view, select }: { view: QueueView; select: (v: QueueView) => void }) {
  const r = pickQueue(view.shape, view.n)
  const end = Math.ceil(r.last / 100) * 100
  const now = Math.min(view.now, end)
  const t = tally(r.rows, now)
  const [processes, threads] = size(view.shape)
  return (
    <Lab
      title="同時に届いたリクエストの処理"
      icon={Layers}
      badge="実行記録"
      options={
        <>
          <Choice
            label="プロセスの数 × スレッドの数"
            options={queueShapes}
            value={view.shape}
            onChange={(shape) => select({ ...view, shape })}
          />
          <Choice
            label="同時に送るリクエスト"
            options={counts}
            value={view.n}
            onChange={(n) => select({ ...view, n })}
          />
          <Range
            label="見る時刻"
            min={0}
            max={end}
            step={50}
            value={now}
            onChange={(v) => select({ ...view, now: v })}
            format={(v) => v.toLocaleString('ja-JP') + 'ミリ秒'}
          />
        </>
      }
      tone={r.longest > 300 ? 'bad' : 'good'}
      result={`最後のレスポンスが返るまで${r.last.toLocaleString('ja-JP')}ミリ秒かかりました。最も長く待ったリクエストは、処理が始まるまで${r.longest.toLocaleString('ja-JP')}ミリ秒待ちました。`}
    >
      <Bars
        label={`${now.toLocaleString('ja-JP')}ミリ秒の時点のリクエスト`}
        unit="件"
        max={Number(view.n)}
        rows={[
          { label: '処理中', parts: [{ name: '処理中', value: t.running, tone: 0 }] },
          { label: 'スレッドの空き待ち', parts: [{ name: 'スレッドの空き待ち', value: t.waiting, tone: 4 }] },
          { label: '完了', parts: [{ name: '完了', value: t.done, tone: 1 }] },
        ]}
      />
      <Spans label={`スレッド${processes * threads}本の処理`} rows={r.lanes} end={end} now={now} brief />
      {processes > 1 && (
        <p>リクエストの振り分け　{r.share.map((n, i) => `プロセス${i + 1}が${n}件`).join('、')}</p>
      )}
    </Lab>
  )
}

export interface KindView {
  kind: Kind
  shape: KindShape
}
export function KindLab({ view, select }: { view: KindView; select: (v: KindView) => void }) {
  const r = pickKind(view.shape, view.kind)
  const all = kindShapes.map((s) => ({ ...s, total: pickKind(s.value, view.kind).total }))
  const end = Math.ceil(Math.max(...all.map((s) => s.total)) / 100) * 100
  return (
    <Lab
      title="4件の処理にかかる時間"
      icon={Cpu}
      badge="実行記録"
      options={
        <>
          <Choice
            label="1件の処理（0.3秒）"
            options={kinds}
            value={view.kind}
            onChange={(kind) => select({ ...view, kind })}
          />
          <Choice
            label="プロセスの数 × スレッドの数"
            options={kindShapes}
            value={view.shape}
            onChange={(shape) => select({ ...view, shape })}
          />
        </>
      }
      result={`4件が終わるまで${r.total.toLocaleString('ja-JP')}ミリ秒かかりました。`}
    >
      <Spans label="4件の開始と終了" rows={r.rows} end={end} />
      <Bars
        label="4件が終わるまで"
        unit="ミリ秒"
        rows={all.map((s) => ({
          label: s.label,
          parts: [{ name: '全体', value: s.total, tone: s.value === view.shape ? 0 : 3 }],
        }))}
      />
    </Lab>
  )
}

export function ReceiveLab({ mode, select }: { mode: QueueMode; select: (v: QueueMode) => void }) {
  const r = pickSlow(mode)
  return (
    <Lab
      title="送信に時間がかかるリクエスト"
      icon={Workflow}
      badge="実行記録"
      options={
        <Choice
          label="リクエストの残りが届くのを待つ場所"
          options={queueModes}
          value={mode}
          onChange={select}
        />
      }
      tone={mode === 'true' ? 'good' : 'bad'}
      result={`募集ページを開いた人は、${r.wait.toLocaleString('ja-JP')}ミリ秒待ちました。`}
    >
      <Spans label="スレッドが1本のPumaに、2人がリクエストを送る" rows={r.rows} end={1600} />
    </Lab>
  )
}
