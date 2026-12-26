import { CalendarClock, Database, FileWarning, Gem, KeyRound, RefreshCw } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Check, Choice, Range } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { dateName, fullDate } from '../../labs/lead/calendar'
import {
  auditOf,
  codes,
  compare,
  gemfiles,
  judge,
  operations,
  optionNames,
  planUpgrade,
  plans,
  rails81,
  rubies,
  runBadges,
  runTests,
  setups,
  signedIn,
  stages,
  today,
  versions,
  type Code,
  type Gemfile,
  type Operation,
  type Plan,
  type Ruby,
  type Setup,
  type Stage,
  type Version,
} from '../../labs/lead/upgrade'
import { pickRubyAudit, rubyVersions, type RubyVersion } from '../../labs/lead/rubyAudit'
import { describeUpdate, momentsOf, pickUpdate, restarts, type Moment, type Restart } from '../../labs/lead/serverUpdate'
import { Spans, Verdicts } from '../waiting/parts'
import { PatchView, SpecBoard } from '../windows/parts'
import { CodeLines, Schedule } from './parts'

const files = import.meta.glob<string>(['/examples/upgrade/config/*.rb', '/examples/upgrade/badges/*', '/examples/upgrade/changes/*'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
const file = (path: string) => files['/examples/upgrade/' + path].trimEnd()
/** 選んだコードで、直す前から変わった部分 */
const patches: Record<Code, string[]> = { before: [], labels: ['labels'], seat_map: ['seat_map'], done: ['labels', 'archive'] }

export type Topic = 'support' | 'audit'
export interface Support {
  topic: Topic
  wait: number
  weeks: number
  version: Version
  photos: boolean
}
export function SupportLab({ view, select }: { view: Support; select: (view: Partial<Support>) => void }) {
  const { topic, wait, weeks, version, photos } = view
  const plan = planUpgrade(wait, weeks)
  const got = judge(version, photos)
  return (
    <Lab
      title="サポート期限と脆弱性を調べる"
      icon={CalendarClock}
      badge={topic === 'support' ? 'シミュレーション' : '実行記録'}
      options={
        <>
          <Choice
            label="調べること"
            options={[
              { value: 'support', label: 'サポート期限' },
              { value: 'audit', label: '脆弱性' },
            ]}
            value={topic}
            onChange={(v) => select({ topic: v })}
          />
          {topic === 'support' ? (
            <>
              <Range label="アップグレードを始める日" min={0} max={84} value={wait} onChange={(v) => select({ wait: v })} format={(v) => dateName(planUpgrade(v, 0).from)} />
              <Range label="終わるまでの期間" min={2} max={14} value={weeks} onChange={(v) => select({ weeks: v })} format={(v) => v + '週間'} />
            </>
          ) : (
            <>
              <Choice label="Gemfile.lockのRails" options={versions} value={version} onChange={(v) => select({ version: v })} />
              <Check label="イベントの写真のアップロードを受け付け、libvipsで縮小する" checked={photos} onChange={(v) => select({ photos: v })} />
            </>
          )}
        </>
      }
      tone={(topic === 'support' ? plan.fit : !got.hit) ? 'good' : 'bad'}
      result={topic === 'support' ? plan.result : got.result}
    >
      {topic === 'support' ? (
        <Schedule
          label="修正が公開される期間"
          from="2027-01-01"
          to="2028-02-01"
          mark={{ date: today, name: '7月26日' }}
          rows={[
            {
              name: 'Rails 8.1',
              periods: [
                { name: 'バグ修正とセキュリティ修正', from: '2025-10-22', to: rails81.bugs, tone: 1 },
                { name: 'セキュリティ修正だけ', from: rails81.bugs, to: rails81.security, tone: 2 },
              ],
              note: `${dateName(rails81.bugs)}までと、${dateName(rails81.security)}まで`,
            },
            { name: 'Rails 8.0', periods: [{ name: 'バグ修正とセキュリティ修正', from: '2024-11-07', to: '2027-01-31', tone: 1 }], note: '1月31日まで' },
            { name: 'Ruby 3.4', periods: [{ name: '期限は発表されていない', from: '2024-12-25', to: '2028-02-01', tone: 0 }], note: '' },
            { name: 'Ruby 3.3', periods: [{ name: 'セキュリティ修正と一部のバグ修正', from: '2026-04-01', to: '2027-03-31', tone: 2 }], note: '3月31日まで（予定）' },
            { name: '作業の期間', periods: [{ name: `${dateName(plan.from)}から${(plan.to < '2028' ? dateName : fullDate)(plan.to)}まで`, from: plan.from, to: plan.to, tone: plan.fit ? 3 : 4 }], note: '' },
          ]}
        />
      ) : (
        <>
          <CodeBlock title="bundle-audit check の出力" lang="txt" code={auditOf(version)} />
          <Rows label="予約サービスが対象になるか" columns={['脆弱性', '対象になるアプリ', '修正されたバージョン', '予約サービス']} rows={got.rows} empty="用意した2件に当てはまるgemはありません" />
          <p className="lab-note">照合した脆弱性のデータは、実習用に用意した2件だけです。写真のアップロードは、判定の違いを調べるための仮の条件です。</p>
        </>
      )}
    </Lab>
  )
}

export function RubyAuditLab({ ruby, select }: { ruby: RubyVersion; select: (v: RubyVersion) => void }) {
  const audit = pickRubyAudit(ruby)
  return (
    <Lab
      title="Rubyのバージョンを、公開された脆弱性と照合する"
      icon={Gem}
      badge="実行記録"
      options={<Choice label="使っているRuby" options={rubyVersions} value={ruby} onChange={select} />}
      tone={audit.count ? 'bad' : 'good'}
      result={audit.result}
    >
      <CodeBlock title={audit.count ? `ruby-audit check の出力（${audit.count}件のうち1件）` : 'ruby-audit check の出力'} lang="txt" code={audit.output} />
      {audit.count > 0 && (
        <Verdicts
          label="対象になる条件と予約サービス"
          columns={['件数', '対象になるアプリ', '予約サービス']}
          rows={audit.rows.map(({ count, app, ours, hit }) => ({ cells: [`${count}件`, app, ours], fit: !hit }))}
        />
      )}
    </Lab>
  )
}

export interface Update {
  restart: Restart
  moment: Moment
}

export function ServerUpdateLab({ view: { restart, moment }, select }: { view: Update; select: (view: Update) => void }) {
  const { seconds, failed, files, rows, needrestart } = pickUpdate(restart, moment)
  const [text, tone] = describeUpdate(restart, moment)
  return (
    <Lab
      title="自動更新の前後で、使われているOpenSSLとカーネルを比べる"
      icon={RefreshCw}
      badge="実行記録"
      options={
        <>
          <Choice
            label="更新した後のNginxとPuma"
            options={restarts}
            value={restart}
            onChange={(v) => select({ restart: v, moment: momentsOf(v).some((m) => m.value === moment) ? moment : 'upgraded' })}
          />
          <Choice label="いつの状態か" options={momentsOf(restart)} value={moment} onChange={(v) => select({ restart, moment: v })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <Verdicts
        label="インストールされたバージョンと使われているバージョン"
        columns={['対象', 'インストールされたバージョン', '使われているバージョン']}
        rows={rows.map(({ name, installed, used, fit }) => ({ cells: [name, installed, used], fit }))}
      />
      <CodeBlock title="Pumaが開いているOpenSSLのファイル" lang="txt" code={files.join('\n')} />
      <CodeBlock title="sudo needrestart -b の出力（一部）" lang="txt" code={needrestart.join('\n')} />
      {moment === 'upgraded' && (
        <Spans
          label="更新している間に送ったリクエスト"
          unit="秒"
          end={seconds}
          rows={[
            {
              name: '結果',
              spans: failed
                ? [
                    { name: '成功', from: 0, to: failed.from, tone: 1 },
                    { name: '失敗', from: failed.from, to: failed.to, tone: 4 },
                    { name: '成功', from: failed.to, to: seconds, tone: 1 },
                  ]
                : [{ name: '成功', from: 0, to: seconds, tone: 1 }],
            },
          ]}
        />
      )}
    </Lab>
  )
}

export function DeprecationLab({ setup, code, select }: { setup: Setup; code: Code; select: (setup: Setup, code: Code) => void }) {
  const got = runTests(setup, code)
  return (
    <Lab
      title="非推奨の警告の扱いを変えて、同じテストを実行する"
      icon={FileWarning}
      badge="実行記録"
      options={
        <>
          <Choice label="警告の扱い" options={setups} value={setup} onChange={(v) => select(v, code)} />
          <Choice label="コード" options={codes} value={code} onChange={(v) => select(setup, v)} />
        </>
      }
      tone={got.failed.length ? 'bad' : 'good'}
      result={got.result}
    >
      <CodeBlock title="config/environments/test.rb（一部）" lang="rb" code={file(`config/${setup}.rb`)} />
      <PatchView patch={patches[code].map((name) => file(`changes/${name}.diff`) + '\n').join('')} paths={{}} />
      {code === 'seat_map' && <p className="lab-note">名札は直してあります。上は、ほかの担当者が追加したファイルです。</p>}
      <SpecBoard label="RSpecの結果" groups={[{ title: '当日の受付', examples: got.examples }]} />
      {got.failed.length > 0 && (
        <ul className="failures" aria-label="失敗のメッセージ">
          {got.failed.map((e) => (
            <li key={e.name}>
              {e.name}
              <code>{e.message}</code>
            </li>
          ))}
        </ul>
      )}
      <Rows label="テストのログに書かれた警告" columns={['log/test.log', '回数']} rows={got.logged.map((w) => [w.text, `${w.times}回`])} empty="警告はありません" />
    </Lab>
  )
}

export function BadgesLab({ ruby, gemfile, select }: { ruby: Ruby; gemfile: Gemfile; select: (ruby: Ruby, gemfile: Gemfile) => void }) {
  const got = runBadges(ruby, gemfile)
  return (
    <Lab
      title="名札のデータを作るスクリプトを実行する"
      icon={Gem}
      badge="実行記録"
      options={
        <>
          <Choice label="Rubyのバージョン" options={rubies} value={ruby} onChange={(v) => select(v, gemfile)} />
          <Choice label="Gemfile" options={gemfiles} value={gemfile} onChange={(v) => select(ruby, v)} />
        </>
      }
      tone={got.fit ? 'good' : 'bad'}
      result={got.result}
    >
      <CodeBlock title="Gemfile" lang="rb" code={file(`badges/${gemfile}.gemfile`)} />
      <CodeBlock title="badges.rb" lang="rb" code={file('badges/badges.rb')} />
      <div className="wrap-lines">
        <CodeBlock title="bundle exec ruby badges.rb の出力" lang="txt" code={got.output.replaceAll('\t', '    ')} />
      </div>
    </Lab>
  )
}

export function DefaultsLab({ on, select }: { on: readonly Operation[]; select: (on: Operation[]) => void }) {
  const got = compare(on)
  return (
    <Lab
      title="7.1の設定を有効にして、同じ操作の結果を比べる"
      icon={Database}
      badge="実行記録"
      options={operations.map((o) => (
        <Check
          key={o}
          label={{ rename: 'belongs_toの必須チェック', callbacks: 'after_commitの順番', readonly: 'attr_readonlyへの代入' }[o]}
          checked={on.includes(o)}
          onChange={(v) => select(operations.filter((x) => (x === o ? v : on.includes(x))))}
        />
      ))}
      result={got.result}
    >
      <CodeLines label="config/initializers/new_framework_defaults_7_1.rb" lines={got.lines} />
      <table className="verdicts changes" aria-label="同じ操作の結果">
        <thead>
          <tr>
            <th>操作</th>
            <th>7.0のデフォルト値</th>
            <th>設定を変えた後</th>
          </tr>
        </thead>
        <tbody>
          {got.rows.map((r) => (
            <tr key={r.name} className={r.changed ? 'chosen' : undefined}>
              <td>{optionNames[r.name]}</td>
              {[r.before, r.after].map((lines, i) => (
                <td key={i}>
                  {lines.map((l, n) => (
                    <code key={n}>{l}</code>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}

export function SessionLab({ plan, stage, select }: { plan: Plan; stage: Stage; select: (plan: Plan, stage: Stage) => void }) {
  const got = signedIn(plan, stage)
  return (
    <Lab
      title="Cookieの鍵を切り替えた後のログイン状態"
      icon={KeyRound}
      badge="実行記録"
      options={
        <>
          <Choice label="切り替え方" options={plans} value={plan} onChange={(v) => select(v, stage)} />
          <Choice label="いつの状態か" options={stages} value={stage} onChange={(v) => select(plan, v)} />
        </>
      }
      tone={got.fit ? 'good' : 'bad'}
      result={got.result}
    >
      <table className="verdicts sessions" aria-label="マイページを開いた結果">
        <thead>
          <tr>
            <th>ユーザー</th>
            {got.servers.map((name, i) => (
              <th key={i}>
                app0{i + 1}
                <small>{name}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {got.rows.map((r) => (
            <tr key={r.name}>
              <td>{r.name}</td>
              {r.status.map((s, i) => (
                <td key={i} className={s === 200 ? 'kept' : 'lost'}>
                  {s === 200 ? '200　ログイン中' : `${s}　ログインの画面`}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}
