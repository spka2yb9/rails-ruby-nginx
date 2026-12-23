import { type ComponentType, lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Search,
  CircleHelp,
  X,
  RotateCcw,
  ExternalLink,
  ChevronDown,
  BookOpenText,
  Library,
  Menu,
  ChevronRight,
  ChevronLeft,
  BookMarked,
} from 'lucide-react'
import { lessons, parts, readRoute, reviewSections } from './book'
import { glossary } from './foundations'
import type { LessonInfo } from './lesson'
import { type ChapterProps, freshDesk } from './desk'
import { chapterLoaders } from './chapters'
import { memberPart } from './members'
import memberRecords from '../examples/member_records.json'
import foundationRecords from '../examples/records.json'
import './course.css'
import './members.css'
import './visit.css'
import './servers.css'
import './release.css'
import './investigation.css'
import './runtime.css'
import './request.css'
import './capacity.css'
import './components/lab.css'
import './windows.css'
import './notices.css'
import './waiting.css'
import './rollout.css'
import './measure.css'
import './incident.css'
import './lead.css'

type Mode = '教材を検索' | '目次' | '用語集' | '使い方'
type Lesson = LessonInfo

function Contents({ current, close }: { current: string; close?: () => void }) {
  const here = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    const el = here.current
    const nav = el?.closest('nav')
    if (
      nav &&
      el &&
      (el.offsetTop + el.offsetHeight > nav.scrollTop + nav.clientHeight || el.offsetTop < nav.scrollTop)
    )
      nav.scrollTop = el.offsetTop - nav.clientHeight / 2
  }, [current])
  return (
    <nav className="contents" aria-label="章を選ぶ">
      {parts.map((part) => (
        <section key={part.label}>
          <div className="part-name">
            <span>{part.label}</span>
            {part.title}
          </div>
          {part.items.map((l) => (
            <a
              key={l.id}
              href={'#/' + l.id}
              ref={current === l.id ? here : null}
              aria-current={current === l.id ? 'page' : undefined}
              aria-label={'第' + l.id + '章 ' + l.title}
              onClick={() => {
                close?.()
                if (current === l.id) window.scrollTo(0, 0)
              }}
            >
              <span>{l.id.padStart(2, '0')}</span>
              {l.nav}
              {current === l.id && <ChevronRight size={16} />}
            </a>
          ))}
        </section>
      ))}
    </nav>
  )
}

