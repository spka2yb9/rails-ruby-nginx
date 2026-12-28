import { Database, Hourglass, Network, Search, Unplug } from 'lucide-react'
import { Choice, Range } from '../../components/controls'
import { CodeBlock, extractRegion } from '../../components/code'
import { Bars, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  check,
  clues,
  connectionErrors,
  dbLimits,
  estimate,
  guesses,
  JOB,
  limits,
  manyStyles,
  pickMany,
  pickStyle,
  pools,
  samples,
  SPARE,
  statRow,
  styles,
  troubles,
  type Guess,
  type Limit,
  type ManyStyle,
  type Plan,
  type Pool,
  type Sample,
  type Style,
  type Trouble,
} from '../../labs/waiting/pool'
import { Logs, Spans } from './parts'
import app from '../../../examples/pool/config.ru?raw'

const n = (v: number) => v.toLocaleString('ja-JP')

export function LoanLab({ style, select }: { style: Style; select: (v: Style) => void }) {
  const r = pickStyle(style)
  return (
    <Lab
      title="コネクションを占有している時間"
      icon={Database}
      badge="実行記録"
      options={<Choice label="予約を保存する処理の書き方" options={styles} value={style} onChange={select} />}
      tone={r.held > 500 ? 'bad' : 'good'}
      result={`${n(r.total)}ミリ秒の処理のうち、コネクションを占有していたのは${n(r.held)}ミリ秒です。`}
    >
      <CodeBlock
        title="app/controllers/reservations_controller.rb"
        lang="rb"
        code={extractRegion(app, style)}
      />
      <Spans label="リクエスト1件の処理時間" rows={r.rows} end={800} />
    </Lab>
  )
}

export interface ManyView {
  pool: Pool
  limit: Limit
  style: ManyStyle
}
export function ManyLab({ view, select }: { view: ManyView; select: (v: ManyView) => void }) {
  const r = pickMany(view.pool, view.limit, view.style)
  return (
    <Lab
      title="5人が続けて申し込む"
      icon={Hourglass}
      badge="実行記録"
      options={
        <>
          <Choice
            label="max_connections"
            options={pools}
            value={view.pool}
            onChange={(pool) => select({ ...view, pool })}
          />
          <Choice
            label="checkout_timeout"
            options={limits}
            value={view.limit}
            onChange={(limit) => select({ ...view, limit })}
          />
          <Choice
            label="予約を保存する処理の書き方"
            options={manyStyles}
            value={view.style}
            onChange={(style) => select({ ...view, style })}
          />
        </>
      }
      tone={r.waited ? 'bad' : 'good'}
      result={
        r.failed
          ? `${r.waited}人がコネクションを待ち、そのうち${r.failed}人は${view.limit}秒以内に取得できず、500エラーになりました。`
          : r.waited
            ? `${r.waited}人がコネクションを待ちました。待ち時間は最長で${n(r.longest)}ミリ秒でしたが、全員が予約できました。`
            : 'コネクションを待った人はいません。全員が予約できました。'
      }
    >
      <Spans label="スレッドが5本のワーカーに届いた5件" rows={r.rows} end={r.end} brief />
      <p className="spans-key">
        <i className="tone-4" />
        コネクション待ち
        <i className="tone-0" />
        占有
      </p>
      <Rows
        label="0.35秒の時点のコネクションプール"
        columns={['コネクションプール', '上限 size', '使用中 busy', '空き idle', '待ち waiting']}
        rows={[['0.35秒の時点', ...statRow(r.stat)]]}
      />
      {r.error && <Logs name="Railsのログ" lines={[{ text: r.error, on: true }]} />}
    </Lab>
  )
}

export interface ClueView {
  sample: Sample
  guess: Guess
}
export function ClueLab({ view, select }: { view: ClueView; select: (v: ClueView) => void }) {
  const c = clues(view.sample)
  const r = check(view.sample, view.guess)
  const lines = (list: string[]) => list.map((text) => ({ text, on: true }))
  return (
    <Lab
      title="遅い申し込みが待っていたもの"
      icon={Search}
      badge="実行記録"
      options={
        <>
          <Choice
            label="遅かった申し込み"
            options={samples}
            value={view.sample}
            onChange={(sample) => select({ ...view, sample })}
          />
          <Choice
            label="待っていたもの"
            options={guesses}
            value={view.guess}
            onChange={(guess) => select({ ...view, guess })}
          />
        </>
      }
      tone={r.fits ? 'good' : 'bad'}
      result={(r.fits ? 'ログの内容と一致します。' : 'ログの内容と一致しません。') + r.why}
    >
      <Logs name="ユーザーの待ち時間" lines={lines([`レスポンスが届くまで ${n(c.user)}ミリ秒`])} />
      <Logs name="Railsのログ" lines={lines([c.rails])} />
      <Logs name="待っている間のコネクションプール" lines={lines([c.stat])} />
      <Logs name="待っている間にMySQLで実行中だったSQL" lines={lines(c.list)} />
      <Logs name="ロックを待っているトランザクション" lines={lines(c.locks)} />
    </Lab>
  )
}

