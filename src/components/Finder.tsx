import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import { chapterName, glossary, readRoute } from '../book'
import { collect, find, has, split, type Section } from '../finder'
import { requests, type Entry } from '../skills'

/** 一致した語に印を付ける。 */
function Marked({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return text
  const pattern = new RegExp('(' + words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi')
  return text.split(pattern).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

/** 上下の矢印キーで症状と検索結果を順に選び、Escで閉じる。検索欄のEscは、そのままだと入力を消すだけになる。 */
const walk = (close: () => void) => (e: KeyboardEvent<HTMLElement>) => {
  if (e.key === 'Escape') return close()
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  const stops = [
    ...e.currentTarget.querySelectorAll<HTMLElement>('input[type=search], .hits summary, .hits a, .words a'),
  ].filter((el) => el.checkVisibility())
  const next = stops.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1)
  if (!stops[next]) return
  e.preventDefault()
  stops[next].focus()
}

function SearchBox({ text, change, hint }: { text: string; change: (v: string) => void; hint: string }) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  return (
    <input
      ref={input}
      type="search"
      placeholder={hint}
      aria-label="検索語"
      value={text}
      onChange={(e) => change(e.target.value)}
    />
  )
}

/** 症状と依頼ごとに、読む節を順に並べる。found は表示する項目で、並んでいる順に表示する。 */
function Requests({ found, words, close }: { found: Entry[]; words: string[]; close: () => void }) {
  const hits = requests
    .map((r) => ({ ...r, items: found.filter((entry) => r.items.includes(entry)) }))
    .filter((r) => r.items.length)
    .sort((a, b) => found.indexOf(a.items[0]) - found.indexOf(b.items[0]))
  return (
    <div className="requests">
      {[...new Set(hits.map((r) => r.kind))].map((kind) => (
        <section key={kind}>
          <h3>{kind}から探す</h3>
          {hits
            .filter((r) => r.kind === kind)
            .map(({ area, items }) => (
              <Fragment key={area}>
                {!words.length && <h4>{area}</h4>}
                {items.map((r) => (
                  <details
                    key={r.title}
                    name="requests"
                    className="request"
                    // 1つを開くと前に開いていた項目が閉じ、押した項目の位置が動く。
                    onToggle={(e) => e.currentTarget.open && e.currentTarget.scrollIntoView({ block: 'nearest' })}
                  >
                    <summary>
                      <span>
                        <Marked text={r.title} words={words} />
                      </span>
                    </summary>
                    <p>{r.about}</p>
                    <ol>
                      {r.path.map((path) => {
                        const { lesson, tab } = readRoute('#/' + path)
                        return (
                          <li key={path}>
                            <a href={'#/' + path} onClick={close}>
                              {chapterName(lesson)}　{lesson.sections[tab]}
                            </a>
                          </li>
                        )
                      })}
                    </ol>
                  </details>
                ))}
              </Fragment>
            ))}
        </section>
      ))}
    </div>
  )
}

/** 語の前後を抜き書きする。本文になければコードの枠から、どちらにもなければ章の題を返す。 */
function excerpt({ body, code, lesson }: Section, words: string[]) {
  for (const word of words)
    for (const source of [body, code]) {
      const at = source.toLowerCase().indexOf(word)
      if (at < 0) continue
      const from = Math.max(0, at - 18)
      return (from ? '…' : '') + source.slice(from, from + 68) + '…'
    }
  return lesson.title
}

export function Finder({ close }: { close: () => void }) {
  const [text, setText] = useState('')
  const [sections, setSections] = useState<Section[]>()
  // 全章の本文は1MB以上あるので、検索を開いてから読み込む。読み込めないときは、題と検索語だけを調べる。
  useEffect(() => {
    Promise.all([import('../search.json'), import('../search-code.json')]).then(
      ([bodies, codes]) => setSections(collect(bodies.default, codes.default)),
      () => setSections(collect({}, {})),
    )
  }, [])
  const { asked, hits, words, near } = find(text, sections ?? [])
  const count = hits.length + '件'
  return (
    <div onKeyDown={walk(close)}>
      <SearchBox text={text} change={setText} hint="用語、症状、エラーメッセージを検索" />
      <div className="hits">
        <Requests found={asked} words={words} close={close} />
        {text.trim() && (
          <p role="status">
            {!sections
              ? '本文を読み込んでいます。'
              : hits.length
                ? near
                  ? 'すべての語を含む節はありません。近い順に' + count + 'を表示しています。'
                  : count + 'の節が見つかりました。'
                : asked.length
                  ? '一致したのは上の項目だけです。'
                  : '一致する項目がありません。語を減らすか、別の言葉で検索してください。'}
          </p>
        )}
        {hits.map((s) => (
          <a className="hit" key={s.lesson.id + '/' + s.j} href={'#/' + s.lesson.id + '/' + s.j} onClick={close}>
            <span>{chapterName(s.lesson)}</span>
            <div>
              <Marked text={s.name} words={words} />
              <small>
                <Marked text={excerpt(s, words)} words={words} />
              </small>
            </div>
            <ArrowRight size={15} />
          </a>
        ))}
      </div>
    </div>
  )
}

export function Glossary({ close }: { close: () => void }) {
  const [text, setText] = useState('')
  const words = split(text)
  const hits = glossary.filter(([label, meaning]) => has(label + ' ' + meaning, words))
  return (
    <div onKeyDown={walk(close)}>
      <SearchBox text={text} change={setText} hint="調べたい言葉" />
      <div className="words">
        {hits.map(([label, meaning, path]) => (
          <div className="word" key={label}>
            <h3>
              <Marked text={label} words={words} />
            </h3>
            <p>
              <Marked text={meaning} words={words} />
            </p>
            <a onClick={close} href={'#/' + path}>
              {chapterName(readRoute('#/' + path).lesson)}で読む
              <ArrowRight size={15} />
            </a>
          </div>
        ))}
        {!hits.length && <p>一致する項目がありません。別の言葉で検索してください。</p>}
      </div>
    </div>
  )
}
