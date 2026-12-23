import { writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

// Viteをモジュールの読み込みにだけ使い、各節の初期画面から本文を抽出する。
const loader = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  cacheDir: 'node_modules/.index-cache',
  optimizeDeps: { noDiscovery: true },
})
try {
  const { lessons } = await loader.ssrLoadModule('./src/book.ts')
  const { chapterLoaders } = await loader.ssrLoadModule('./src/chapters/index.ts')
  const { freshDesk } = await loader.ssrLoadModule('./src/desk.ts')
  const chapters = {}
  for (const { id } of lessons) chapters[id] = await chapterLoaders[id]()
  const sections = lessons.map((lesson) =>
    lesson.sections.map((title, tab) => {
      const html = renderToStaticMarkup(createElement(chapters[lesson.id], { tab, desk: freshDesk }))
      const article = html.match(/<article>(.*?)<\/article>/s)?.[1]
      if (!article) throw Error(title + ' の本文を読み取れませんでした')
      return article
        .replace(/<(?:pre|button)\b[^>]*>.*?<\/(?:pre|button)>/gs, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&#x27;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim()
    }),
  )
  await writeFile('src/search.json', JSON.stringify(sections))
} finally {
  await loader.close()
}
