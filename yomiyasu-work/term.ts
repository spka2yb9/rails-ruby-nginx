// 用語が <Term> で定義されている章を、読む順（表示の章番号）に並べて表示する。
// 実行（教科書のルートで）: node --experimental-strip-types yomiyasu-work/term.ts ソケット [ほかの語…]
import { readdirSync, readFileSync } from 'node:fs'
import { chapterNumber, labelFor } from '../src/content/label.ts'

const hits: { id: number; where: string; text: string }[] = []
const files = [
  ...readdirSync('src/chapters').map((f) => `src/chapters/${f}`),
  ...readdirSync('src/explanations').map((f) => `src/explanations/${f}`),
]
for (const word of process.argv.slice(2)) {
  for (const file of files) {
    let id = Number(file.match(/ch(\d+)\.tsx$/)?.[1] ?? 0)
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      const ex = line.match(/export const explanation(\d+)/)
      if (ex) id = Number(ex[1])
      for (const m of line.matchAll(/<Term[^>]*>([^<]*)<\/Term>/g)) {
        if (m[1].includes(word)) hits.push({ id, where: `${file}:${i + 1}`, text: m[1] })
      }
    })
  }
  hits.sort((a, b) => chapterNumber(a.id) - chapterNumber(b.id))
  console.log(`■ ${word}`)
  for (const h of hits) console.log(`  ${labelFor(h.id)}（ID ${h.id}） ${h.text}  ${h.where}`)
  hits.length = 0
}
