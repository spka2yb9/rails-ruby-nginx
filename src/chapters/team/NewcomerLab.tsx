import { CalendarCheck, ClipboardCheck, ListOrdered, MessagesSquare, Send } from 'lucide-react'
import { Bars, Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import {
  asked,
  compare,
  jobs,
  manual,
  questions,
  setup,
  sheet,
  week,
  type Ask,
  type First,
  type Fix,
  type Interview,
  type Question,
  type Scoring,
  type Way,
} from '../../labs/team/newcomer'
import { CodeLines, Thread } from '../lead/parts'
import { Verdicts } from '../waiting/parts'
import './team.css'

const choices = <T extends string>(names: Record<T, string | { label: string }>) =>
  (Object.keys(names) as T[]).map((value) => {
    const name = names[value]
    return { value, label: typeof name === 'string' ? name : name.label }
  })

const fixes: Record<Fix, string> = { told: '誰も直さない', later: '先輩が翌週に直す', self: '担当Cがその場で直す' }
export function ManualLab({ fix, select }: { fix: Fix; select: (fix: Fix) => void }) {
  const { rows, next } = setup(fix)
  return (
    <Lab
      title="手順書を直す人を変えて、次に加わる人の結果を見る"
      icon={ListOrdered}
      badge="シミュレーション"
      options={<Choice label="手順書を直す人" options={choices(fixes)} value={fix} onChange={select} />}
      tone={next === 3 ? 'bad' : next ? undefined : 'good'}
      result={`次に加わる人は、この手順書で${next ? `${next}回止まります。` : '止まりません。'}`}
    >
      <CodeLines label="次に加わる人が使う手順書（色の付いた行は、書き足した手順）" lines={manual(fix)} />
      <Bars label="環境の用意に使う時間" rows={rows} unit="時間" max={11} />
      <p className="lab-note">時間は架空の見積もりです。1回止まるごとに、調べるのに30分、返事を待つのに2時間かかるとします。</p>
    </Lab>
  )
}

const contacts: Record<Ask, string> = { anyone: '決めない', one: '先輩1人に決める' }
const firsts: Record<First, string> = { report: '集計の画面', text: '募集ページの文言' }
export function WeekLab({ ask, first, select }: { ask: Ask; first: First; select: (ask: Ask, first: First) => void }) {
  const got = week(ask, first)
  return (
    <Lab
      title="担当Cが加わった最初の週"
      icon={CalendarCheck}
      badge="シミュレーション"
      options={
        <>
          <Choice label="相談する相手" options={choices(contacts)} value={ask} onChange={(v) => select(v, first)} />
          <Choice label="最初の変更" options={choices(firsts)} value={first} onChange={(v) => select(ask, v)} />
        </>
      }
      tone={got.tone}
      result={got.result}
    >
      <Bars label="担当Cが使った時間" rows={got.rows} unit="時間" max={7} />
      <Rows
        label="最初の週の結果"
        columns={['項目', '日時']}
        rows={[
          ['環境を用意できた', got.ready],
          ['最初の変更が本番に出た', got.released],
        ]}
      />
      <p className="lab-note">時間は架空の見積もりです。1日を7時間とし、デプロイはマージした次の営業日の10時に行います。</p>
    </Lab>
  )
}

export function HandOverLab({ way, select }: { way: Way; select: (way: Way) => void }) {
  const job = jobs[way]
  const { head, row } = sheet(way)
  return (
    <Lab
      title="同じ作業を4通りの渡し方で頼む"
      icon={Send}
      badge="架空の事例"
      options={<Choice label="渡し方" options={choices(jobs)} value={way} onChange={select} />}
      tone={job.redo ? 'bad' : way === 'bounds' ? 'good' : undefined}
      result={job.result}
    >
      <div className="ask-pair">
        <div className="adr" role="group" aria-label="依頼文">
          <h3>担当Cに渡した依頼文（8月23日）</h3>
          {job.request.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        <Thread label="その後のやり取り" posts={job.posts} />
      </div>
      <div className="fourth-column">
        <Rows label="最初のプルリクエストで出力したCSV" columns={head} rows={[row]} />
      </div>
      <p className="lab-note">表は、最初のプルリクエストで出力したCSVの1件目です。色の付いた列を、印刷会社が名前として読み取ります。</p>
    </Lab>
  )
}

export function OneOnOneLab({ question, select }: { question: Question; select: (question: Question) => void }) {
  const q = questions[question]
  return (
    <Lab
      title="1on1の質問を変えて、返事と次にすることを見る"
      icon={MessagesSquare}
      badge="架空の事例"
      options={<Choice label="先輩が聞くこと" options={choices(questions)} value={question} onChange={select} />}
      result={question === 'progress' ? '返事からは、次にすることが決まりません。' : `次にすることは「${q.action}」です。`}
    >
      <Thread
        label="1on1のやり取り"
        posts={[
          { who: '先輩', text: q.ask },
          { who: '担当C', text: q.reply },
        ]}
      />
      <Rows
        label="1on1の後"
        columns={['次にすること', '記録に残すこと', '記録に残さないこと']}
        rows={[[q.action, q.keep, q.leave]]}
      />
    </Lab>
  )
}

const interviews: Record<Interview, string> = { free: '面接官が自由に聞く', same: '全員に同じ質問をする' }
const scorings: Record<Scoring, string> = { talk: '話し合ってから書く', alone: '1人ずつ書いてから話す' }
export function InterviewLab({ interview, scoring, select }: { interview: Interview; scoring: Scoring; select: (interview: Interview, scoring: Scoring) => void }) {
  const got = compare(interview, scoring)
  return (
    <Lab
      title="面接の質問と、評価の書き方を変える"
      icon={ClipboardCheck}
      badge="架空の事例"
      options={
        <>
          <Choice label="質問" options={choices(interviews)} value={interview} onChange={(v) => select(v, scoring)} />
          <Choice label="評価の書き方" options={choices(scorings)} value={scoring} onChange={(v) => select(interview, v)} />
        </>
      }
      tone={got.tone}
      result={got.result}
    >
      {interview === 'free' && (
        <Verdicts
          label="面接で聞いたこと"
          columns={['聞いた人と相手', '質問', '分かること']}
          rows={asked.free.map((q) => ({ cells: [q.who, q.text, q.about], fit: q.fit }))}
        />
      )}
      <table className="verdicts interview-notes" aria-label="2人の応募者の評価">
        <thead>
          <tr>
            <th>評価の観点</th>
            <th>応募者1</th>
            <th>応募者2</th>
          </tr>
        </thead>
        <tbody>
          {got.rows.map((r, i) => (
            <tr key={r.name}>
              <td>
                {r.name}
                {interview === 'same' && <p>質問「{asked.same[i].text}」</p>}
              </td>
              {r.cells.map((notes, n) => (
                <td key={n}>
                  {notes.length ? notes.map((c) => <p key={c.who}>{`${c.who}　${c.good ? 'できる' : '一部できる'}。${c.why}`}</p>) : '聞いていない'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}
