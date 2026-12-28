import { useState } from 'react'
import { DatabaseZap, Route as RouteIcon, ShieldCheck, Users } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { PatchView, SpecBoard } from '../windows/parts'
import { Verdicts } from '../waiting/parts'
import {
  clubs,
  events,
  guards,
  lookups,
  moveEvents,
  openRoster,
  plans,
  routes,
  runRoute,
  staff,
  tryGuard,
  type Guard,
  type Lookup,
  type Plan,
  type Route,
  type Staff,
} from '../../labs/lead/tenants'
import { SqlList } from './parts'

const patches = import.meta.glob<string>('/examples/tenants/changes/*.diff', { query: '?raw', import: 'default', eager: true })

export function RosterLab({ who, how, select }: { who: Staff; how: Lookup; select: (who: Staff, how: Lookup) => void }) {
  const got = openRoster(who, how)
  const mark = (read: boolean, club: number) => (read ? (club === got.person.club ? 'read' : 'crossed') : undefined)
  return (
    <Lab
      title="イベントID 7の名簿を開く"
      icon={Users}
      badge="実行記録"
      options={
        <>
          <Choice label="操作する人" options={staff} value={who} onChange={(v) => select(v, how)} />
          <Choice label="イベントの検索方法" options={lookups} value={how} onChange={(v) => select(who, v)} />
        </>
      }
      tone={got.fit ? 'good' : 'bad'}
      result={got.result}
    >
      <p className="lab-note">
        <code>GET {got.path}</code>
      </p>
      <div className="owned" role="group" aria-label="読み取ったデータ">
        {clubs.map((club, i) => (
          <section key={club}>
            <h3>
              {club}
              {got.person.club === i + 1 && <small>{got.person.label.replace(club + 'の', '')}が所属</small>}
            </h3>
            <ul>
              {events
                .filter((e) => e.club === i + 1)
                .map((e) => (
                  <li key={e.id} className={mark(got.events.includes(e.id), e.club)}>
                    イベントID {e.id}　{e.title}
                    <ul>
                      {e.booked.map(([id, name]) => (
                        <li key={id} className={mark(got.booked.includes(id), e.club)}>
                          予約番号{id}　{name}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      <SqlList sql={got.sql} />
    </Lab>
  )
}

export function RouteLab({ route, fixed, select }: { route: Route; fixed: boolean; select: (route: Route, fixed: boolean) => void }) {
  const got = runRoute(route, fixed)
  return (
    <Lab
      title="写真クラブの担当者に表示されるデータ"
      icon={RouteIcon}
      badge="実行記録"
      options={
        <>
          <Choice label="出力するもの" options={routes} value={route} onChange={(v) => select(v, fixed)} />
          <Choice
            label="コード"
            options={[
              { value: 'before', label: '修正前' },
              { value: 'after', label: '修正後' },
            ]}
            value={fixed ? 'after' : 'before'}
            onChange={(v) => select(route, v === 'after')}
          />
        </>
      }
      tone={got.crossed ? 'bad' : 'good'}
      result={
        got.crossed
          ? `${got.lines.length}行${got.crossed === got.lines.length ? 'とも' : `のうち${got.crossed}行が`}、星空クラブのデータです。`
          : '写真クラブのデータだけを表示しました。'
      }
    >
      <Verdicts label="出力した内容" columns={[...got.route.columns, '団体']} rows={got.lines} />
      <SqlList sql={got.sql} empty="キャッシュに値があったので、SQLは発行していません。" />
      {fixed && <PatchView patch={patches[`/examples/tenants/changes/${route}.diff`]} paths={{}} />}
      <SpecBoard label="RSpecの結果" groups={[{ title: 'この出力のテスト', examples: got.examples }]} />
    </Lab>
  )
}

export function GuardLab({ value, select }: { value: Guard; select: (v: Guard) => void }) {
  const got = tryGuard(value)
  return (
    <Lab
      title="同じ間違いを、4つの方法で試す"
      icon={ShieldCheck}
      badge="実行記録"
      options={<Choice label="防ぐ方法" options={guards} value={value} onChange={select} />}
      result={`${got.open.map((n) => `「${n}」`).join('')}は防げません。`}
    >
      <Verdicts
        label="写真クラブの担当者として実行した結果"
        columns={['試したこと', '実行したコード', '結果']}
        rows={got.rows.map((r) => ({ cells: [r.name, <code key="code">{r.code}</code>, r.text], fit: r.fit }))}
      />
      <p className="lab-note">
        {!got.distinct
          ? '条件の付いた検索も Event. から始まるので、条件の付かない検索だけをコードから探し出すことはできません。'
          : value === 'default_scope'
            ? '条件を外す検索には unscoped と書くので、条件の付かない検索をコードから探し出せます。'
            : '条件の付いた検索とは書き方が違うので、条件の付かない検索をコードから探し出せます。'}
      </p>
    </Lab>
  )
}

export function MoveLab({ value, select }: { value: Plan; select: (v: Plan) => void }) {
  const got = moveEvents(value)
  const [side, setSide] = useState<'before' | 'after'>('after')
  return (
    <Lab
      title="イベントに団体を割り当てる"
      icon={DatabaseZap}
      badge="実行記録"
      options={
        <>
          <Choice label="割り当て方" options={plans} value={value} onChange={select} />
          <Choice
            label="名簿を開ける人"
            options={[
              { value: 'before', label: '切り替え前' },
              { value: 'after', label: '切り替え後' },
            ]}
            value={side}
            onChange={setSide}
          />
        </>
      }
      tone={got.error ? 'bad' : 'good'}
      result={
        got.wrong.map((r) => `「${r.title}」を、主催者ではない団体に割り当てました。`).join('') +
        (got.undecided.length
          ? `団体の決まらないイベントが${got.undecided.length}件あるので、カラムをNOT NULLに変更できません。`
          : '残ったすべてのイベントの団体が決まり、カラムをNOT NULLに変更できました。')
      }
    >
      <Verdicts
        label="イベントごとの団体と、名簿を開ける人"
        columns={['イベント', '作成した会員', '割り当てた団体', side === 'before' ? '切り替え前に名簿を開ける人' : '切り替え後に名簿を開ける人']}
        rows={got.rows.map((r) => ({ cells: [r.title, r.organizer, r.club, r[side]], fit: !r.wrong && !r.undecided }))}
      />
      {got.error && (
        <p className="lab-note">
          NOT NULLに変更したときのエラー　<code>{got.error}</code>
        </p>
      )}
    </Lab>
  )
}
