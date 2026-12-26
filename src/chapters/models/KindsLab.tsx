import { Braces, GitCompare, MessageSquareText, MonitorPlay, Split as SplitIcon } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { SqlList } from '../lead/parts'
import { Verdicts } from '../waiting/parts'
import { PatchView } from '../windows/parts'
import { brief } from '../../labs/models/rows'
import { RowChanges } from './parts'
import {
  apps,
  describeChange,
  describeGuard,
  describeMessage,
  describeSplit,
  describeStorage,
  entries,
  guards,
  jobs,
  pickChange,
  pickGuard,
  pickMessage,
  pickSplit,
  pickStorage,
  splits,
  storages,
  tasks,
  views,
  ways,
  works,
  type App,
  type Entry,
  type Guard,
  type Job,
  type Split,
  type Storage,
  type Task,
  type View,
  type Way,
  type Work,
} from '../../labs/models/kinds'
import enumPatch from '../../../examples/event_kinds/changes/enum.patch?raw'
import stiPatch from '../../../examples/event_kinds/changes/sti.patch?raw'
import hasOnePatch from '../../../examples/event_kinds/changes/has_one.patch?raw'
import delegatedPatch from '../../../examples/event_kinds/changes/delegated.patch?raw'
import jsonPatch from '../../../examples/event_kinds/changes/json.patch?raw'