function Dialog({ mode, current, close }: { mode: Mode; current: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [bodies, setBodies] = useState<string[][]>()
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    input.current?.focus()
    return () => el.close()
  }, [])
  // 全章の本文は約1MBあるので、検索を開いてから読み込む。読み込めないときは、題と検索語だけを調べる。
  useEffect(() => {
    if (mode === '教材を検索')
      import('./search.json').then(
        (m) => setBodies(m.default),
        () => setBodies([]),
      )
  }, [mode])
  const words = text.trim().toLowerCase().split(/\s+/)
  const matches = (value: string) => words.every((q) => value.toLowerCase().includes(q))
  const hits =
    mode === '用語集'
      ? glossary
          .filter(([label, meaning]) => matches(label + ' ' + meaning))
          .map(([label, meaning, path]) => (
            <div className="word" key={label}>
              <h3>{label}</h3>
              <p>{meaning}</p>
              <a onClick={close} href={'#/' + path}>
                第{path.split('/')[0]}章で読む
                <ArrowRight size={15} />
              </a>
            </div>
          ))
      : lessons.flatMap((lesson, i) =>
          lesson.sections.flatMap((name, j) => {
            const body = bodies?.[i]?.[j] ?? ''
            const content = [lesson.title, lesson.intro, name, lesson.terms[j], body].join(' ')
            if (!matches(content)) return []
            const index = body ? body.toLowerCase().indexOf(words[0]) : -1
            const start = Math.max(0, index - 18)
            return [
              <a className="hit" key={lesson.id + '/' + j} href={'#/' + lesson.id + '/' + j} onClick={close}>
                <span>第{lesson.id}章</span>
                <div>
                  {name}
                  <small>
                    {index < 0 ? lesson.title : (start ? '…' : '') + body.slice(start, start + 68) + '…'}
                  </small>
                </div>
                <ArrowRight size={15} />
              </a>,
            ]
          }),
        )
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      aria-label={mode}
    >
      <div className="modal">
        <div className="bar">
          <h2>{mode}</h2>
          <button className="icon" onClick={close} aria-label="閉じる">
            <X />
          </button>
        </div>
        {mode === '目次' ? (
          <Contents current={current} close={close} />
        ) : mode === '使い方' ? (
          <>
            <p>
              イベントの主催者から相談を受けて募集ページと予約機能を作り、本番環境での運用や障害対応まで順に進めます。初めて読むときは、第1章から順に読んでください。
            </p>
            <h3>上の実習を動かしてから、下の解説を読む</h3>
            <p>
              「シミュレーション」は、教材用に動作を再現したものです。「実行記録」は、RailsやMySQLなどを実際に動かした結果です。「ブラウザで実行」と書かれた実習では、RubyやSQLを編集して、このブラウザの中で実行できます。「架空の事例」は、教材用に作った依頼文、会話、記録です。
            </p>
            <h3>第8〜11章は同じ名簿を使う</h3>
            <p>
              第8章で送信した名前と、第9・10章で保存した予約は、このタブを開いている間だけ引き継がれます。入力には架空の名前を使ってください。「最初に戻す」を押すと、今の章を開いたときの状態に戻ります。ページを再読み込みすると、入力した内容と名簿は消えます。
            </p>
            <h3>第12章と第15章は、名簿の1人目の名前を使う</h3>
            <p>
              ログインと予約変更の実習には、名簿の1人目の名前が表示されます。実習で行った操作は、元の名簿には反映されません。実行記録には、いつも同じ架空の参加者が登場します。
            </p>
            <p>
              ブラウザに保存するのは、読んだ節の位置だけです。第1章の「前回の続き」から、最後に読んだ節に戻れます。検索画面は「/」キーで開き、「Esc」キーで閉じます。
            </p>
            <h3>途中の章から読む</h3>
            <p>
              第18章からは、途中の章だけを開いても実習を試せます。知らない用語は用語集で調べてください。
            </p>
          </>
        ) : (
          <>
            <input
              ref={input}
              type="search"
              placeholder={mode === '用語集' ? '調べたい言葉' : '用語、症状、コマンドを検索'}
              aria-label="検索語"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className={mode === '用語集' ? 'words' : 'hits'}>
              {mode === '教材を検索' && !bodies ? (
                <p role="status">本文を読み込んでいます。</p>
              ) : hits.length ? (
                hits
              ) : (
                <p>一致する項目がありません。別の言葉で検索してください。</p>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}

function Resume() {
  const [path] = useState(() => {
    try {
      return localStorage.getItem('rails-lab:last-section')
    } catch {
      return null
    }
  })
  if (!path) return null
  const { lesson, tab } = readRoute('#/' + path)
  if (path !== lesson.id + '/' + tab) return null
  return (
    <a className="resume" href={'#/' + path}>
      <BookMarked size={16} />
      前回の続き　第{lesson.id}章「{lesson.sections[tab]}」<ArrowRight size={16} />
    </a>
  )
}

function Sources({ lesson }: { lesson: Lesson }) {
  const records = lesson.part === memberPart ? memberRecords : foundationRecords
  const environment =
    lesson.environment ??
    `実行記録は、Ruby ${records.ruby}、Rails ${records.rails}、MySQL ${records.mysql}、RSpec Core ${records.rspec}で実行した結果です。`
  return (
    <details className="sources">
      <summary>
        参考資料と動作環境
        <ChevronDown size={17} />
      </summary>
      <p>
        {environment}
        {`参考資料の内容は${lesson.checked ?? (Number(lesson.id) > 22 ? '2026年12月22日' : '2026年12月21日')}に確認しました。`}
      </p>
      {lesson.sources.map(([label, url]) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">
          {label}
          <ExternalLink size={14} />
        </a>
      ))}
    </details>
  )
}

function Review({ lesson }: { lesson: Lesson }) {
  const links = reviewSections[lesson.id]
  if (!links) return null
  return (
    <div className="review-links">
      <span>
        <BookMarked size={16} />
        前の章を振り返る
      </span>
      {links.map((path) => {
        const { lesson: prior, tab } = readRoute('#/' + path)
        return (
          <a key={path} href={'#/' + path}>
            第{prior.id}章　{prior.sections[tab]}
          </a>
        )
      })}
    </div>
  )
}

function ReadingLinks({ lesson, tab }: { lesson: Lesson; tab: number }) {
  const i = lessons.indexOf(lesson)
  const previous = lessons[i - 1],
    next = lessons[i + 1]
  const section = '#/' + lesson.id + '/'
  return (
    <footer>
      {tab > 0 ? (
        <a href={section + (tab - 1)}>
          <ArrowLeft size={17} />
          <div>
            <small>前の節</small>
            {lesson.sections[tab - 1]}
          </div>
        </a>
      ) : (
        previous && (
          <a href={'#/' + previous.id + '/' + (previous.sections.length - 1)}>
            <ArrowLeft size={17} />
            <div>
              <small>前の章　第{previous.id}章</small>
              {previous.sections.at(-1)}
            </div>
          </a>
        )
      )}
      {tab + 1 < lesson.sections.length ? (
        <a className="forward" href={section + (tab + 1)}>
          <div>
            <small>次の節</small>
            {lesson.sections[tab + 1]}
          </div>
          <ArrowRight size={17} />
        </a>
      ) : next ? (
        <a className="forward" href={'#/' + next.id}>
          <div>
            <small>
              次の章　第{next.id}章
            </small>
            {next.title}
          </div>
          <ArrowRight size={17} />
        </a>
      ) : (
        <a className="forward" href="#/1">
          <BookMarked size={17} />
          第1章から読む
        </a>
      )}
    </footer>
  )
}

function Unavailable() {
  return (
    <p role="alert">
      章を読み込めませんでした。接続を確認してから、もう一度お試しください。
      <button onClick={() => window.location.reload()}>ページを再読み込み</button>
    </p>
  )
}

const chapters = Object.fromEntries(
  Object.entries(chapterLoaders).map(([id, load]) => [
    id,
    lazy<ComponentType<ChapterProps>>(async () => ({ default: await load().catch(() => Unavailable) })),
  ]),
)

export default function App() {
  const [{ lesson, tab }, setRoute] = useState(() => readRoute())
  const [mode, setMode] = useState<Mode>()
  const [revision, setRevision] = useState(0)
  const [desk, update] = useState(freshDesk)
  const baseline = useRef(freshDesk)
  const i = lessons.indexOf(lesson)
  const previous = lessons[i - 1],
    next = lessons[i + 1]
  const Chapter = chapters[lesson.id]
  useEffect(() => {
    const route = () => {
      const target = readRoute()
      if (target.lesson !== lesson) baseline.current = desk
      setRoute(target)
    }
    const shortcut = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !(e.target as Element).closest('dialog,input,textarea,select')
      ) {
        e.preventDefault()
        setMode('教材を検索')
      }
    }
    window.addEventListener('hashchange', route)
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('hashchange', route)
      window.removeEventListener('keydown', shortcut)
    }
  }, [lesson, desk])
  useEffect(() => {
    document.title = lesson.title + ' | Railsの実験室'
  }, [lesson])
  function reset() {
    update(baseline.current)
    setRevision((v) => v + 1)
  }
  return (
    <>
      <header className="top">
        <div className="wide">
          <button className="mobile-menu icon" aria-label="目次" onClick={() => setMode('目次')}>
            <Menu size={21} />
          </button>
          <a className="brand" href="#/1">
            <img alt="" src={import.meta.env.BASE_URL + 'favicon.svg'} />
            Railsの実験室
          </a>
          <div className="book-title">イベント予約サービスを作る</div>
          <div className="tools">
            <button onClick={() => setMode('教材を検索')} aria-label="教材を検索">
              <Search size={17} />
              <span>教材を検索</span>
              <kbd>/</kbd>
            </button>
            <button onClick={() => setMode('用語集')} aria-label="用語集">
              <Library size={18} />
              <span>用語集</span>
            </button>
            <button onClick={() => setMode('使い方')} aria-label="使い方">
              <CircleHelp size={18} />
              <span>使い方</span>
            </button>
          </div>
        </div>
      </header>
      <div className="wide book-layout">
        <aside>
          <div className="side-inner">
            <div className="side-heading">
              <BookOpenText size={18} />
              目次
            </div>
            <Contents current={lesson.id} />
          </div>
        </aside>
        <main>
          <div className="intro">
            <div className="bar">
              <div className="kin">
                <span>第{lesson.id}章</span>
                <i />
                {lesson.part}
              </div>
              <div className="chapter-actions">
                <button className="reset" onClick={reset}>
                  <RotateCcw size={15} />
                  最初に戻す
                </button>
                {previous && (
                  <a href={'#/' + previous.id} aria-label={'前の章　' + previous.title}>
                    <ChevronLeft size={18} />
                  </a>
                )}
                {next && (
                  <a href={'#/' + next.id} aria-label={'次の章　' + next.title}>
                    <ChevronRight size={18} />
                  </a>
                )}
              </div>
            </div>
            <h1>{lesson.title}</h1>
            <p>{lesson.intro}</p>
            {lesson.id === '1' && !tab && <Resume />}
          </div>
          <div key={lesson.id + '-' + revision}>
            <Suspense fallback={<p role="status">第{lesson.id}章を読み込んでいます。</p>}>
              <Chapter tab={tab} desk={desk} update={update} />
              <Review lesson={lesson} />
              <Sources lesson={lesson} />
            </Suspense>
          </div>
          <ReadingLinks lesson={lesson} tab={tab} />
        </main>
      </div>
      {mode && <Dialog mode={mode} current={lesson.id} close={() => setMode(undefined)} />}
    </>
  )
}
