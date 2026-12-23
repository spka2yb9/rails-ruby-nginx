import { ClipboardCheck, FileSearch, GitPullRequest, Search } from 'lucide-react'
import { Lab } from '../../components/Lab'
import { Check, Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import {
  callers,
  designNames,
  handOver,
  investigate,
  itemNames,
  offers,
  openEvidence,
  reviewRound,
  situations,
  wrongError,
  type Caller,
  type Design,
  type Evidence,
  type Item,
  type Naming,
  type Query,
  type Taught,
  type Written,
} from '../../labs/lead/review'
import { Trail } from '../notices/parts'
import { Verdicts } from '../waiting/parts'
import { PatchView, SpecBoard } from '../windows/parts'
import { SqlList, Thread } from './parts'

const patches = import.meta.glob<string>('/examples/design_review/changes/*.diff', { query: '?raw', import: 'default', eager: true })
const patch = (name: string) => patches[`/examples/design_review/changes/${name}.diff`]
const designs = (Object.keys(designNames) as Design[]).map((value) => ({ value, label: designNames[value] }))
const evidences: { value: Evidence; label: string }[] = [
  { value: 'diff', label: '差分' },
  { value: 'spec', label: 'テストの結果' },
  { value: 'sql', label: '発行されたSQL' },
  { value: 'page', label: 'マイページの表示' },
]

export function DesignLab({ design, evidence, select }: { design: Design; evidence: Evidence; select: (design: Design, evidence: Evidence) => void }) {
  const { got, sql, labels, claims, result, bad } = openEvidence(design, evidence)
  return (
    <Lab
      title="主張を確認できる資料を探す"
      icon={FileSearch}
      badge="実行記録"
      options={
        <>
          <Choice label="設計案" options={designs} value={design} onChange={(v) => select(v, evidence)} />
          <Choice label="開く資料" options={evidences} value={evidence} onChange={(v) => select(design, v)} />
        </>
      }
      tone={bad ? 'bad' : undefined}
      result={result}
    >
      {evidence === 'diff' ? (
        <PatchView patch={patch(design)} paths={{}} />
      ) : evidence === 'spec' ? (
        <SpecBoard
          label="RSpecの結果"
          groups={[
            { title: '案内中の席', examples: got.seat },
            { title: '案内と承諾', examples: got.accept },
          ]}
        />
      ) : evidence === 'sql' ? (
        <SqlList sql={sql} mark={/waitlist_entries/} />
      ) : (
        <Rows
          label="青木さんのマイページの予約の一覧"
          columns={['イベント', '表示']}
          rows={labels.map((l) => ['夜の天体観測会', l])}
          empty="予約はありません。案内は、担当Bが作る承諾の画面に表示します。"
        />
      )}
      <table className="verdicts claims" aria-label="レビューで出た主張">
        <thead>
          <tr>
            {['主張', '発言した人', 'この資料で確認できること'].map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {claims.map((c) => (
            <tr key={c.text} className={c.found ? 'chosen' : undefined}>
              <td>{c.text}</td>
              <td>{c.who}</td>
              <td>{c.found ?? 'この資料では確認できない'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}

const writings: { value: Written; label: string }[] = [
  { value: 'none', label: 'コメントを書く前' },
  { value: 'fix', label: '直し方だけを書く' },
  { value: 'why', label: '起きることと調べ方を書く' },
]
const namings: { value: Naming; label: string }[] = [
  { value: 'open', label: '提案として書く' },
  { value: 'must', label: '変更するまで承認しない' },
]
export function CommentLab({ written, naming, select }: { written: Written; naming: Naming; select: (written: Written, naming: Naming) => void }) {
  const got = reviewRound(written, naming)
  return (
    <Lab
      title="コメントの後で、差分がどう変わるかを見る"
      icon={GitPullRequest}
      badge="実行記録"
      options={
        <>
          <Choice label="修正が必要な所へのコメント" options={writings} value={written} onChange={(v) => select(v, naming)} />
          {written !== 'none' && <Choice label="メソッド名へのコメント" options={namings} value={naming} onChange={(v) => select(written, v)} />}
        </>
      }
      tone={got.good ? 'good' : got.late || got.step !== 'both' ? 'bad' : undefined}
      result={got.result}
    >
      <Thread label="プルリクエストのやり取り" posts={got.posts} />
      <PatchView patch={patch(got.step)} paths={{}} />
      {written !== 'none' && naming === 'must' && (
        <Rows
          label="名前を変更するために加わる差分"
          columns={['名前を変更するファイル', '追加', '削除']}
          rows={got.renamed.map((f) => [f.file, `${f.added}行`, `${f.removed}行`])}
        />
      )}
      <SpecBoard label="RSpecの結果" groups={[{ title: '案内中の席', examples: got.tests }]} />
      <p className="lab-note">やり取りは架空の事例です。差分は、それぞれ同じテストで実行しました。コメントと修正の1往復に1営業日かかると仮定しています。</p>
    </Lab>
  )
}

function Queries({ queries }: { queries: Query[] }) {
  return (
    <>
      {queries.map((q) => (
        <div key={q.sql} className="query">
          <pre className="dark">
            <code>{q.sql};</code>
          </pre>
          <Rows label="検索の結果" columns={q.columns} rows={q.rows} empty="該当する行はありません" />
        </div>
      ))}
    </>
  )
}

const taughts: { value: Taught; label: string }[] = [
  { value: 'answer', label: '先輩が調べて、答えを伝えた' },
  { value: 'steps', label: '担当Aが操作し、調べる順番を一緒に書いた' },
]
const callerOptions = (Object.keys(callers) as Caller[]).map((value) => ({ value, label: `${callers[value].at} ${callers[value].who}` }))
export function StudyLab({ taught, caller, select }: { taught: Taught; caller: Caller; select: (taught: Taught, caller: Caller) => void }) {
  const got = investigate(taught, caller)
  return (
    <Lab
      title="担当Aが、確認メールの問い合わせを調べる"
      icon={Search}
      badge="架空の事例"
      options={
        <>
          <Choice label="1件目の調査の進め方" options={taughts} value={taught} onChange={(v) => select(v, caller)} />
          <Choice label="8月10日の問い合わせ" options={callerOptions} value={caller} onChange={(v) => select(taught, v)} />
        </>
      }
      tone={got.good ? 'good' : 'bad'}
      result={got.result}
    >
      <Trail label="担当Aが調べた段階" stops={got.stops} />
      <Queries queries={got.queries} />
      <Rows
        label="担当Aの記録"
        columns={['担当Aのメモ', '参加者への返信']}
        rows={[[got.memo, got.reply]]}
      />
    </Lab>
  )
}

export function HandoverLab({ items, tried, select }: { items: readonly Item[]; tried: boolean; select: (items: Item[], tried: boolean) => void }) {
  const got = handOver(items, tried)
  const all = Object.keys(itemNames) as Item[]
  const parts: Record<Item, React.ReactNode> = {
    files: <p>booking_intake.rb、event.rb、reservation.rb、waitlist_entry.rb、ほか9個</p>,
    history: <p>仮予約を作る案と比べ、案内中の人も席の数に入れる案に決めた。</p>,
    normal: <p>案内中の席に申し込んだ人には409を返す。案内している間は409が増える。500は増えない。</p>,
    look: (
      <>
        <pre className="dark">
          <code>{got.sql};</code>
        </pre>
        {tried && <p>offered_until はUTCの時刻。日本時間にするには9時間を足す。</p>}
      </>
    ),
    stop: (
      <>
        <pre className="dark">
          <code>bin/rails runner 'Event.find(7).update!(waitlist_enabled: false)'</code>
        </pre>
        <p>app01 の /srv/events/current で実行する。新しい案内だけが止まり、すでに送った案内は承諾できる。</p>
      </>
    ),
    manual: <p>9月に自動の処理を追加するまで、返事の期限を過ぎても次の人には案内されない。受付担当が、主催者の画面のボタンで次の人に案内する。</p>,
    call: <p>定員を超えた予約が1件でもあれば、案内を止めてから、決済の担当者と主催者に電話する。</p>,
  }
  return (
    <Lab
      title="公開した後の状況で、引き継ぎ文を試す"
      icon={ClipboardCheck}
      badge="架空の事例"
      options={
        <>
          {all.map((id) => (
            <Check key={id} label={itemNames[id]} checked={items.includes(id)} onChange={(v) => select(all.filter((x) => (x === id ? v : items.includes(x))), tried)} />
          ))}
          <Check label="担当Aがステージング環境で手順を実行する" checked={tried} onChange={(v) => select([...items], v)} />
        </>
      }
      tone={got.can === situations.length ? 'good' : 'bad'}
      result={got.result}
    >
      <div className="adr" role="group" aria-label="引き継ぎ文">
        <h3>キャンセル待ちの引き継ぎ（8月16日から20日まで）</h3>
        {all
          .filter((id) => items.includes(id))
          .map((id) => (
            <section key={id}>
              <h4>{itemNames[id]}</h4>
              {parts[id]}
            </section>
          ))}
        {!items.length && <p>項目を選んでください。</p>}
      </div>
      {tried && items.includes('look') && (
        <>
          <p className="lab-note">
            最初に実行したSQLは <code>{wrongError}</code> になりました。次の表は、カラム名を直して実行した結果です。データは、8月16日の18時に青木さんへ案内した想定で用意しました。
          </p>
          <Rows label="ステージング環境で実行した結果" columns={offers.columns} rows={offers.rows} />
        </>
      )}
      <Verdicts
        label="公開した後に起きそうな状況"
        columns={['状況', '担当Aがすること']}
        rows={got.rows.map((r) => ({ cells: [r.text, r.does], fit: r.fit }))}
      />
    </Lab>
  )
}
