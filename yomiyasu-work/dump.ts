// 章の本文（コード・図の中身を除く）を Markdown に書き出す。yomiyasu の検査で改修前後を比べるため。
// 実行（教科書のルートで）: node --experimental-strip-types yomiyasu-work/dump.ts 12 yomiyasu-work/ch12-after.md [章ID 出力先 …]
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import type { Chapter } from '../src/content/types'

const args = process.argv.slice(2)
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
try {
 for (let i = 0; i < args.length; i += 2) {
  const [id, out] = [args[i], args[i + 1]]
  const ch = ((await server.ssrLoadModule(`/src/chapters/ch${id.padStart(2, '0')}.tsx`)) as { default: Chapter }).default
  const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  const parts = [`# ${ch.title}`, ch.summary, ...ch.goals.map((g) => `- ${g}`)]
  for (const sec of ch.sections) {
    const html = renderToStaticMarkup(createElement('div', null, sec.body))
      .replace(/<svg[\s\S]*?<\/svg>/g, '')
      .replace(/<pre[\s\S]*?<\/pre>/g, '')
      .replace(/<(p|li|h\d|figcaption|tr|div)[^>]*>/g, '\n')
      .replace(/<\/(td|th)>/g, ' | ')
      .replace(/<[^>]+>/g, '')
    const text = decode(html).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n')
    parts.push(`## ${sec.title}（${sec.id}）`, text)
  }
  writeFileSync(out, parts.join('\n\n') + '\n')
  console.log(`${out}: ${ch.sections.length} 節`)
 }
} finally {
  await server.close()
}
