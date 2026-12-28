import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Play, Pause, ChevronLeft, ChevronRight, RotateCcw, Lightbulb } from 'lucide-react'
import records from '../../examples/records.json'
import { lessons } from '../book'
import { keep, markLast, markRead, recall } from '../progress'
import { makeCode } from './code'
import { beside, readingEdge } from './Lab'

export const Sample = makeCode(
  import.meta.glob(['/examples/*.rb', '/examples/views/**/*.erb'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
)

/** 節ごとの本文。前に読んだ位置に戻し、終わりまで読んだら記録する。 */
export function Reading({ id, tab, children }: { id: string; tab: number; children: ReactNode[] }) {
  const lesson = lessons.find((l) => l.id === id)!
  const body = useRef<HTMLDivElement>(null)
  const hash = typeof window === 'undefined' ? '' : window.location.hash
  useEffect(() => {
    const article = body.current!.children[tab]
    const path = lesson.id + '/' + tab
    /** 本文の先頭が、画面の上端からどれだけ上にあるか */
    const passed = () => readingEdge() - article.getBoundingClientRect().top
    if (hash.split('/').length !== 3) window.scrollTo(0, 0)
    else {
      const offset = Number(recall('at:' + path)) || 0
      // 初めて開いた節は、実習から見せる。前の節と同じ実習が本文の上にあるときは、本文から見せる。
      const top = tab && !beside() && document.querySelector('.dock[data-shared]') ? article : document.querySelector('#reading')!
      window.scrollBy(0, offset > 0 ? offset - passed() : top.getBoundingClientRect().top - readingEdge() - 8)
    }
    const remember = () => {
      if (location.hash !== hash) return
      keep('at:' + path, String(Math.max(0, Math.round(passed()))))
      markLast(path)
    }
    const end = new IntersectionObserver(([e]) => e.isIntersecting && markRead(path))
    end.observe(body.current!.lastElementChild!)
    window.addEventListener('scroll', remember, { passive: true })
    return () => {
      end.disconnect()
      window.removeEventListener('scroll', remember)
    }
  }, [lesson, tab, hash])
  return (
    <div className="articles" ref={body}>
      {children.map((child, n) => (
        <article key={lesson.sections[n]} hidden={n !== tab}>
          {child}
        </article>
      ))}
      <i aria-hidden />
    </div>
  )
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="hint">
      <Lightbulb size={18} />
      <div>{children}</div>
    </div>
  )
}

export function Replay({ race = false }: { race?: boolean }) {
  const [other, setOther] = useState(false)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const sample = race ? (other ? records.locked : records.unsafe) : other ? records.blank : records.success
  const log = sample.sql
  const end = step === log.length
  useEffect(() => {
    if (!playing) return
    const id = window.setTimeout(() => {
      if (step + 1 >= log.length) setPlaying(false)
      setStep(step + 1)
    }, 850)
    return () => clearTimeout(id)
  }, [playing, step, log])
  function jump(n: number) {
    setPlaying(false)
    setStep(n)
  }
  return (
    <>
      <h2>{race ? 'どのSQLがロックを待ったかを調べる' : '予約の送信と確認画面の表示で発行されたSQLを追う'}</h2>
      <p>
        Rails {records.rails}とMySQL {records.mysql}で実行した記録です。
        {race
          ? '青木さんが予約済みの状態から、伊藤さん、森さんの順に処理を開始します。'
          : '予約が0件の状態から始めます。COUNTは、RSpecが件数を確認するために発行したSQLです。'}
        実習で入力した内容は反映されません。
      </p>
      <div className="row">
        {(race ? ['ロックなし', '行ロックあり'] : ['青木 葵で送信', '空欄で送信']).map((t, i) => (
          <button
            key={t}
            aria-pressed={other === !!i}
            onClick={() => {
              jump(0)
              setOther(!!i)
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="replay">
        <div className="bar">
          <span>
            実行記録を再生　{step} / {log.length}
          </span>
          <div className="row">
            <button aria-label="最初から" onClick={() => jump(0)}>
              <RotateCcw size={16} />
            </button>
            <button aria-label="前のSQL" disabled={!step} onClick={() => jump(step - 1)}>
              <ChevronLeft size={16} />
            </button>
            <button
              className="primary"
              onClick={() => {
                if (end) setStep(0)
                setPlaying(!playing)
              }}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
              {playing ? '停止' : '再生'}
            </button>
            <button aria-label="次のSQL" disabled={end} onClick={() => jump(step + 1)}>
              <ChevronRight size={16} />
            </button>
            <button onClick={() => jump(log.length)}>最後まで</button>
          </div>
        </div>
        {!step && <p>「再生」を押すと、実行が終わった順にSQLを表示します。表示の間隔は実際の実行時間とは違います。</p>}
        <ol>
          {log.slice(0, step).map((entry, i) => (
            <li key={i}>
              <span>{entry.connection ?? i + 1}</span>
              <code>{entry.sql}</code>
              <span>{entry.ms} ms</span>
            </li>
          ))}
        </ol>
        {end && (
          <div role="status">
            {'post' in sample && (
              <p>
                POST → {sample.post}　
                {'get' in sample && (
                  <>
                    GET {sample.location} → {sample.get}　
                  </>
                )}
                {sample.body}
              </p>
            )}
            <p>
              保存済み {sample.rows.length}件　
              {sample.rows.map((row) => '#' + row[0] + ' ' + row[2]).join('、')}
            </p>
          </div>
        )}
      </div>
      {race ? (
        <p>
          ロックの影響を確認しやすいように、行ロックを使った場合だけ、テストの中で伊藤さんの処理を約150ミリ秒止めました。森さんの{' '}
          <code>FOR UPDATE</code> は、伊藤さんが <code>COMMIT</code>{' '}
          を実行するまで待っています。右端の時間は、ロックの待ち時間とSQLの実行時間を合わせたものです。ロックは{' '}
          <code>COMMIT</code>{' '}
          の処理の途中で解放されるので、2つのSQLはほぼ同時に終わります。そのため、森さんの行が先に表示されることもあります。
        </p>
      ) : (
        <>
          <h3>確認画面を2回開いても予約は増えない</h3>
          <p>
            RSpecの <code>change</code> で件数の変化を調べます。<code>{'{ }'}</code>{' '}
            で囲んだ部分は第5章の <code>let</code> でも使ったブロックです。最初のブロックで予約を送信し、
            <code>by(1)</code>{' '}
            で1件増えたことを確認します。<code>http.response.location</code>{' '}
            は、リダイレクト先として返された確認画面のURLです。次のブロックでこのURLを2回続けて開いても、件数は変わりません。
          </p>
          <Sample path="record_spec.rb" region="request" />
        </>
      )}
    </>
  )
}
