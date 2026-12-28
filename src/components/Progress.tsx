import { useState, type SubmitEvent } from 'react'
import { ArrowRight, BookMarked, Check, ExternalLink } from 'lucide-react'
import { chapterName, lessons, parts, pathsOf, readRoute } from '../book'
import type { LessonInfo } from '../lesson'
import { clearRead, useLast, useRead, useSkills } from '../progress'
import { skills } from '../skills'
import { connect, disconnect, forgetChoices, syncNow, syncState, tokenPage, useSync } from '../sync'

export function Resume({ close }: { close?: () => void }) {
  const path = useLast()
  if (!path) return null
  const { lesson, tab } = readRoute('#/' + path)
  if (path !== lesson.id + '/' + tab) return null
  return (
    <a className="resume" href={'#/' + path} onClick={close}>
      <BookMarked size={16} />
      前回の続き　{chapterName(lesson)}「{lesson.sections[tab]}」<ArrowRight size={16} />
    </a>
  )
}

const when = (time: number | string) => new Date(time).toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' })

/** 接続前に表示する、トークンの入力欄 */
function Connect() {
  const { choices, status } = useSync()
  const [token, setToken] = useState('')
  const [chosen, choose] = useState<string>()
  const busy = status === 'syncing'
  const ready = !!token.trim() && (!choices.length || choices.some((c) => c.id === chosen))
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    if (ready && !busy) void connect(token.trim(), choices.length ? chosen : undefined)
  }
  return (
    <form onSubmit={submit}>
      <p>
        進捗はGitHubのシークレットGistに保存します。検索や一覧には表示されませんが、URLを知っている人は誰でも閲覧できます。
      </p>
      <label className="field">
        GitHubのトークン
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          required
          disabled={busy}
          value={token}
          onChange={(e) => {
            setToken(e.target.value)
            forgetChoices()
          }}
        />
      </label>
      <p>
        <a href={tokenPage} target="_blank" rel="noreferrer">
          gist 権限だけを付けたトークンを作成
          <ExternalLink size={13} />
        </a>
        して、貼り付けてください。トークンはこのブラウザに保存し、GitHubにだけ送信します。ほかの端末で保存した進捗があれば、自動で見つけて合わせます。
      </p>
      {choices.length > 0 && (
        <fieldset>
          <legend>進捗を保存したGistが複数見つかりました。使うものを選んでください。</legend>
          {choices.map((c) => (
            <label key={c.id}>
              <input type="radio" name="gist" checked={chosen === c.id} disabled={busy} onChange={() => choose(c.id)} />
              <span>
                {c.description || '説明なし'}
                {c.updated_at && `（最終更新 ${when(c.updated_at)}）`} <code>{c.id}</code>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <button className="primary" disabled={!ready || busy}>
        {busy ? '接続しています' : '接続する'}
      </button>
    </form>
  )
}

function Sync() {
  const { gistId, status, error, syncedAt } = useSync()
  const busy = status === 'syncing'
  return (
    <section className="sync" aria-labelledby="sync-title">
      <h3 id="sync-title">GitHub Gistで同期する</h3>
      <p>
        接続すると、読み終えた節、「スキル一覧」のチェック、前回読んだ節を、ほかの端末と自動で同期します。演習に書いた回答は送信しません。
      </p>
      {gistId ? (
        <div className="row">
          <p role="status">
            {busy ? '同期しています' : status === 'error' ? '同期に失敗しました' : status === 'synced' ? '同期済み' : '接続済み'}
            {syncedAt && `（最終 ${when(syncedAt)}）`}
          </p>
          <button disabled={busy} onClick={() => void syncNow()}>
            今すぐ同期
          </button>
          <button disabled={busy} onClick={disconnect}>
            接続を解除
          </button>
          <a href={'https://gist.github.com/' + gistId} target="_blank" rel="noreferrer">
            保存先のGist
            <ExternalLink size={13} />
          </a>
        </div>
      ) : (
        <Connect />
      )}
      {error && (
        <p role="alert" className="bad">
          {error}
        </p>
      )}
    </section>
  )
}

/** 確認してから、読了の記録を消す。 */
function reset(name: string, paths: string[]) {
  const others = syncState().gistId ? '同期しているほかの端末からも消えます。' : ''
  if (confirm(`${name}の読了の記録を消しますか？${others}`)) clearRead(paths)
}

const everything = lessons.flatMap(pathsOf)
const tasks = skills.flatMap((g) => g.items)

/** 読み終えた節の一覧と、ほかの端末との同期 */
export function Progress({ current, close }: { current: LessonInfo; close: () => void }) {
  const read = useRead()
  const done = useSkills()
  const count = (paths: string[]) => paths.filter((p) => read.has(p)).length
  const total = count(everything)
  return (
    <div className="progress">
      <div className="progress-total">
        <p>
          全{everything.length}節のうち、<b>{total}節</b>を読み終えました。「スキル一覧」は{tasks.length}項目のうち
          <b>{tasks.filter((t) => done.has(t.name)).length}項目</b>にチェックが付いています。
        </p>
        <progress aria-label="読み終えた節" value={total} max={everything.length} />
        <Resume close={close} />
      </div>
      <Sync />
      <h3>部と章ごとの進捗</h3>
      <p>節の終わりまで読むと、番号がチェックに変わります。番号を押すと、その節を開きます。</p>
      {parts.map((part) => {
        const paths = part.items.flatMap(pathsOf)
        return (
          <details key={part.label} open={part.items.includes(current)}>
            <summary>
              <span>{part.label}</span>
              <b>{part.title}</b>
              <progress aria-hidden value={count(paths)} max={paths.length} />
              <small>
                {count(paths)}/{paths.length}節
              </small>
            </summary>
            <ul>
              {part.items.map((l) => {
                const n = count(pathsOf(l))
                return (
                  <li key={l.id}>
                    <a href={'#/' + l.id} onClick={close}>
                      <span>{chapterName(l)}</span>
                      {l.nav}
                    </a>
                    <div>
                      {l.sections.map((label, j) => {
                        const finished = read.has(l.id + '/' + j)
                        return (
                          <a
                            key={label}
                            href={'#/' + l.id + '/' + j}
                            title={label}
                            aria-label={`${j + 1}節 ${label}${finished ? '（読了）' : ''}`}
                            data-read={finished || undefined}
                            onClick={close}
                          >
                            {finished ? <Check size={14} /> : j + 1}
                          </a>
                        )
                      })}
                    </div>
                    <button disabled={!n} aria-label={chapterName(l) + 'の記録を消す'} onClick={() => reset(chapterName(l), pathsOf(l))}>
                      記録を消す
                    </button>
                  </li>
                )
              })}
            </ul>
          </details>
        )
      })}
      <button disabled={!total} onClick={() => reset('すべての節', everything)}>
        すべての読了の記録を消す
      </button>
    </div>
  )
}