export interface GuardView {
  guard: Guard
  entry: Entry
}
export function GuardLab({ view, select }: { view: GuardView; select: (v: GuardView) => void }) {
  const run = pickGuard(view.guard, view.entry)
  const [text, tone] = describeGuard(view.guard, view.entry)
  return (
    <Lab
      title="オンライン開催を events に保存する"
      icon={MonitorPlay}
      badge="実行記録"
      options={
        <>
          <Choice label="必須の項目を確認する場所" options={guards} value={view.guard} onChange={(guard) => select({ ...view, guard })} />
          <Choice label="操作" options={entries} value={view.entry} onChange={(entry) => select({ ...view, entry })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="run-view">
        <CodeBlock title="実行したコード" lang="rb" code={run.code} />
        <RowChanges columns={run.columns} before={run.before} after={run.after} />
      </div>
    </Lab>
  )
}

export interface MessageView {
  way: Way
  work: Work
}
export function MessageLab({ view, select }: { view: MessageView; select: (v: MessageView) => void }) {
  const { texts, switched, link } = pickMessage(view.way)
  const [text, tone] = describeMessage(view.way, view.work)
  return (
    <Lab
      title="種類ごとに文章と処理を分ける"
      icon={MessageSquareText}
      badge="実行記録"
      options={
        <>
          <Choice label="分け方" options={ways} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="作業" options={works} value={view.work} onChange={(work) => select({ ...view, work })} />
        </>
      }
      tone={tone}
      result={text}
    >
      {view.work === 'add' ? (
        <Verdicts
          label="出前の星空教室の案内"
          columns={['表示する場所', '呼び出すコード', '案内']}
          rows={texts.map((t) => ({
            cells: [t.place, <code key="call">{t.call}</code>, t.error ? `${t.error.class}: ${t.error.message}` : (t.value ?? '（空欄）')],
            fit: !!t.value,
          }))}
        />
      ) : view.work === 'switch' ? (
        <div className="run-view">
          <CodeBlock title="実行したコード（photo は写真教室）" lang="rb" code={switched.code} />
          <RowChanges columns={switched.columns} before={switched.before} after={switched.after} />
        </div>
      ) : (
        <div className="run-view">
          <CodeBlock title="ビューに書いたコード（photo は写真教室）" lang="erb" code="<%= link_to photo.title, photo %>" />
          <Verdicts
            label="リンク先のパス"
            columns={['photo のクラス', '結果']}
            rows={[
              {
                cells: [
                  <code key="class">{view.way === 'case' ? 'Event' : 'VenueEvent'}</code>,
                  link.error ? `${link.error.class}: ${link.error.message}` : link.value,
                ],
                fit: !link.error,
              },
            ]}
          />
        </div>
      )}
    </Lab>
  )
}

export interface SplitView {
  split: Split
  task: Task
}
export function SplitLab({ view, select }: { view: SplitView; select: (v: SplitView) => void }) {
  const run = pickSplit(view.split, view.task)
  const [text, tone] = describeSplit(view.split, view.task)
  return (
    <Lab
      title="種類ごとのテーブルに保存する"
      icon={SplitIcon}
      badge="実行記録"
      options={
        <>
          <Choice label="分け方" options={splits} value={view.split} onChange={(split) => select({ ...view, split })} />
          <Choice label="操作" options={tasks} value={view.task} onChange={(task) => select({ ...view, task })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="run-view wide-rows">
        <CodeBlock title="実行したコード" lang="rb" code={run.code} />
        {run.value ? (
          <div className="list-run">
            <SqlList sql={run.sql.map(brief)} mark={/_details/} />
            <Verdicts
              label="表示された一覧"
              columns={['イベント', '参加方法']}
              rows={run.value.map((cells) => ({ cells, fit: true }))}
            />
          </div>
        ) : (
          <RowChanges side columns={run.columns} before={run.before} after={run.after} />
        )}
      </div>
    </Lab>
  )
}

export interface StorageView {
  storage: Storage
  job: Job
}
export function StorageLab({ view, select }: { view: StorageView; select: (v: StorageView) => void }) {
  const run = pickStorage(view.storage, view.job)
  const [text, tone] = describeStorage(view.storage, view.job)
  return (
    <Lab
      title="種類ごとの項目をJSONで保存する"
      icon={Braces}
      badge="実行記録"
      options={
        <>
          <Choice label="保存する場所" options={storages} value={view.storage} onChange={(storage) => select({ ...view, storage })} />
          <Choice label="操作" options={jobs} value={view.job} onChange={(job) => select({ ...view, job })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="run-view">
        <CodeBlock title="実行したコード" lang="rb" code={run.code} />
        {run.before && run.after && <RowChanges columns={run.columns} before={run.before} after={run.after} />}
        {run.class && (
          <dl className="facts">
            <div>
              <dt>読み取った値</dt>
              <dd>{run.class === 'String' ? run.value : '2027年9月30日'}</dd>
            </div>
            <div>
              <dt>値のクラス</dt>
              <dd>{run.class}</dd>
            </div>
            <div>
              <dt>比べた結果</dt>
              <dd>{run.error ? 'エラー' : String(run.answer)}</dd>
            </div>
          </dl>
        )}
        {run.sql && (
          <>
            <SqlList sql={[run.sql]} />
            <dl className="facts">
              <div>
                <dt>MySQLが読んだ行</dt>
                <dd>{run.read!.toLocaleString()}件</dd>
              </div>
              <div>
                <dt>見つかった録画</dt>
                <dd>{run.found}件</dd>
              </div>
            </dl>
          </>
        )}
      </div>
    </Lab>
  )
}

const patches: Record<App, string> = {
  enum: enumPatch,
  sti: stiPatch,
  has_one: hasOnePatch,
  delegated: delegatedPatch,
  json: jsonPatch,
}
const paths = Object.fromEntries([
  ...['event', 'both_event', 'both_detail'].map((name) => [`${name}.rb`, `app/models/${name}.rb`]),
  ...['3_allow_both_kind', '3_allow_both_type', '2_create_both_details', '2_allow_both_kind'].map((name) => [
    `db/${name}.rb`,
    `db/migrate/…_${name.slice(2)}.rb`,
  ]),
])
const outcomes = { refused: '拒否した', saved: '保存された', none: '起こらない' }

export interface ChangeView {
  app: App
  view: View
}
export function ChangeLab({ view, select }: { view: ChangeView; select: (v: ChangeView) => void }) {
  const run = pickChange(view.app)
  const [text, tone] = describeChange(view.app, view.view)
  return (
    <Lab
      title="会場とオンラインの同時開催を追加する"
      icon={GitCompare}
      badge="実行記録"
      options={
        <>
          <Choice label="保存の方法" options={apps} value={view.app} onChange={(app) => select({ ...view, app })} />
          <Choice label="見る内容" options={views} value={view.view} onChange={(v) => select({ ...view, view: v })} />
        </>
      }
      tone={tone}
      result={text}
    >
      {view.view === 'convert' ? (
        <div className="run-view wide-rows">
          <CodeBlock title="実行したコード（photo は写真教室）" lang="rb" code={run.convert.code} />
          <RowChanges side {...run.photo} />
          <p className="lab-note">写真教室に関する行だけを表示しています。</p>
        </div>
      ) : view.view === 'diff' ? (
        <div className="run-view">
          <PatchView patch={patches[view.app]} paths={paths} />
        </div>
      ) : (
        <Verdicts
          label="バリデーションを実行せずに保存した結果"
          columns={['SQLで保存しようとした値', '結果', '例外のクラス']}
          rows={run.wrong.map((w) => ({
            cells: [w.label, outcomes[w.state], typeof w.result === 'string' ? '' : <code key="error">{w.result.class.split('::')[1]}</code>],
            fit: w.state !== 'saved',
          }))}
        />
      )}
    </Lab>
  )
}
