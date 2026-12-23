import { Columns3, Database, Hourglass, ListChecks, Rows3 } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Console, Journey, Lab } from '../../components/Lab'
import { StepNav, useStep } from '../../components/Steps'
import { Rows } from '../../components/Workshop'
import {
  cellResult,
  cellRows,
  checks,
  lockBeats,
  lockWays,
  phaseResult,
  phaseRows,
  phases,
  pickCell,
  pickLock,
  pickWay,
  plans,
  tables,
  versions,
  wayBeats,
  wayRows,
  ways,
  works,
  type LockWay,
  type Phase,
  type Plan,
  type TableShape,
  type Version,
  type Way,
} from '../../labs/rollout/columns'

export function CheckLab() {
  return (
    <Lab title="変更前のテーブルを調べる" icon={Database} badge="実行記録">
      <Console prompt="mysql>" commands={checks} label="調査用のMySQLのターミナル" />
    </Lab>
  )
}

export interface MatchView {
  version: Version
  table: TableShape
}
export function MatchLab({ view, select }: { view: MatchView; select: (v: MatchView) => void }) {
  const sql = pickCell(view.version, view.table).running.borrow.sql
  return (
    <Lab
      title="動いているバージョンとカラムを組み合わせる"
      icon={Columns3}
      badge="実行記録"
      options={
        <>
          <Choice label="動いているバージョン" options={versions} value={view.version} onChange={(version) => select({ ...view, version })} />
          <Choice label="変更後のテーブルのカラム" options={tables} value={view.table} onChange={(table) => select({ ...view, table })} />
        </>
      }
      tone={works(view.version, view.table) ? 'good' : 'bad'}
      result={cellResult(view.version, view.table)}
    >
      <div className="sent-sql">
        <span>双眼鏡を借りる申し込みで発行したSQL</span>
        <code>{sql}</code>
      </div>
      <Rows label="操作の結果" columns={['操作', '結果']} rows={cellRows(view.version, view.table)} />
      <div className="scroll">
        <table className="match-table" aria-label="バージョンとカラムの組み合わせの一覧">
          <thead>
            <tr>
              <th>バージョン</th>
              {tables.map((t) => (
                <th key={t.value}>{t.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {versions.map((v) => (
              <tr key={v.value}>
                <td>{v.label}</td>
                {tables.map((t) => {
                  const ok = works(v.value, t.value)
                  return (
                    <td
                      key={t.value}
                      className={ok ? 'fits' : 'breaks'}
                      aria-current={v.value === view.version && t.value === view.table ? 'true' : undefined}
                    >
                      {ok ? '動く' : 'エラー'}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}

const tracks: [string, (p: Phase) => boolean][] = [
  ['note カラム', (p) => p.table !== 'item'],
  ['loan_item カラム', (p) => p.table !== 'note'],
  ...(['v3', 'v4', 'v5', 'v6'] as const).map((v): [string, (p: Phase) => boolean] => [v, (p) => p.running.includes(v)]),
]
export function PhaseLab({ plan, select }: { plan: Plan; select: (v: Plan) => void }) {
  const list = phases[plan]
  const [at, move] = useStep(plan, list.length - 1)
  const phase = list[at]
  const { ok, text } = phaseResult(phase)
  const shownTracks = tracks.filter(([, on]) => list.some(on))
  const newest = phase.running.at(-1)
  const columns = ['バージョン', '新しい申し込み', 'v3が保存した予約の貸し出し', `${newest}が保存した予約の貸し出し`]
  // v3だけが動いている段階では、3列目と4列目が同じ内容になる。
  const width = newest === 'v3' ? 3 : 4
  return (
    <Lab
      title="カラムの置き換えを複数のデプロイに分ける"
      icon={Rows3}
      badge="実行記録"
      options={<Choice label="進め方" options={plans} value={plan} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <StepNav at={at} last={list.length - 1} move={move} />
      <div className="scroll">
        <table className="phase-table" aria-label="段階ごとのカラムと、動いているバージョン">
          <thead>
            <tr>
              <th>段階</th>
              {list.map((p, i) => (
                <th key={p.name} aria-current={i === at ? 'step' : undefined}>
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shownTracks.map(([name, on]) => (
              <tr key={name}>
                <td>{name}</td>
                {list.map((p, i) => (
                  <td key={p.name} aria-current={i === at ? 'step' : undefined}>
                    {on(p) && <i className={(name.endsWith('カラム') ? 'column' : 'release') + (i <= at ? '' : ' later')} />}
                    <span className="visually-hidden">{on(p) ? 'ある' : 'ない'}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Rows
        label="この段階で動いているバージョン"
        columns={columns.slice(0, width)}
        rows={phaseRows(phase).map((row) => row.slice(0, width))}
      />
    </Lab>
  )
}

export function FillLab({ way, select }: { way: Way; select: (v: Way) => void }) {
  const w = pickWay(way)
  return (
    <Lab
      title="受付を続けながら既存の予約を更新する"
      icon={ListChecks}
      badge="実行記録"
      options={<Choice label="更新方法" options={ways} value={way} onChange={select} />}
      tone={way === 'batches' ? 'good' : 'bad'}
      result={
        {
          once: '双眼鏡と関係のない森さんの更新が、バックフィルのコミットを待ちました。',
          batches: `途中で中断しても、残りから再開できました。変換できない${Object.values(w.others ?? {}).reduce((a, b) => a + b, 0)}件は NULL のままです。`,
          read: '貸し出しを取り消した青木さんが、借りる人に戻りました。',
        }[way]
      }
    >
      <Journey id={way} names={['バックフィル', '予約の画面']} beats={wayBeats(way)} start="v4がすべてのサーバーで動いています。予約は2万件あります。">
        {(at) =>
          way === 'read' ? (
            <Rows label="青木さんの予約" columns={['note', 'loan_item']} rows={wayRows(way, at)} />
          ) : (
            <Rows
              label="更新の進捗"
              columns={['コミットした件数', '1回の更新でロックした行数', '森さんの更新']}
              rows={wayRows(way, at)}
            />
          )
        }
      </Journey>
    </Lab>
  )
}

export function QueueLab({ way, select }: { way: LockWay; select: (v: LockWay) => void }) {
  return (
    <Lab
      title="ALTER TABLE と後から届いたリクエスト"
      icon={Hourglass}
      badge="実行記録"
      options={<Choice label="条件" options={lockWays} value={way} onChange={select} />}
      tone={way === 'wait' ? 'bad' : 'good'}
      result={
        {
          free: 'テーブルの変更はすぐに終わり、リクエストも処理されました。',
          wait: '集計が終わるまで、募集ページも申し込みも待たされました。',
          limit: `テーブルの変更を中止しました。loan_item は${pickLock('limit').column ? '追加されています' : '追加されていません'}。`,
        }[way]
      }
    >
      <Journey
        id={way}
        names={['主催者の集計', 'マイグレーション', '予約の画面']}
        beats={lockBeats(way)}
        start="v3が動いている間に loan_item を追加します。"
      />
    </Lab>
  )
}