export function PlanLab({ plan, select }: { plan: Plan; select: (v: Plan) => void }) {
  const r = estimate(plan)
  const range = (
    label: string,
    key: 'hosts' | 'workers' | 'threads' | 'pool' | 'busy',
    max: number,
    unit: string,
    min = 1,
  ) => (
    <Range
      label={label}
      min={min}
      max={max}
      value={plan[key]}
      onChange={(v) => select({ ...plan, [key]: v })}
      format={(v) => v + unit}
    />
  )
  const waits = [
    r.forThread && `${r.forThread}件はPumaのスレッドの空きを待ちます。`,
    r.forPool && `${r.forPool}件はDBのコネクションを待ちます。`,
  ]
    .filter(Boolean)
    .join('')
  return (
    <Lab
      title="コネクションの合計と待つ場所を計算する"
      icon={Network}
      badge="シミュレーション"
      options={
        <>
          {range('アプリのサーバー', 'hosts', 6, '台')}
          {range('workers', 'workers', 4, '')}
          {range('threads', 'threads', 20, '本')}
          {range('max_connections', 'pool', 20, '本')}
          {range('同時に届くリクエスト', 'busy', 100, '件', 0)}
          <Choice
            label="MySQLの上限"
            options={dbLimits}
            value={plan.limit}
            onChange={(limit) => select({ ...plan, limit })}
          />
        </>
      }
      tone={r.over || waits ? 'bad' : 'good'}
      result={
        (r.over ? `コネクションは最大で${r.total}本になり、MySQLの上限の${plan.limit}本を超えます。` : '') +
        (waits || (r.over ? '' : 'すべてのリクエストが待たずにコネクションを使えます。'))
      }
    >
      <Bars
        label="同時に届いたリクエスト"
        unit="件"
        max={Math.max(plan.busy, 1)}
        rows={[
          {
            label: 'コネクションを使用中',
            parts: [{ name: 'コネクションを使用中', value: r.using, tone: 0 }],
          },
          { label: 'コネクション待ち', parts: [{ name: 'コネクション待ち', value: r.forPool, tone: 4 }] },
          {
            label: 'スレッドの空き待ち',
            parts: [{ name: 'スレッドの空き待ち', value: r.forThread, tone: 2 }],
          },
        ]}
      />
      <Rows
        label="MySQLに接続するコネクションの最大数"
        columns={['使う場所', '計算方法', '最大']}
        rows={[
          [
            'Webのワーカー',
            `${plan.hosts}台 × ${plan.workers}ワーカー × ${Math.min(plan.threads, plan.pool)}本`,
            r.web + '本',
          ],
          ['job01のSidekiq', `1プロセス × concurrency ${JOB}`, JOB + '本'],
          ['コンソール、マイグレーション、監視', '確保しておく分', SPARE + '本'],
          ['合計', `MySQLの上限は${plan.limit}本`, r.total + '本'],
        ]}
      />
      <p>
        どのリクエストも開始から終了までコネクションを1本占有すると仮定します。リクエストは各ワーカーに均等に振り分けられます。
      </p>
    </Lab>
  )
}

export function TroubleLab({ trouble, select }: { trouble: Trouble; select: (v: Trouble) => void }) {
  const log = trouble === 'cut_outside' ? null : connectionErrors[trouble]
  return (
    <Lab
      title="接続に失敗したときのRailsのログ"
      icon={Unplug}
      badge="実行記録"
      options={<Choice label="起きたこと" options={troubles} value={trouble} onChange={select} />}
      tone={log ? 'bad' : undefined}
      result={
        !log
          ? 'Event.count と Event.create! は接続し直して成功し、ほかの2つは例外になりました。'
          : trouble.endsWith('inside')
            ? 'トランザクションの途中なので、接続し直さずに例外を発生させました。'
            : `例外が発生するまでに${log.seconds}秒かかりました。`
      }
    >
      {log ? (
        <>
          <p>イベントの件数を取得する Event.count を実行しました。スタックトレースは省略しています。</p>
          <Logs name="Railsのログ" lines={log.log.map((text) => ({ text, on: text.startsWith('Caused by') }))} />
        </>
      ) : (
        <Rows
          label="接続が切れた後に実行した処理"
          columns={['実行した処理', '結果', 'コネクションの番号']}
          rows={connectionErrors.cut_outside.map((r) =>
            r.failed ? [r.code, r.failed, ''] : [r.code, '成功', `${r.before} → ${r.after}`],
          )}
        />
      )}
    </Lab>
  )
}
