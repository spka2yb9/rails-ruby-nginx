import type { ReactNode } from 'react'
import Prism from 'prismjs'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-ruby'
import 'prismjs/components/prism-sql'
import 'prismjs/components/prism-bash'
import 'prismjs/components/prism-yaml'
import 'prismjs/components/prism-json'
import 'prismjs/components/prism-graphql'
import 'prismjs/components/prism-markup-templating'
import 'prismjs/components/prism-erb'
import 'prismjs/components/prism-nginx'
import 'prismjs/components/prism-systemd'
import 'prismjs/components/prism-docker'
import 'prismjs/components/prism-hcl'

// 127.0.0.1 の「127.0」だけに色が付いて読みにくいので、シェルの数字には色を付けない。
delete Prism.languages.bash.number

// names.include?(x) や Event.new の include と new はメソッドなので、キーワードの色を付けない。
const { ruby, sql } = Prism.languages
const words = (ruby.keyword as RegExp).source.replace('|new|', '|')
ruby.keyword = new RegExp(`(?<!(?:^|[^.])\\.)(?:\\bdefined\\?|${words}(?![?!]))`)
// SQLのキーワードは大文字で書いている。小文字の status や user は列の名前なので、色を付けない。
sql.keyword = new RegExp((sql.keyword as RegExp).source)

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

const LANGS = {
  ts: { prism: 'typescript', label: 'TypeScript' },
  rb: { prism: 'ruby', label: 'Ruby' },
  sql: { prism: 'sql', label: 'SQL' },
  sh: { prism: 'bash', label: 'シェル' },
  yml: { prism: 'yaml', label: 'YAML' },
  json: { prism: 'json', label: 'JSON' },
  graphql: { prism: 'graphql', label: 'GraphQL' },
  js: { prism: 'javascript', label: 'JavaScript' },
  rbs: { prism: 'ruby', label: 'RBS' },
  erb: { prism: 'erb', label: 'ERB' },
  html: { prism: 'markup', label: 'HTML' },
  nginx: { prism: 'nginx', label: 'Nginx' },
  systemd: { prism: 'systemd', label: 'systemd' },
  docker: { prism: 'docker', label: 'Dockerfile' },
  tf: { prism: 'hcl', label: 'Terraform' },
  txt: { prism: 'plain', label: 'テキスト' },
} satisfies Record<string, LangInfo>
export type Lang = keyof typeof LANGS

function langOf(path: string): Lang {
  const name = path.split('/').pop() ?? ''
  if (/^(Gemfile|Rakefile|config\.ru)$/.test(name)) return 'rb'
  const ext = name.includes('.') ? name.split('.').pop()! : ''
  if (ext === 'yaml') return 'yml'
  return ext in LANGS ? (ext as Lang) : 'txt'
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

export function highlight(code: string, lang: Lang): string {
  const { prism } = LANGS[lang]
  return Prism.highlight(code, Prism.languages[prism], prism)
}

interface BlockProps {
  code: string
  lang: Lang
  /** 見出しに出すファイルのパス */
  path?: string
  /** パスの代わりに出す見出し */
  title?: string
  /** コードの下に添える短い説明 */
  caption?: ReactNode
}

/** コードの枠。言語名、ファイルのパス、色分けしたコード。 */
export function CodeBlock({ code, lang, path, title, caption }: BlockProps) {
  const info = LANGS[lang]
  return (
    <div className={`code-block code-${lang}`}>
      <div className="code-head">
        <span className="code-lang">{info.label}</span>
        <span className="code-path">{title ?? path}</span>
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
