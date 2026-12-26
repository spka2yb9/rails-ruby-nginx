import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, CircleAlert, FilePen, MessageSquarePlus, NotebookPen, RotateCcw, X } from 'lucide-react'
import { useRunner } from '../labs/useRunner'
import { difference, setupSql, type ReviewTask, type RubyTask, type SqlTask } from '../labs/tasks'
import { keep, recall } from '../progress'
import { CodeBlock, highlight } from './code'
import { Execute, Rows } from './Workshop'
import './task.css'

/** 書いた内容を、このブラウザに残す。 */
function useDraft(id: string, initial: string) {
  const [text, setText] = useState(() => recall('task:' + id) ?? initial)
  const write = (value: string) => {
    setText(value)
    keep('task:' + id, value)
  }
  return [text, write] as const
}

/** 改行したら、前の行のインデントを引き継ぐ。 */
function indent(e: KeyboardEvent<HTMLTextAreaElement>) {
  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
  const { value, selectionStart } = e.currentTarget
  const space = value.slice(value.lastIndexOf('\n', selectionStart - 1) + 1, selectionStart).match(/^ */)![0]
  if (!space) return
  e.preventDefault()
  // 元に戻す操作（Ctrl+Z）の履歴を残せるのは execCommand だけなので、value を直接書き換えない。
  document.execCommand('insertText', false, '\n' + space)
}

/** 色分けして表示しながら、コードを編集する欄。 */
export function CodeInput({
  label,
  lang,
  value,
  onChange,
  disabled,
}: {
  label: string
  lang: 'rb' | 'sql'
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <div className="code-input">
      <pre aria-hidden>
        <code dangerouslySetInnerHTML={{ __html: highlight(value, lang) + '\n' }} />
      </pre>
      <textarea
        aria-label={label}
        spellCheck={false}
        autoCapitalize="off"
        disabled={disabled}
        maxLength={8000}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={indent}
      />
    </div>
  )
}

function Card({
  title,
  badge,
  reset,
  children,
}: {
  title: string
  badge: string
  reset: () => void
  children: ReactNode
}) {
  return (
    <section className="surface task" aria-label={title}>
      <div className="panel-head bar">
        <h2 className="panel-title">
          <FilePen />
          {title}
        </h2>
        <span className={'badge' + (badge === 'ブラウザで実行' ? ' actual' : '')}>{badge}</span>
        <button onClick={reset}>
          <RotateCcw size={14} />
          最初に戻す
        </button>
      </div>
      {children}
    </section>
  )
}

/** 考え方の手がかり。少しずつ読めるように、1つずつ開く。 */
export function Clue({ children }: { children: ReactNode }) {
  return (
    <details className="clue">
      <summary>ヒント</summary>
      <div>{children}</div>
    </details>
  )
}

function Answer({ open, children }: { open?: boolean; children: ReactNode }) {
  return (
    <details className="answer" open={open}>
      <summary>解答例を見る</summary>
      <div>{children}</div>
    </details>
  )
}

