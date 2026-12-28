import { useState } from 'react'
import { ArrowLeftRight, Boxes, FileText, Gauge } from 'lucide-react'
import { Check, Choice, Range } from '../../components/controls'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { PatchView, SpecBoard } from '../windows/parts'
import { Verdicts } from '../waiting/parts'
import {
  allowed,
  apply,
  changes,
  designs,
  estimate,
  facts,
  links,
  patchNames,
  plans,
  runLink,
  troubles,
  writeAdr,
  type Change,
  type Design,
  type Fact,
  type Link,
  type Plan,
  type Trouble,
} from '../../labs/lead/boundaries'

const patches = import.meta.glob<string>('/examples/boundaries/changes/*.diff', { query: '?raw', import: 'default', eager: true })
/** マイグレーションを除いた差分 */
const codeOf = (name: string) =>
  patches[`/examples/boundaries/changes/${name}.diff`]
    .split(/^(?=diff --git )/m)
    .filter((part) => !part.includes('db/migrate/'))
    .join('')

export function ChangeLab({ design, change, select }: { design: Design; change: Change; select: (design: Design, change: Change) => void }) {
  const got = apply(design, change)
  return (
    <Lab
      title="同じ仕様変更を、3つの構成に加える"
      icon={Boxes}
      badge="実行記録"
      options={
        <>
          <Choice label="構成" options={designs} value={design} onChange={(v) => select(v, change)} />
          <Choice label="仕様変更" options={changes} value={change} onChange={(v) => select(design, v)} />
        </>
      }
      result={got.result}
    >
      <Rows
        label="変更したファイル"
        columns={['場所', 'ファイル', '追加', '削除']}
        rows={got.files.map((f) => [f.side, f.file.replace(/\d{14}/, '…'), `${f.added}行`, `${f.removed}行`])}
      />
      <PatchView patch={patchNames[design][change].map(codeOf).join('')} paths={{}} />
      <p className="lab-note">マイグレーションの差分は省いています。</p>
      <SpecBoard label="RSpecの結果" groups={[{ title: 'キャンセルと返金', examples: got.examples }]} />
    </Lab>
  )
}

export function LinkLab({ link, trouble, select }: { link: Link; trouble: Trouble; select: (link: Link, trouble: Trouble) => void }) {
  const got = runLink(link, trouble)
  return (
    <Lab
      title="予約をキャンセルし、500円を返金する"
      icon={ArrowLeftRight}
      badge="実行記録"
      options={
        <>
          <Choice label="データの保存先と連携の方法" options={links} value={link} onChange={(v) => select(v, v === 'one' && trouble === 'down' ? 'none' : trouble)} />
          <Choice label="起きたこと" options={link === 'one' ? troubles.slice(0, 2) : troubles} value={trouble} onChange={(v) => select(link, v)} />
        </>
      }
      tone={got.fit ? 'good' : 'bad'}
      result={got.result}
    >
      <Journey id={link + trouble} names={got.names} beats={got.beats} start="伊藤さんが予約番号1をキャンセルします。500円は支払い済みです。">
        {(at, end) =>
          (end || at >= got.early) && (
            <Verdicts
              label="予約と決済の状態"
              columns={['いつ', '予約', '決済', '返金した金額']}
              rows={got.rows.slice(0, end ? 2 : 1).map((cells, i) => ({ cells, fit: i === 0 || got.fit }))}
            />
          )
        }
      </Journey>
    </Lab>
  )
}

export function CostLab({ plan, minutes, select }: { plan: Plan; minutes: number; select: (plan: Plan, minutes: number) => void }) {
  const [clubs, setClubs] = useState(2)
  const got = estimate(plan, minutes, clubs)
  return (
    <Lab
      title="停止する時間とサーバーの料金"
      icon={Gauge}
      badge="シミュレーション"
      options={
        <>
          <Choice label="構成" options={plans} value={plan} onChange={(v) => select(v, minutes)} />
          <Range
            label="サーバー群やデータベースが、それぞれ28日間に停止する時間"
            min={20}
            max={120}
            step={10}
            value={minutes}
            onChange={(v) => select(plan, v)}
            format={(v) => v + '分'}
          />
          {plan === 'clubs' && <Range label="団体の数" min={2} max={20} value={clubs} onChange={setClubs} format={(v) => v + '団体'} />}
        </>
      }
      tone={got.fit ? 'good' : 'bad'}
      result={got.result}
    >
      <Bars label="28日間のうち、使えない時間" rows={got.stopped} unit="分" max={480} />
      <Rows label="動かすサーバー" columns={['サーバー', '台数', '1か月の料金']} rows={got.servers} />
      <p className="lab-note">
        合計は1か月に{got.monthly.toLocaleString('ja-JP')}円です。デプロイするアプリは{got.apps}個、マイグレーションとバックアップの対象になるデータベースは
        {got.databases}個です。
      </p>
      <p className="lab-note">
        仮定　停止する時間は互いに重ならず、停止中のリクエストはすべて失敗します。目標の{Math.floor(allowed)}分は、28日間の0.5%です。料金はアプリが1台1時間120円、データベースが1台1時間240円で、停止する時間と同じく架空の値です。
      </p>
    </Lab>
  )
}

export function AdrLab({ known, select }: { known: readonly Fact[]; select: (known: Fact[]) => void }) {
  const got = writeAdr(known)
  return (
    <Lab
      title="条件からADRを書く"
      icon={FileText}
      badge="架空の事例"
      options={facts.map((f) => (
        <Check
          key={f.value}
          label={f.label}
          checked={known.includes(f.value)}
          onChange={(on) => select(on ? [...known, f.value] : known.filter((k) => k !== f.value))}
        />
      ))}
      result={got.result}
    >
      <div className="adr" role="group" aria-label="ADR">
        <p>
          <code>docs/adr/0012-billing-and-tenant-data.md</code>
        </p>
        <h3>決済のコードと団体のデータを、どこに置くか</h3>
        <p>2027年7月26日　承認済み</p>
        {got.sections.map(([title, items]) => (
          <section key={title}>
            <h4>{title}</h4>
            <ul>
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Lab>
  )
}
