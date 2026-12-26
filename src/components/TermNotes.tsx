import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { chapterName, glossary, readRoute } from '../book'
import type { Term } from '../lesson'

// 日常の言葉や、ほかの技術の語と同じ形なので、本文のどの意味かを区別できない用語
const ambiguous = new Set(['タスク', '復元', '補正', '照合', '署名', '認証', 'フック', '競合', 'カーソル', 'ハッシュ値', 'プロンプト', '再読み込み', '正規化', 'パーティション', 'nonce', 'current', 'shared', 'enum', 'HEAD'])
/** 用語集の見出しから、本文で探す語を作る。「継続的インテグレーション（CI）」は CI でも探す。 */
const wordsOf = (label: string) =>
  label.split(/[（）]/).filter((w, i) => w && (i === 0 || /^[A-Z]+$/.test(w)) && !ambiguous.has(w))
// 第12章までの用語は後の章で何度も使うので、本文には印を付けない。
const explained = glossary.filter(([, , path]) => Number(path.split('/')[0]) > 12)
const byWord = new Map(explained.flatMap((t) => wordsOf(t[0]).map((w) => [w, t] as const)))
const same = '[ァ-ヶー]'
// JOIN と join、HEAD と head は意味が違うので、大文字と小文字を区別する。
const pattern = new RegExp(
  [...byWord.keys()]
    .sort((a, b) => b.length - a.length)
    .map((w) => {
      const word = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const edge = (c: string) => (/[ァ-ヶー]/.test(c) ? same : /\w/.test(c) ? '\\w' : '$^')
      return `(?<!${edge(w[0])})${word}(?!${edge(w.at(-1)!)})`
    })
    .join('|'),
  'g',
)

/** 本文の中で、別の章で説明した用語が初めて出てくる場所を集める。 */
function findTerms(article: Element, path: string) {
  const found = new Map<Term, Range>()
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT, (node) =>
    node.parentElement!.closest('pre, textarea, button, a, h2, h3, th, .decision, .code-head, .diff')
      ? NodeFilter.FILTER_REJECT
      : NodeFilter.FILTER_ACCEPT,
  )
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    for (const m of node.nodeValue!.matchAll(pattern)) {
      // 短いコードは、全体が用語と同じときだけ対象にする。
      if (node.parentElement!.closest('code') && m[0] !== node.nodeValue) continue
      const term = byWord.get(m[0])!
      if (found.has(term) || term[2].split('/')[0] === path.split('/')[0]) continue
      const range = new Range()
      range.setStart(node, m.index)
      range.setEnd(node, m.index + m[0].length)
      found.set(term, range)
    }
  return found
}

function Meaning({ term: [label, meaning, path] }: { term: Term }) {
  return (
    <>
      <b>{label}</b>
      <p>{meaning}</p>
      <a href={'#/' + path}>
        {chapterName(readRoute('#/' + path).lesson)}で説明
        <ArrowRight size={14} />
      </a>
    </>
  )
}

/**
 * ほかの章で説明する用語に点線を付け、指すと意味を表示する。
 * 本文の要素は書き換えず、CSS Custom Highlight API で下線だけを付ける。
 */
export function TermNotes({ path }: { path: string }) {
  const [terms, setTerms] = useState<Term[]>([])
  const [note, open] = useState<{ term: Term; x: number; y: number; above: boolean }>()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const article = document.querySelector('article:not([hidden])')
    if (!article) return
    const found = findTerms(article, path)
    // 表示した本文を読まないと、どの用語が出てくるかが分からない。
    // oxlint-disable-next-line react/set-state-in-effect
    setTerms([...found.keys()])
    if ('highlights' in CSS) CSS.highlights.set('term', new Highlight(...found.values()))
    let timer = 0
    const at = (x: number, y: number) =>
      [...found].find(([, range]) =>
        [...range.getClientRects()].some((r) => x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2),
      )
    const point = (e: Event) => {
      const { clientX, clientY, target, type } = e as MouseEvent
      if (box.current?.contains(target as Node)) return clearTimeout(timer)
      const hit = article.contains(target as Node) ? at(clientX, clientY) : undefined
      clearTimeout(timer)
      timer = window.setTimeout(
        () => {
          if (!hit) return open(undefined)
          const r = hit[1].getBoundingClientRect()
          const above = r.bottom + 230 > window.innerHeight
          open({
            term: hit[0],
            x: Math.max(12, Math.min(r.left, window.innerWidth - 372)),
            y: above ? window.innerHeight - r.top + 8 : r.bottom + 8,
            above,
          })
        },
        type === 'click' ? 0 : 220,
      )
    }
    const close = (e: Event) => {
      if (e.type === 'scroll' || (e as KeyboardEvent).key === 'Escape') open(undefined)
    }
    document.addEventListener('mousemove', point)
    document.addEventListener('click', point)
    window.addEventListener('scroll', close, { passive: true })
    window.addEventListener('keydown', close)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('mousemove', point)
      document.removeEventListener('click', point)
      window.removeEventListener('scroll', close)
      window.removeEventListener('keydown', close)
    }
  }, [path])
  return (
    <>
      {note && (
        <div
          className="term-note"
          role="tooltip"
          ref={box}
          style={{ left: note.x, [note.above ? 'bottom' : 'top']: note.y }}
        >
          <Meaning term={note.term} />
        </div>
      )}
      {terms.length > 0 && (
        <details className="section-terms">
          <summary>
            この節に出てくる用語（{terms.length}）
            <ChevronDown size={17} />
          </summary>
          {terms.map((t) => (
            <div key={t[0]}>
              <Meaning term={t} />
            </div>
          ))}
        </details>
      )}
    </>
  )
}
