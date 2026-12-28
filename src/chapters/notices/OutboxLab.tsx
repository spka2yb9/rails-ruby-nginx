import { useState } from 'react'
import { Clock3, Database, OctagonPause, TableProperties } from 'lucide-react'
import { Execute, Rows, Workshop } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import { useRunner } from '../../labs/useRunner'
import {
  cutOptions,
  cutResult,
  cutSteps,
  eventOptions,
  haltOptions,
  haltResult,
  haltStops,
  pickCut,
  pickStore,
  pickTiming,
  searchSetup,
  searchTables,
  searches,
  storeOptions,
  storeResult,
  timingBeats,
  timingResult,
  versionOptions,
  wayOptions,
  whenOptions,
  type Cut,
  type Halt,
  type Happening,
  type Store,
  type Version,
  type Way,
  type When,
} from '../../labs/notices/outbox'
import { Trail } from './parts'

export interface TimingView {
  version: Version
  event: Happening
}
export function TimingLab({ view, select }: { view: TimingView; select: (v: TimingView) => void }) {
  const seen = pickTiming(view.version, view.event)
  const result = timingResult(view.version, view.event)
  return (
    <Lab
      title="ジョブをエンキューするタイミングを変える"
      icon={Clock3}
      badge="実行記録"
      options={
        <>
          <Choice label="perform_later を書く位置" options={versionOptions} value={view.version} onChange={(version) => select({ ...view, version })} />
          <Choice label="試す状況" options={eventOptions} value={view.event} onChange={(event) => select({ ...view, event })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Journey
        id={view.version + view.event}
        names={['予約の受付処理', 'キュー', 'ワーカー']}
        beats={timingBeats(view.version, view.event)}
        start={
          view.event === 'rollback'
            ? '名簿のインポートを始めます。1行でも誤りがあれば、全員の予約をロールバックします。'
            : '伊藤さんの申し込みを受け付けます。'
        }
      >
        {(_, end) => (
          <Rows
            label="残ったデータ"
            columns={['予約テーブル', 'エンキューしたジョブ', '受け付けたメール']}
            rows={end ? [[`${seen.reservations}件`, `${seen.queued}件`, `${seen.mails}通`]] : []}
            empty="最後まで進めると、残ったデータを表示します"
          />
        )}
      </Journey>
    </Lab>
  )
}

export interface CutView {
  when: When
  cut: Cut
}
export function CutLab({ view, select }: { view: CutView; select: (v: CutView) => void }) {
  const seen = pickCut(view.when, view.cut)
  const result = cutResult(view.when, view.cut)
  return (
    <Lab
      title="処理の途中でプロセスを終了する"
      icon={OctagonPause}
      badge="実行記録"
      options={
        <>
          <Choice label="エンキューのタイミング" options={whenOptions} value={view.when} onChange={(when) => select({ ...view, when })} />
          <Choice label="プロセスが終了した位置" options={cutOptions} value={view.cut} onChange={(cut) => select({ ...view, cut })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <CutSteps steps={cutSteps(view.when, view.cut)} />
      <Rows
        label="プロセスが終了した後のデータ"
        columns={['予約テーブル', '終了したときに残っていたジョブ', 'ワーカーを再起動した後のメール']}
        rows={[[`${seen.reservations}件`, `${seen.left}件`, `${seen.mails}通`]]}
      />
    </Lab>
  )
}

function CutSteps({ steps }: { steps: ReturnType<typeof cutSteps> }) {
  return (
    <ol className="cut-steps">
      {steps.map((s) => (
        <li key={s.name} className={(s.done ? 'done' : 'later') + (s.cut ? ' cut' : '')}>
          {s.name}
          <small>{s.done ? '完了' : s.cut ? 'この直前で終了' : '未実行'}</small>
        </li>
      ))}
    </ol>
  )
}

export interface StoreView {
  store: Store
  cut: Cut
}
export function StoreLab({ view, select }: { view: StoreView; select: (v: StoreView) => void }) {
  const seen = pickStore(view.store, view.cut)
  const result = storeResult(view.store, view.cut)
  return (
    <Lab
      title="ジョブの保存先を変え、同じ位置で終了する"
      icon={Database}
      badge="実行記録"
      options={
        <>
          <Choice label="ジョブの保存先" options={storeOptions} value={view.store} onChange={(store) => select({ ...view, store })} />
          <Choice label="プロセスが終了した位置" options={cutOptions} value={view.cut} onChange={(cut) => select({ ...view, cut })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <CutSteps steps={cutSteps(view.store === 'mysql' ? 'mysql' : 'deferred', view.cut)} />
      <Rows
        label="保存先ごとの、プロセスが終了した後のデータ"
        columns={['予約テーブル', '実行を待つジョブ', '失敗したジョブ', 'ワーカーを再起動した後のメール']}
        rows={[[`${seen.reservations}件`, `${seen.left}件`, `${seen.failed}件`, `${seen.mails}通`]]}
      />
    </Lab>
  )
}

export interface HaltView {
  way: Way
  halt: Halt
}
export function HaltLab({ view, select }: { view: HaltView; select: (v: HaltView) => void }) {
  const result = haltResult(view.way, view.halt)
  return (
    <Lab
      title="メッセージを保存し、途中でプロセスを終了する"
      icon={TableProperties}
      badge="実行記録"
      options={
        <>
          <Choice label="送信と記録の順番" options={wayOptions} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="試す状況" options={haltOptions} value={view.halt} onChange={(halt) => select({ ...view, halt })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Trail label="予約とメッセージの記録" stops={haltStops(view.way, view.halt)} />
    </Lab>
  )
}

export function SearchLab({ code, change }: { code: string; change: (code: string) => void }) {
  const runner = useRunner()
  // 実行した後にSQLを変更したら、前の結果は表示しない。
  const [ran, setRan] = useState<string>()
  const result = ran === code ? runner.result : undefined
  const step = result?.steps?.[0]
  const table = step?.tables.at(-1)
  const error = step?.error ?? result?.error
  return (
    <Workshop
      label="通知漏れをSQLで検索する"
      mode="ブラウザで実行"
      left={
        <>
          <div className="row choices">
            {searches.map((s) => (
              <button key={s.value} aria-pressed={code === s.sql} onClick={() => change(s.sql)}>
                {s.label}
              </button>
            ))}
          </div>
          <label className="field">
            SQLを編集
            <textarea
              aria-label="通知漏れを検索するSQL"
              className="inline-code"
              value={code}
              spellCheck={false}
              maxLength={2500}
              rows={8}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <Execute
            runner={runner}
            label="SQLを実行"
            execute={() => {
              setRan(code)
              runner.run({ lang: 'SQL', setup: searchSetup, steps: [code] })
            }}
          />
        </>
      }
      right={
        <div aria-live="polite">
          <h3>SQLの結果</h3>
          {error ? (
            <p className="bad">{error}</p>
          ) : table ? (
            <Rows label="SQLの結果" columns={table.columns} rows={table.values} />
          ) : (
            <p>{step ? '条件に合う行はありません。' : (result?.text ?? 'SQLを選び、「SQLを実行」を押してください。')}</p>
          )}
        </div>
      }
    >
      <div className="held-pair">
        {Object.entries(searchTables).map(([name, t]) => (
          <div key={name} className="search-table">
            <h3>{name}</h3>
            <Rows label={name} columns={t.columns} rows={t.rows} />
          </div>
        ))}
      </div>
    </Workshop>
  )
}
