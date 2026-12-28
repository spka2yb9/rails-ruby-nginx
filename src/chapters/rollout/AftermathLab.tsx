import { ArchiveRestore, GitCompare, Mail, PackageX, ServerCrash } from 'lucide-react'
import { Check, Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  choiceRows,
  failed,
  fixes,
  leftPoints,
  leftRows,
  letters,
  machines,
  parts,
  pointNotes,
  pointRows,
  points,
  readers,
  rolled,
  rolledText,
  times,
  type LeftPoint,
  type Part,
  type Point,
  type Reader,
  type Servers,
  type Times,
} from '../../labs/rollout/aftermath'

function Machines({ servers }: { servers: Servers }) {
  return (
    <ol className="fleet four" aria-label="4台のサーバー">
      {machines.map((name) => {
        const { current, running, answers } = servers[name]
        const mixed = running.some((v) => v !== current)
        return (
          <li key={name} className={mixed ? 'mixed' : ''}>
            <b>{name}</b>
            <span>
              current　<strong>{current}</strong>
            </span>
            <span>{answers ? 'Pumaのワーカー' : 'Sidekiq'}</span>
            <div>
              {/* 記録は起動した順なので、入れ替え中のワーカー（番号0）が後ろにある。第68・69章と同じ番号順に戻す。 */}
              {[...running].reverse().map((v, i) => (
                <em key={i} className={v ?? 'down'}>
                  {v ?? '起動失敗'}
                </em>
              ))}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function PointLab({ point, select }: { point: Point; select: (v: Point) => void }) {
  const { ok, text } = pointNotes[point]
  return (
    <Lab
      title="失敗した直後の4台のサーバー"
      icon={ServerCrash}
      badge="実行記録"
      options={<Choice label="失敗したタイミング" options={points} value={point} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Machines servers={failed(point).servers} />
      <Rows label="失敗した直後に残ったもの" columns={['確認した項目', '結果']} rows={pointRows(point)} />
    </Lab>
  )
}

export function RollbackLab({ count, select }: { count: Times; select: (v: Times) => void }) {
  const { servers, releases } = rolled(count)
  return (
    <Lab
      title="deploy:rollback を実行する"
      icon={ArchiveRestore}
      badge="実行記録"
      options={<Choice label="実行した回数" options={times} value={count} onChange={select} />}
      tone={count === '0' ? undefined : count === '1' ? 'good' : 'bad'}
      result={rolledText[count]}
    >
      <Machines servers={servers} />
      <Rows
        label="app01のリリース"
        columns={['app01のリリース', 'ディレクトリ', 'current']}
        rows={['v6', 'v7', 'v8'].map((v) => [
          v,
          releases.includes(v) ? '残っている' : '削除された',
          servers.app01.current === v ? 'リンク先' : '',
        ])}
      />
    </Lab>
  )
}

export function LeftLab({ point, select }: { point: LeftPoint; select: (v: LeftPoint) => void }) {
  const rows = leftRows(point)
  const left = rows.filter((r) => r[3] !== '戻った').length
  return (
    <Lab
      title="ロールバックの前後を比べる"
      icon={PackageX}
      badge="実行記録"
      options={<Choice label="失敗したタイミング" options={leftPoints} value={point} onChange={select} />}
      tone="bad"
      result={`${rows.length}項目のうち${rows.length - left}項目が戻りました。残りの${left}項目は別に対応を決めます。`}
    >
      <div className="left-rows">
        <Rows label="ロールバックの前後" columns={['確認した項目', 'ロールバック前', 'ロールバック後', '変化']} rows={rows} />
      </div>
    </Lab>
  )
}

export function FixLab({ point, select }: { point: Point; select: (v: Point) => void }) {
  return (
    <Lab
      title="ロールバックと再デプロイの結果を比べる"
      icon={GitCompare}
      badge="実行記録"
      options={<Choice label="失敗したタイミング" options={points} value={point} onChange={select} />}
      tone={fixes[point].ok ? 'good' : 'bad'}
      result={fixes[point].result}
    >
      <Rows label="2つの対応の結果" columns={['確認した項目', 'ロールバックした場合', '修正して再デプロイした場合']} rows={choiceRows(point)} />
    </Lab>
  )
}

export interface LetterView {
  reader: Reader
  keys: readonly Part[]
}
export function LetterLab({ view, select }: { view: LetterView; select: (v: LetterView) => void }) {
  const letter = letters[view.reader]
  const missing = parts.filter((p) => !view.keys.includes(p.key))
  return (
    <Lab
      title="連絡メールを作る"
      icon={Mail}
      badge="架空の事例"
      options={
        <>
          <Choice label="送信先" options={readers} value={view.reader} onChange={(reader) => select({ ...view, reader })} />
          <div className="letter-parts" role="group" aria-label="書く内容">
            {parts.map((p) => (
              <Check
                key={p.key}
                label={p.label}
                checked={view.keys.includes(p.key)}
                onChange={(on) => select({ ...view, keys: on ? [...view.keys, p.key] : view.keys.filter((k) => k !== p.key) })}
              />
            ))}
          </div>
        </>
      }
      tone={missing.length ? 'bad' : 'good'}
      result={
        missing.length
          ? `「${missing[0].label}」がないと、${letter.lack?.[missing[0].key] ?? missing[0].without}`
          : '次に何をすればよいかまで伝わります。'
      }
    >
      <div className="letter" role="group" aria-label="連絡メール">
        <p className="small">送信する理由　{letter.why}</p>
        <h3>{letter.subject}</h3>
        {parts.map((p) =>
          view.keys.includes(p.key) ? (
            <p key={p.key}>{letter[p.key]}</p>
          ) : (
            <p key={p.key} className="blank">
              （{p.label}が書かれていません）
            </p>
          ),
        )}
      </div>
    </Lab>
  )
}
