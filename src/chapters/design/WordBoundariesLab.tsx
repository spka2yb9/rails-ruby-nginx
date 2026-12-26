import { Bell, CalendarSync, Files, MessageCircleQuestionMark, Split } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { Verdicts } from '../waiting/parts'
import {
  accidents,
  applications,
  describeCount,
  describePlan,
  describeScope,
  describeShare,
  describeStyle,
  groupsOf,
  mishaps,
  noteFiles,
  orderOf,
  plans,
  runShare,
  runTransfer,
  scopes,
  shares,
  speakers,
  styles,
  transactionsOf,
  tryScope,
  type Accident,
  type Mishap,
  type Plan,
  type Scope,
  type Share,
  type Speaker,
  type Style,
} from '../../labs/design/wordBoundaries'
import './wordBoundaries.css'

/** 一緒に保存するデータや処理を、枠で囲んで並べる。order を付けると、左から順に実行する矢印を加える。 */
function Bounds({ title, groups, order }: { title: string; groups: { parts: string[]; outside?: boolean }[]; order?: boolean }) {
  return (
    <figure className="bounds">
      <figcaption>{title}</figcaption>
      <ol className={order ? 'order' : undefined}>
        {groups.map(({ parts, outside }) => (
          <li key={parts[0]} className={outside ? 'outside' : undefined}>
            <div>
              {parts.map((p) => (
                <span key={p}>{p}</span>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </figure>
  )
}
const boxes = (list: string[][]) => list.map((parts) => ({ parts }))

export function WordLab({ who, select }: { who: Speaker; select: (v: Speaker) => void }) {
  return (
    <Lab
      title="同じ11件の申し込みを数える"
      icon={MessageCircleQuestionMark}
      badge="実行記録"
      options={<Choice label="数える人" options={speakers} value={who} onChange={select} />}
      result={describeCount(who)}
    >
      <table className="head-count" aria-label="親子の星空教室の申し込み">
        <thead>
          <tr>
            {['予約番号', '名前', '予約', '教材費', '数える'].map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {applications(who).map((r) => (
            <tr key={r.id} className={r.counted ? 'on' : undefined}>
              <td>{r.id}</td>
              <td>{r.name}</td>
              <td>{r.booking}</td>
              <td>{r.payment}</td>
              <td>{r.counted ? '数える' : '―'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}

export function ScopeLab({ way, select }: { way: Scope; select: (v: Scope) => void }) {
  const rows = tryScope(way)
  return (
    <Lab
      title="同じ3つの操作を試す"
      icon={Split}
      badge="実行記録"
      options={<Choice label="保存のしかた" options={scopes} value={way} onChange={select} />}
      tone={rows.every((r) => r.fit) ? 'good' : 'bad'}
      result={describeScope(way)}
    >
      <Bounds title="一緒に確認して保存するデータ" groups={boxes(groupsOf[way])} />
      <Verdicts
        label="3つの操作の結果"
        columns={['操作', '結果']}
        rows={rows.map(({ name, outcome, fit }) => ({ fit, cells: [name, outcome] }))}
      />
    </Lab>
  )
}

export function ShareLab({ way, trouble, select }: { way: Share; trouble: Mishap; select: (way: Share, trouble: Mishap) => void }) {
  const rows = runShare(way, trouble)
  return (
    <Lab
      title="予約が確定した後の3つの処理"
      icon={Bell}
      badge="実行記録"
      options={
        <>
          <Choice label="3つの処理の呼び出し方" options={shares} value={way} onChange={(v) => select(v, trouble)} />
          <Choice label="起きたこと" options={mishaps} value={trouble} onChange={(v) => select(way, v)} />
        </>
      }
      tone={rows.at(-1)!.fit && !rows.some((r) => r.booking === '仮予約') ? 'good' : 'bad'}
      result={describeShare(way, trouble)}
    >
      <Bounds title="1つのトランザクションで保存するもの" groups={boxes(transactionsOf[way])} order />
      <Verdicts
        label="予約と3つの処理の状態"
        columns={['いつ', '予約', '領収書', '来場の記録', '確認メール']}
        rows={rows.map(({ when, booking, parts, fit }) => ({ fit, cells: [when, booking, ...parts] }))}
      />
    </Lab>
  )
}

export function TransferLab({ plan, accident, select }: { plan: Plan; accident: Accident; select: (plan: Plan, accident: Accident) => void }) {
  const rows = runTransfer(plan, accident)
  return (
    <Lab
      title="森さんの予約を別の観測会に振り替える"
      icon={CalendarSync}
      badge="実行記録"
      options={
        <>
          <Choice label="進め方" options={plans} value={plan} onChange={(v) => select(v, accident)} />
          <Choice label="起きたこと" options={accidents} value={accident} onChange={(v) => select(plan, v)} />
        </>
      }
      tone={rows.at(-1)!.fit ? 'good' : 'bad'}
      result={describePlan(plan, accident)}
    >
      <Bounds title="処理の順番。枠は1つのトランザクションで、点線はミナト決済への請求です" groups={orderOf[plan]} order />
      <Verdicts
        label="2つの席と資料代の状態"
        columns={['いつ', '太陽の観察会', '天体観測会', '資料代', '進み具合']}
        rows={rows.map(({ when, from, to, fee, step, fit }) => ({ fit, cells: [when, from, to, fee, step] }))}
      />
    </Lab>
  )
}

export function StyleLab({ style, select }: { style: Style; select: (v: Style) => void }) {
  return (
    <Lab
      title="持ち物のお知らせに「表示の終了日」を足す"
      icon={Files}
      badge="実行記録"
      options={<Choice label="書き方" options={styles} value={style} onChange={select} />}
      result={describeStyle(style)}
    >
      <div className="note-files">
        <Rows
          label="画面のファイルと、終了日を足したときの変更"
          columns={['ファイル', '最初の行数', '変更']}
          rows={noteFiles(style).map(({ file, lines, added, removed }) => [
            file.replace(/^app\//, '').replace(/\/\d{14}_/, '/…_'),
            lines ? `${lines}行` : '―',
            added || removed ? `+${added} −${removed}` : '―',
          ])}
        />
      </div>
    </Lab>
  )
}
