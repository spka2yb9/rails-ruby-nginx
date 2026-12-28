import { type ComponentType, lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Search,
  CircleHelp,
  X,
  RotateCcw,
  ExternalLink,
  Check,
  ChevronDown,
  BookOpenText,
  Library,
  ListChecks,
  ChartNoAxesColumnIncreasing,
  Menu,
  ChevronRight,
  ChevronLeft,
  BookMarked,
} from 'lucide-react'
import { chapterName, lessons, parts, pathsOf, practice, readRoute, reviewSections } from './book'
import type { LessonInfo } from './lesson'
import { type ChapterProps, freshDesk } from './desk'
import { chapterLoaders } from './chapters'
import { Finder, Glossary } from './components/Finder'
import { Progress, Resume } from './components/Progress'
import { SkillList } from './components/SkillList'
import { TermNotes } from './components/TermNotes'
import { memberPart } from './members'
import { useRead } from './progress'
import { useSync } from './sync'
import { versions } from './versions'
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
import './components/progress.css'
import './windows.css'
import './notices.css'
import './waiting.css'
import './rollout.css'
import './measure.css'
import './incident.css'
import './lead.css'

type Mode = '教材を検索' | '目次' | '進捗' | 'スキル一覧' | '用語集' | '使い方'
type Lesson = LessonInfo

function Contents({ current, close }: { current: Lesson; close?: () => void }) {
  const here = useRef<HTMLAnchorElement>(null)
  const read = useRead()
  useEffect(() => {
    const el = here.current
    const nav = el?.closest('nav')
    if (!nav || !el) return
    const top = el.offsetTop - nav.scrollTop
    if (top < 0 || top + el.offsetHeight > nav.clientHeight) nav.scrollTop = el.offsetTop - nav.clientHeight / 2
  }, [current])
  const finished = (l: Lesson) => pathsOf(l).every((p) => read.has(p))
  return (
    <nav className="contents" aria-label="章を選ぶ">
      {parts.map((part) => {
        const done = part.items.filter(finished).length
        return (
          <details key={part.label} open={part.items.includes(current)}>
            <summary className="part-name">
              <span>{part.label}</span>
              <b>{part.title}</b>
              {done > 0 && (
                <small aria-label={`${part.items.length}章のうち${done}章を読了`}>
                  {done}/{part.items.length}
                </small>
              )}
            </summary>
            {part.items.map((l) => (
              <a
                key={l.id}
                href={'#/' + l.id}
                ref={current === l ? here : null}
                aria-current={current === l ? 'page' : undefined}
                title={l.title}
                onClick={() => {
                  close?.()
                  if (current === l) window.scrollTo(0, 0)
                }}
              >
                <span>{/^\d/.test(l.id) ? l.id.padStart(2, '0') : '演習'}</span>
                {l.nav}
                {finished(l) && <Check size={15} aria-label="読了" />}
              </a>
            ))}
          </details>
        )
      })}
    </nav>
  )
}

/** 節を選ぶタブ。読み終えた節には番号の代わりにチェックを付ける。 */
function SectionTabs({ lesson, tab }: { lesson: Lesson; tab: number }) {
  const read = useRead()
  return (
    <nav aria-label="節を選ぶ">
      {lesson.sections.map((label, j) => (
        <a
          key={label}
          href={'#/' + lesson.id + '/' + j}
          aria-current={tab === j ? 'location' : undefined}
          onClick={(e) => {
            if (e.currentTarget.hash === location.hash) document.querySelector('#reading')!.scrollIntoView()
          }}
        >
          {read.has(lesson.id + '/' + j) ? (
            <span className="read">
              <Check size={13} aria-label="読了" />
            </span>
          ) : (
            <span aria-hidden>{j + 1}</span>
          )}
          {label}
        </a>
      ))}
    </nav>
  )
}

/** `で囲んだ部分をコードとして表示する。 */
const withCode = (text: string) => text.split('`').map((s, i) => (i % 2 ? <code key={i}>{s}</code> : s))

