import { ClipboardList, FileSearch, ListChecks, Route, ShieldAlert } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { CodeBlock, extractRegion } from '../../components/code'
import { Lab } from '../../components/Lab'
import { SpecBoard } from '../windows/parts'
import {
  actionNames,
  actionsOf,
  describeFetch,
  describePlan,
  describePolicy,
  describeRedirect,
  describeRun,
  describeScan,
  fetchers,
  guards,
  judgePlan,
  photos,
  pickFetch,
  pickPolicy,
  pickRedirect,
  pickRun,
  pickScan,
  policies,
  reports,
  runs,
  scans,
  targets,
  type Fetcher,
  type Guard,
  type Photo,
  type Plan,
  type Policy,
  type ReportId,
  type Run,
  type Scan,
  type Target,
} from '../../labs/browser/securityCheck'
import allowed from '../../../examples/security_check/before/app/controllers/logins_controller.rb?raw'
import prefixed from '../../../examples/security_check/logins/prefix.rb?raw'
import checked from '../../../examples/security_check/site/app/controllers/logins_controller.rb?raw'
import './pageScript.css'
import './securityCheck.css'

export interface PlanView {
  report: ReportId
  plan: Plan
}
export function PlanLab({ view, select }: { view: PlanView; select: (v: PlanView) => void }) {
  const { plan } = view
  const report = reports.find((r) => r.id === view.report)!
  const { fits, harms } = judgePlan(plan)
  return (
    <Lab
      title="報告を再現し、公開までの計画を立てる"
      icon={ClipboardList}
      badge="実行記録"
      tone={fits && !harms.length ? 'good' : 'bad'}
      result={describePlan(plan)}
    >
      <div className="http-pair triage">
        <section className="scroll">
          <table aria-label="届いた報告">
            <thead>
              <tr>
                <th>届いた報告</th>
                <th>深刻度</th>
                <th>対応</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r, i) => (
                <tr key={r.id} className={r === report ? 'on' : undefined}>
                  <td>
                    <button aria-pressed={r === report} onClick={() => select({ ...view, report: r.id })}>
                      {i + 1}　{r.title}
                    </button>
                  </td>
                  <td>{r.grade}</td>
                  <td>{actionNames[plan[r.id]].replace(/に直す$|機能を公開から/, '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h3>
            報告{reports.indexOf(report) + 1}　直す場合の見積もりは{report.days}日
          </h3>
          <Rows label="再現した結果" columns={['再現のためにしたこと', '結果']} rows={report.evidence} />
          <Choice
            label="対応"
            options={actionsOf(report.id)}
            value={plan[report.id]}
            onChange={(action) => select({ ...view, plan: { ...plan, [report.id]: action } })}
          />
          <p className="effect">{report.effects[plan[report.id]]}</p>
        </section>
      </div>
    </Lab>
  )
}

export interface MoveView {
  topic: 'login' | 'photo'
  guard: Guard
  target: Target
  fetcher: Fetcher
  photo: Photo
}
const topics = [
  { value: 'login', label: 'ログインした後の移動' },
  { value: 'photo', label: '写真の取得' },
] as const
const loginCode = { allow: extractRegion(allowed, 'move'), prefix: extractRegion(prefixed, 'move'), url_from: extractRegion(checked, 'move') }

export function MoveLab({ view, select }: { view: MoveView; select: (v: MoveView) => void }) {
  const topic = <Choice label="調べる処理" options={topics} value={view.topic} onChange={(topic) => select({ ...view, topic })} />
  if (view.topic === 'photo') {
    const { url, hits, received, refused, leaked } = pickFetch(view.fetcher, view.photo)
    return (
      <Lab
        title="主催者が入力したURLから写真を取得する"
        icon={ShieldAlert}
        badge="実行記録"
        options={
          <>
            {topic}
            <Choice label="確認の方法" options={fetchers} value={view.fetcher} onChange={(fetcher) => select({ ...view, fetcher })} />
            <Choice label="入力したURL" options={photos} value={view.photo} onChange={(photo) => select({ ...view, photo })} />
          </>
        }
        tone={leaked ? 'bad' : 'good'}
        result={describeFetch(view.fetcher, view.photo)}
      >
        <pre className="file-text">{url}</pre>
        <div className="http-pair page-record fetched">
          <section>
            <h3>予約アプリのサーバーが接続した相手</h3>
            <Rows
              label="接続した相手"
              columns={['サーバー', 'パス']}
              rows={hits.map(({ name, path }) => [name, path])}
              empty="どこにも接続していない"
            />
          </section>
          <section>
            <h3>予約アプリが受け取った内容</h3>
            <pre className={leaked ? 'console-text error' : 'console-text'} tabIndex={0}>
              {received || `（取得しない）${refused}`}
            </pre>
          </section>
        </div>
      </Lab>
    )
  }
  const { value, url, heading, kept } = pickRedirect(view.guard, view.target)
  return (
    <Lab
      title="ログインした後に開くページ"
      icon={Route}
      badge="実行記録"
      options={
        <>
          {topic}
          <Choice label="確認の方法" options={guards} value={view.guard} onChange={(guard) => select({ ...view, guard })} />
          <Choice label="return_toのURL" options={targets} value={view.target} onChange={(target) => select({ ...view, target })} />
        </>
      }
      tone={kept ? 'good' : 'bad'}
      result={describeRedirect(view.guard, view.target)}
    >
      <CodeBlock title="app/controllers/logins_controller.rb" lang="rb" code={loginCode[view.guard]} />
      <div className="http-pair page-record">
        <section>
          <h3>return_toの値</h3>
          <pre className="file-text">{value}</pre>
        </section>
        <section>
          <h3>ログインした後にChromeが開いたページ</h3>
          <p className={kept ? 'site-screen opened' : 'site-screen opened broken'}>
            <code>{url}</code>
            <b>{heading}</b>
          </p>
        </section>
      </div>
    </Lab>
  )
}

export function PolicyLab({ policy, select }: { policy: Policy; select: (v: Policy) => void }) {
  const { header, names, title, attacked, violations } = pickPolicy(policy)
  const fine = !attacked && names.length > 0
  return (
    <Lab
      title="エスケープを忘れた名簿を開く"
      icon={ShieldAlert}
      badge="実行記録"
      options={<Choice label="CSP" options={policies} value={policy} onChange={select} />}
      tone={fine ? 'good' : 'bad'}
      result={describePolicy(policy)}
    >
      <div className="http-pair page-record">
        <section>
          <h3>予約アプリが返したヘッダー</h3>
          <pre className="file-text" tabIndex={0}>
            {header ? `${header.name}:\n  ${header.value.replaceAll('; ', ';\n  ')}` : '（CSPのヘッダーなし）'}
          </pre>
        </section>
        <section>
          <h3>主催者の画面</h3>
          <dl className={fine ? 'site-screen' : 'site-screen broken'}>
            <dt>名簿</dt>
            <dd>{names.join('、') || '（誰も表示されない）'}</dd>
            <dt>ページのタイトル</dt>
            <dd>{title}</dd>
          </dl>
          <h3>Chromeから届いた報告</h3>
          <Rows label="Chromeから届いた報告" columns={['許可していないJavaScript', '違反した項目']} rows={violations} empty="届いていない" />
        </section>
      </div>
    </Lab>
  )
}

const options = { before: '', scope: ' -E UnscopedFind', after: ' -E UnscopedFind', ignored: ' -E UnscopedFind' }
export function ScanLab({ scan, select }: { scan: Scan; select: (v: Scan) => void }) {
  const { status, rows } = pickScan(scan)
  return (
    <Lab
      title="Brakemanの警告を読む"
      icon={FileSearch}
      badge="実行記録"
      options={<Choice label="検査した状態" options={scans} value={scan} onChange={select} />}
      tone={status ? 'bad' : 'good'}
      result={describeScan(scan)}
    >
      <pre className="file-text">$ bin/brakeman --no-pager -q{options[scan]}</pre>
      <div className="warnings">
        <Rows
          label="Brakemanの警告"
          columns={['警告の種類', '見つけたコード', '場所（app/controllers/）', '確度', '調べた結果']}
          rows={rows}
          empty="警告はない"
        />
      </div>
    </Lab>
  )
}

export function AccessLab({ run, select }: { run: Run; select: (v: Run) => void }) {
  const { status, examples, failure } = pickRun(run)
  return (
    <Lab
      title="ページごとのアクセス権をテストする"
      icon={ListChecks}
      badge="実行記録"
      options={<Choice label="テストした状態" options={runs} value={run} onChange={select} />}
      tone={status ? 'bad' : 'good'}
      result={describeRun(run)}
    >
      <div className="http-pair page-record access">
        <SpecBoard
          label="アクセス権のテストの結果"
          groups={[{ title: 'テストの結果', examples: examples.map((e) => ({ ...e, group: '', message: null })) }]}
        />
        <section>
          <h3>失敗の内容</h3>
          <pre className={failure ? 'console-text error' : 'console-text'} tabIndex={0}>
            {failure || '（失敗なし）'}
          </pre>
        </section>
      </div>
    </Lab>
  )
}
