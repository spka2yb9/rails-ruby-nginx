import { writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const text = (html, gap) =>
  html
    .replace(/<[^>]*>/g, gap)
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

// Viteをモジュールの読み込みにだけ使い、各節の初期画面から本文とコードを抽出する。
const loader = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  cacheDir: 'node_modules/.index-cache',
  optimizeDeps: { noDiscovery: true },
})
try {
  const { lessons } = await loader.ssrLoadModule('./src/book.ts')
  const { chapterLoaders } = await loader.ssrLoadModule('./src/chapters/index.ts')
  const { freshDesk } = await loader.ssrLoadModule('./src/desk.ts')
  // 章を追加しても本文がずれないように、章のIDをキーにする。
  const bodies = {}
  const codes = {}
  for (const { id, sections } of lessons) {
    const chapter = await chapterLoaders[id]()
    const articles = sections.map((title, tab) => {
      const html = renderToStaticMarkup(createElement(chapter, { tab, desk: freshDesk }))
      const article = html.match(/<article>(.*?)<\/article>/s)?.[1]
      if (!article) throw Error(title + ' の本文を読み取れませんでした')
      return article
    })
    bodies[id] = articles.map((a) => text(a.replace(/<(?:pre|button)\b[^>]*>.*?<\/(?:pre|button)>/gs, ' '), ' '))
    // 色分けのタグは単語の途中にも入るので、空白に変えずに取り除く。
    codes[id] = articles.map((a) => text((a.match(/<pre\b[^>]*>.*?<\/pre>/gs) ?? []).join(' '), ''))
  }
  await writeFile('src/search.json', JSON.stringify(bodies))
  await writeFile('src/search-code.json', JSON.stringify(codes))
} finally {
  await loader.close()
}