function Guide({ close }: { close: () => void }) {
  return (
    <>
      <p>
        イベントの主催者から相談を受けて募集ページと予約機能を作り、本番環境での運用や障害対応まで順に進めます。初めて読むときは、第1章から順に読んでください。
      </p>
      <h3>実習を動かしながら、解説を読む</h3>
      <p>
        本文のボタンを押すと、実習の条件が変わり、読んでいる場所の上に実習が固定されます。実習が画面の外にあるときは、画面の上に出る「実習を表示」を押してください。「実習を閉じる」か「Esc」キーで、元の表示に戻ります。
      </p>
      <h3>実習の種類を見分ける</h3>
      <p>実習の右上に、実習の種類を表示しています。</p>
      <dl className="kinds">
        <dt className="badge record">実行記録</dt>
        <dd>RailsやMySQLなどを実際に動かした結果です。</dd>
        <dt className="badge actual">ブラウザで実行</dt>
        <dd>RubyやSQLを編集して、このブラウザの中で実行できます。</dd>
        <dt className="badge">シミュレーション</dt>
        <dd>教材用に動作を再現したものです。</dd>
        <dt className="badge">架空の事例</dt>
        <dd>教材用に作った依頼文、会話、記録です。</dd>
      </dl>
      <h3>分からない用語を調べる</h3>
      <p>
        点線の付いた用語を指すと、意味が表示されます。各節の終わりにある「この節に出てくる用語」でも、まとめて確認できます。
      </p>
      <h3>症状や依頼、エラーメッセージから探す</h3>
      <p>
        「/」キーで検索画面を開きます。症状や依頼の一覧から選ぶことも、エラーメッセージを貼り付けて探すこともできます。
      </p>
      <h3>演習で自分のコードや答えを書く</h3>
      <p>
        各部の最後に演習があります。書いた内容はこのブラウザにだけ保存され、「最初に戻す」を押すと消えます。解答例は、書く前でも読めます。
      </p>
      <h3>第8〜11章は同じ名簿を使う</h3>
      <p>
        第8章で送信した名前と、第9・10章で保存した予約は、このタブを開いている間だけ引き継がれます。入力には架空の名前を使ってください。「最初に戻す」を押すと、今の章を開いたときの状態に戻ります。ページを再読み込みすると、入力した内容と名簿は消えます。
      </p>
      <h3>第14章と第17章は、名簿の1人目の名前を使う</h3>
      <p>
        ログインと予約変更の実習には、名簿の1人目の名前が表示されます。実習で行った操作は、元の名簿には反映されません。実行記録には、いつも同じ架空の参加者が登場します。
      </p>
      <h3>途中の章から読む</h3>
      <p>
        第20章からは、途中の章だけを開いても実習を試せます。
      </p>
      <h3>業務のアプリのRailsが8.1より古いとき</h3>
      <p>
        この教材のコードはRails 8.1で動かしています。使えるようになったバージョンごとに、それより前のアプリでの書き方や動作をまとめました。業務のアプリより新しいバージョンの一覧を開いてください。
      </p>
      {versions.map(({ since, items }) => (
        <details key={since} className="versions">
          <summary>
            Rails {since}から（{items.length}件）
          </summary>
          <dl>
            {items.map(([name, before, path]) => (
              <div key={name}>
                <dt>
                  <span>{withCode(name)}</span>
                  <a href={'#/' + path} onClick={close}>
                    第{path.split('/')[0]}章
                  </a>
                </dt>
                <dd>{withCode(before)}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
      <h3>ブラウザに保存する内容</h3>
      <p>
        読んだ節と位置、「スキル一覧」のチェック、演習に書いた回答を、このブラウザに保存します。「進捗」の画面でGitHub Gistに接続しなければ、外部には送信しません。接続した場合も、演習に書いた回答と、節の中で読んでいた位置は送信しません。
      </p>
    </>
  )
}

function Dialog({ mode, current, close }: { mode: Mode; current: Lesson; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector<HTMLElement>('input[type=search]')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={mode === 'スキル一覧' || mode === '教材を検索' || mode === '進捗' ? 'broad' : undefined}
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
          <Guide close={close} />
        ) : mode === '進捗' ? (
          <Progress current={current} close={close} />
        ) : mode === 'スキル一覧' ? (
          <SkillList close={close} />
        ) : mode === '用語集' ? (
          <Glossary close={close} />
        ) : (
          <Finder close={close} />
        )}
      </div>
    </dialog>
  )
}

/** 同期に失敗しているときは、開かなくても分かるように印を付ける。 */
function ProgressButton({ open }: { open: () => void }) {
  const { gistId, status } = useSync()
  const failed = gistId && status === 'error'
  return (
    <button onClick={open} aria-label={failed ? '進捗（同期に失敗しました）' : '進捗'}>
      <ChartNoAxesColumnIncreasing size={18} />
      <span>進捗</span>
      {failed && <i className="sync-failed" />}
    </button>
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
        参考資料の内容は2026年12月に確認しました。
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
            {chapterName(prior)}　{prior.sections[tab]}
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
              <small>前の章　{chapterName(previous)}</small>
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
            <small>次の章　{chapterName(next)}</small>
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
            <ProgressButton open={() => setMode('進捗')} />
            <button onClick={() => setMode('スキル一覧')} aria-label="スキル一覧">
              <ListChecks size={18} />
              <span>スキル一覧</span>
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
            <Contents current={lesson} />
          </div>
        </aside>
        <main>
          <div className="intro">
            <div className="bar">
              <div className="kin">
                <span>{chapterName(lesson)}</span>
                <i />
                {lesson.part}
              </div>
              <div className="chapter-actions">
                {!practice(lesson) && (
                  <button className="reset" onClick={reset}>
                    <RotateCcw size={15} />
                    最初に戻す
                  </button>
                )}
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
          <section id="reading" aria-label="解説と実習">
            <SectionTabs lesson={lesson} tab={tab} />
            <div className="lesson-body" key={lesson.id + '-' + revision}>
              <Suspense fallback={<p role="status">{chapterName(lesson)}を読み込んでいます。</p>}>
                <Chapter tab={tab} desk={desk} update={update} />
                <div className="after">
                  <TermNotes key={tab} path={lesson.id + '/' + tab} />
                  <Review lesson={lesson} />
                  <Sources lesson={lesson} />
                </div>
              </Suspense>
            </div>
          </section>
          <ReadingLinks lesson={lesson} tab={tab} />
        </main>
      </div>
      {mode && <Dialog mode={mode} current={lesson} close={() => setMode(undefined)} />}
    </>
  )
}
