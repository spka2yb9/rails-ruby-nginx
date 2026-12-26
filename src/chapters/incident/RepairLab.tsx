import { GitCompare, ListChecks, Mail, MailPlus, RefreshCw } from 'lucide-react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Choice } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  auditResult,
  audits,
  days,
  fixes,
  idsOf,
  kindOf,
  kinds,
  letters,
  mail,
  messages,
  people,
  resendResult,
  resends,
  restart,
  trace,
  type Audit,
  type Day,
  type Fix,
  type Letter,
  type Person,
  type Resend,
} from '../../labs/incident/repair'
import sql from '../../../examples/repair_records/audit.sql?raw'

export function AuditLab({ audit, select }: { audit: Audit; select: (v: Audit) => void }) {
  const { columns, rows, text } = auditResult(audit)
  return (
    <Lab
      title="12時以降の通知と決済を数える"
      icon={ListChecks}
      badge="実行記録"
      options={<Choice label="数える記録" options={audits} value={audit} onChange={select} />}
      result={text}
    >
      <CodeBlock title="audit.sql（一部）" lang="sql" code={extractRegion(sql, audit)} />
      <Rows label="SQLの結果と分類" columns={columns} rows={rows} />
    </Lab>
  )
}

export function TraceLab({ id, select }: { id: number; select: (v: number) => void }) {
  const { spots, text } = trace(id)
  const kind = kindOf(id)
  return (
    <Lab
      title="予約番号ごとに、予約サービスと外部サービスの記録を並べる"
      icon={GitCompare}
      badge="実行記録"
      options={
        <>
          <Choice label="記録の種類" options={kinds} value={kind} onChange={(k) => select(idsOf[k][0])} />
          <Choice
            label="予約番号"
            options={idsOf[kind].map((n) => ({ value: String(n), label: String(n) }))}
            value={String(id)}
            onChange={(n) => select(Number(n))}
          />
        </>
      }
      result={text}
    >
      <div className="linked">
        <b>予約サービスの記録</b>
        <b>外部サービスの記録</b>
        {spots.map((s) => (
          <div key={s.name} className={s.odd ? 'odd' : undefined}>
            <span>{s.name}</span>
            <code>{s.value}</code>
            <small>{s.note}</small>
          </div>
        ))}
      </div>
    </Lab>
  )
}

export interface ResendView {
  way: Resend
  day: Day
}
export function ResendLab({ view, select }: { view: ResendView; select: (v: ResendView) => void }) {
  const { ok, bars, text } = resendResult(view.way, view.day)
  return (
    <Lab
      title="予約確認メールを再送する"
      icon={MailPlus}
      badge="実行記録"
      options={
        <>
          <Choice label="再送する方法" options={resends} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="再送する日時" options={days} value={view.day} onChange={(day) => select({ ...view, day })} />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Bars label={`予約確認メールを受け取る${messages}人`} rows={bars} unit="人" />
    </Lab>
  )
}

export function RestartLab({ fix, select }: { fix: Fix; select: (v: Fix) => void }) {
  const { ok, rows, text } = restart(fix)
  return (
    <Lab
      title="Sidekiqを再開した後の記録を比べる"
      icon={RefreshCw}
      badge="実行記録"
      options={<Choice label="再開する前に行うこと" options={fixes} value={fix} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Rows label="再開した後の記録" columns={['再開した後に調べること', '人数', '予約番号']} rows={rows} />
    </Lab>
  )
}

export interface LetterView {
  person: Person
  letter: Letter
}
export function LetterLab({ view, select }: { view: LetterView; select: (v: LetterView) => void }) {
  const { ok, body, rows, text } = mail(view.person, view.letter)
  return (
    <Lab
      title="影響を受けた人に送るメールを比べる"
      icon={Mail}
      badge="架空の事例"
      options={
        <>
          <Choice label="受け取る人" options={people} value={view.person} onChange={(person) => select({ ...view, person })} />
          <Choice label="送る文" options={letters} value={view.letter} onChange={(letter) => select({ ...view, letter })} />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <div className="notice-pair">
        <div className="letter" role="group" aria-label="メール">
          <h3>流星群の観測会のお申し込みについて</h3>
          {body.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>ご迷惑をおかけし、申し訳ありません。ご不明な点は、このメールにご返信ください。</p>
        </div>
        <Rows label="受け取った人が知りたいこと" columns={['知りたいこと', '実際の状態', 'このメールでは']} rows={rows} />
      </div>
    </Lab>
  )
}
