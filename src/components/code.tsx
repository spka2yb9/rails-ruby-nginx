import { useState, type ReactNode } from 'react'
import Prism from 'prismjs'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-ruby'
import 'prismjs/components/prism-sql'
import 'prismjs/components/prism-bash'
import 'prismjs/components/prism-yaml'
import 'prismjs/components/prism-json'

/*
 * コード表示。言語を足すときは上の prismjs/components/prism-<言語> の import と LANGS に1行ずつ追加する。
 *
 * 短いコードは <CodeBlock code={...} lang="ts" title="..." /> で本文に直接書ける。
 * 動かして確かめるサンプルがある本では、本文のコードは examples/ のファイルから読み込み、本文とサンプルのずれを防ぐ。
 * 章ファイルで import.meta.glob を使って対象ファイルを読み込み、makeCode に渡す。
 *
 * ファイルの一部だけを載せるときは、ファイルに範囲の印を書いて region で指定する。
 *   TypeScript: // #region 名前 … // #endregion
 *   Ruby:       #region 名前 … #endregion
 * 印の行は表示しない。
 */

export type CodeFiles = Record<string, string>

interface LangInfo {
  prism: string
  label: string
}

const LANGS: Record<string, LangInfo> = {
  ts: { prism: 'typescript', label: 'TypeScript' },
  rb: { prism: 'ruby', label: 'Ruby' },
  sql: { prism: 'sql', label: 'SQL' },
  sh: { prism: 'bash', label: 'シェル' },
  yml: { prism: 'yaml', label: 'YAML' },
  json: { prism: 'json', label: 'JSON' },
  txt: { prism: 'plain', label: 'テキスト' },
}

function langOf(path: string): string {
  const name = path.split('/').pop() ?? ''
  if (/^(Gemfile|Rakefile|config\.ru)$/.test(name)) return 'rb'
  const ext = name.includes('.') ? name.split('.').pop()! : ''
  if (ext === 'yaml') return 'yml'
  return ext in LANGS ? ext : 'txt'
}

const MARKER = /^\s*(?:\/\/|--)?\s*#(?:end)?region\b/
const START = (name: string) => new RegExp(`^\\s*(?:\\/\\/|--)?\\s*#region\\s+${name}\\s*$`)

/** ファイルから範囲を取り出し、範囲の印の行を除き、共通のインデントを取る。 */
export function extractRegion(src: string, region?: string): string {
  let lines = src.replace(/\r\n/g, '\n').split('\n')
  if (region) {
    const start = lines.findIndex((l) => START(region).test(l))
    if (start < 0) throw new Error(`範囲 ${region} が見つからない`)
    let depth = 0
    let end = -1
    for (let i = start; i < lines.length; i++) {
      if (/#region\b/.test(lines[i]) && MARKER.test(lines[i])) depth++
      else if (/#endregion\b/.test(lines[i]) && MARKER.test(lines[i])) {
        depth--
        if (depth === 0) {
          end = i
          break
        }
      }
    }
    if (end < 0) throw new Error(`範囲 ${region} の終わりが見つからない`)
    lines = lines.slice(start + 1, end)
  }
  lines = lines.filter((l) => !MARKER.test(l))
  while (lines.length && lines[0].trim() === '') lines.shift()
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop()
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length))
  return lines.map((l) => l.slice(Number.isFinite(indent) ? indent : 0)).join('\n')
}

function highlight(code: string, lang: string): string {
  const { prism } = LANGS[lang] ?? LANGS.txt
  return Prism.highlight(code, Prism.languages[prism], prism)
}

interface BlockProps {
  code: string
  lang: string
  /** 見出しに出すファイルのパス */
  path?: string
  /** パスの代わりに出す見出し */
  title?: string
  /** コードの下に添える短い説明 */
  caption?: ReactNode
}

/** コードの枠。言語名、ファイルのパス、コピーボタン、色分けしたコード。 */
export function CodeBlock({ code, lang, path, title, caption }: BlockProps) {
  const [copied, setCopied] = useState(false)
  const info = LANGS[lang] ?? LANGS.txt
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // クリップボードが使えない環境では何もしない（コードは選択してコピーできる）
    }
  }
  return (
    <div className={`code-block code-${lang}`}>
      <div className="code-head">
        <span className="code-lang">{info.label}</span>
        <span className="code-path">{title ?? path}</span>
        <button type="button" className="code-copy" onClick={copy} aria-label={`${title ?? path ?? info.label} のコードをコピー`}>
          {copied ? 'コピーしました' : 'コピー'}
        </button>
      </div>
      <pre className={`code-pre language-${info.prism}`} tabIndex={0}>
        <code dangerouslySetInnerHTML={{ __html: highlight(code, lang) }} />
      </pre>
      {caption && <div className="code-caption">{caption}</div>}
    </div>
  )
}

interface CodeProps {
  /** examples/ からのパス。例 "typescript/src/ch01/after/price-service.ts" */
  path: string
  /** ファイル内の範囲の名前。省略するとファイル全体 */
  region?: string
  caption?: ReactNode
}

/** 章ファイルで読み込んだ examples/ のファイルを表示する Code 部品を作る。 */
export function makeCode(files: CodeFiles) {
  return function Code({ path, region, caption }: CodeProps) {
    const src = files[`/examples/${path}`]
    if (src == null) throw new Error(`コードのファイルが読み込まれていない: examples/${path}`)
    return <CodeBlock code={extractRegion(src, region)} lang={langOf(path)} path={`examples/${path}${region ? `（${region}）` : ''}`} caption={caption} />
  }
}

/** 端末で実行するコマンドや、その出力。プログラムのコードは makeCode で examples/ から読み込む。 */
export function Shell({ code, title = 'コマンド', lang = 'sh' }: { code: string; title?: string; lang?: 'sh' | 'txt' }) {
  return <CodeBlock code={code.replace(/^\n/, '').replace(/\n\s*$/, '')} lang={lang} title={title} />
}