/** テストが通るまで、Rubyのコードを直す。children は解答例の解説。 */
export function RubyPractice({
  id,
  title = 'テストが通るように直す',
  task,
  children,
}: {
  id: string
  title?: string
  task: RubyTask
  children: ReactNode
}) {
  const [code, write] = useDraft(id, task.start)
  const runner = useRunner()
  const { result } = runner
  const examples = result?.examples ?? []
  const passed = examples.filter((e) => e.state === 'ok').length
  const broken = examples.length === 1 && !examples[0].name
  return (
    <Card
      title={title}
      badge="ブラウザで実行"
      reset={() => {
        runner.finish()
        write(task.start)
      }}
    >
      <div className="task-sides">
        <div>
          <div className="code-head">
            <span className="code-path">{task.file}</span>
          </div>
          <CodeInput
            label={task.file}
            lang="rb"
            value={code}
            disabled={runner.busy}
            onChange={(v) => {
              write(v)
              runner.setResult(undefined)
            }}
          />
          <div className="task-run">
            <Execute
              runner={runner}
              label="テストを実行"
              execute={() => runner.run({ lang: 'Ruby', code, file: task.file, support: task.support, spec: task.spec })}
            />
            <div role="status">
              {result?.error && <p className="bad">{result.error}</p>}
              {result?.printed && (
                <>
                  <h3>出力</h3>
                  <pre className="log">{result.printed}</pre>
                </>
              )}
              {broken ? (
                <>
                  <p className="bad">コードを実行できませんでした。</p>
                  <pre className="log">{examples[0].message}</pre>
                </>
              ) : (
                examples.length > 0 && (
                  <>
                    <p className={passed === examples.length ? 'good' : undefined}>
                      {passed === examples.length
                        ? `${passed}件のテストがすべて通りました。`
                        : `${examples.length}件のうち${passed}件が通りました。`}
                    </p>
                    <ul className="examples">
                      {examples.map((e) => (
                        <li key={e.name} className={e.state}>
                          {e.state === 'ok' ? <Check size={16} aria-label="成功" /> : <X size={16} aria-label="失敗" />}
                          <div>
                            {e.name}
                            {e.message && <pre>{e.message}</pre>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )
              )}
            </div>
          </div>
        </div>
        <div>
          <CodeBlock title={task.spec.file} lang="rb" code={task.spec.code} />
          {task.support && (
            <details className="support" open={task.support.code.split('\n').length < 16}>
              <summary>{task.support.file}</summary>
              <CodeBlock title="書き換えないコード" lang="rb" code={task.support.code} />
            </details>
          )}
        </div>
      </div>
      <Answer>
        <CodeBlock title={task.file} lang="rb" code={task.answer} />
        {children}
      </Answer>
    </Card>
  )
}

const cells = (rows: SqlTask['tables'][number]['rows']) => rows.map((r) => r.map((v) => String(v ?? 'NULL')))

/** 期待する結果になるSQLを書く。children は解答例の解説。 */
export function SqlPractice({
  id,
  title = '期待する結果になるSQLを書く',
  task,
  children,
}: {
  id: string
  title?: string
  task: SqlTask
  children: ReactNode
}) {
  const [code, write] = useDraft(id, task.start)
  const runner = useRunner()
  const { result } = runner
  const step = result?.steps?.at(-1)
  const failure = result?.error ?? result?.steps?.find((s) => s.error)?.error
  const table = step?.tables.at(-1)
  const gap = step && !failure ? difference(table, task) : undefined
  return (
    <Card
      title={title}
      badge="ブラウザで実行"
      reset={() => {
        runner.finish()
        write(task.start)
      }}
    >
      <div className="task-tables">
        {task.tables.map((t) => (
          <div key={t.name}>
            <h3>
              <code>{t.name}</code>
            </h3>
            <Rows label={t.name} columns={t.columns.map((c) => c.split(' ')[0])} rows={cells(t.rows)} />
          </div>
        ))}
      </div>
      <div className="task-sides">
        <div>
          <div className="code-head">
            <span className="code-path">実行するSQL</span>
          </div>
          <CodeInput
            label="実行するSQL"
            lang="sql"
            value={code}
            disabled={runner.busy}
            onChange={(v) => {
              write(v)
              runner.setResult(undefined)
            }}
          />
          <div className="task-run">
            <Execute
              runner={runner}
              label="SQLを実行"
              execute={() =>
                runner.run({
                  lang: 'SQL',
                  setup: setupSql(task.tables),
                  steps: task.check ? [code, task.check] : [code],
                })
              }
            />
            <div role="status">
              {failure && <p className="bad">{failure}</p>}
              {gap !== undefined && <p className={gap ? undefined : 'good'}>{gap || '期待する結果と同じです。'}</p>}
              {table && !failure && (
                <Rows label="実行した結果" columns={table.columns} rows={table.values} empty="該当する行はありません" />
              )}
            </div>
          </div>
        </div>
        <div className="task-tables">
          <div>
            <h3>期待する結果</h3>
            <Rows label="期待する結果" columns={task.expected.columns} rows={task.expected.values} />
            {task.ordered && <small>行の順番も同じにします。</small>}
          </div>
        </div>
      </div>
      <Answer>
        <CodeBlock lang="sql" code={task.answer} />
        {children}
      </Answer>
    </Card>
  )
}

/** 資料を読んで自分の答えを書き、回答例と比べる。children は回答例。 */
export function WritePractice({
  id,
  title = '自分の答えを書く',
  label,
  starter = '',
  rows = 8,
  points,
  children,
}: {
  id: string
  title?: string
  /** 何を書くか */
  label: string
  /** 見出しだけの下書き */
  starter?: string
  rows?: number
  /** 回答例と比べるときの観点 */
  points: string[]
  children: ReactNode
}) {
  const [text, write] = useDraft(id, starter)
  const [turn, setTurn] = useState(0)
  return (
    <Card
      title={title}
      badge="記述"
      reset={() => {
        write(starter)
        setTurn(turn + 1)
      }}
    >
      <div className="task-write">
        <label className="field">
          {label}
          <textarea rows={rows} maxLength={8000} value={text} onChange={(e) => write(e.target.value)} />
        </label>
        <small>書いた内容は、このブラウザにだけ保存されます。</small>
      </div>
      <Answer key={turn}>
        {children}
        <h3>
          <NotebookPen size={16} />
          自分の答えに入っているか
        </h3>
        {points.map((p) => (
          <label key={p} className="ctl-check">
            <input type="checkbox" />
            {p}
          </label>
        ))}
      </Answer>
    </Card>
  )
}

/** 差分を読んで行ごとにコメントを書き、レビュアーの指摘と比べる。children は補足。 */
export function ReviewPractice({
  id,
  title = '差分をレビューする',
  task,
  children,
}: {
  id: string
  title?: string
  task: ReviewTask
  children?: ReactNode
}) {
  const [saved, write] = useDraft(id, '{}')
  const [open, setOpen] = useState<number>()
  const [compare, setCompare] = useState(false)
  const comments: Record<number, string> = JSON.parse(saved)
  const put = (line: number, text: string) => {
    const next = { ...comments }
    if (text) next[line] = text
    else delete next[line]
    write(JSON.stringify(next))
  }
  const lines = task.diff.replace(/\n$/, '').split('\n')
  const written = Object.keys(comments).length
  const near = (line: number) => Object.keys(comments).some((n) => Math.abs(Number(n) - line) <= 1)
  return (
    <Card
      title={title}
      badge="レビュー"
      reset={() => {
        write('{}')
        setOpen(undefined)
        setCompare(false)
      }}
    >
      <div className="code-head">
        <span className="code-path">{task.title}</span>
      </div>
      <ol className="diff">
        {lines.map((line, i) => (
          <li key={i} className={{ '+': 'added', '-': 'removed', '@': 'hunk' }[line[0]] ?? undefined}>
            <div>
              {line[0] === '@' ? (
                <span />
              ) : (
                <button aria-label={`${i + 1}行目にコメントする`} onClick={() => setOpen(open === i ? undefined : i)}>
                  <MessageSquarePlus size={14} />
                </button>
              )}
              <code>{line || ' '}</code>
            </div>
            {(open === i || comments[i] !== undefined) && (
              <textarea
                aria-label={`${i + 1}行目へのコメント`}
                autoFocus={open === i}
                rows={2}
                maxLength={1000}
                value={comments[i] ?? ''}
                placeholder="何が起きるかと、直し方を書く"
                onChange={(e) => put(i, e.target.value)}
              />
            )}
            {compare &&
              task.notes
                .filter((n) => n.line === i)
                .map((n) => (
                  <p key={n.text} className="reviewer">
                    <span className="badge">{n.label}</span>
                    {!near(i) && <small>まだコメントしていない行</small>}
                    {n.text}
                  </p>
                ))}
          </li>
        ))}
      </ol>
      <div className="task-run">
        <button className="primary" aria-pressed={compare} onClick={() => setCompare(!compare)}>
          {compare ? 'レビュアーの指摘を隠す' : 'レビュアーの指摘と比べる'}
        </button>
        <p role="status">
          {written}行にコメントしました。
          {compare &&
            `レビュアーは${task.notes.length}か所を指摘し、そのうち${task.notes.filter((n) => near(n.line)).length}か所に、あなたも近くの行でコメントしています。`}
        </p>
        {compare && children && (
          <div className="answer-note">
            <CircleAlert size={17} />
            <div>{children}</div>
          </div>
        )}
      </div>
    </Card>
  )
}
