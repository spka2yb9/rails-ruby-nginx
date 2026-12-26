// JavaScriptの読み込み方を変えて募集ページを開き、30秒後の画面、取得したファイル、Consoleを記録する。
import { events, launch, setNames, settled, watch } from './chrome.mjs'

const browser = await launch()
const seats = (page) => page.locator('[data-seats-url]').textContent()
const result = {}
for (const way of ['plain', 'module', 'unpinned', 'importmap']) {
  const page = await browser.open()
  await page.clock.install()
  const seen = await watch(page)
  const response = await page.goto(`${events}/events/7?way=${way}`)
  const head = (await response.text()).split('<head>')[1].split('</head>')[0]
  await settled(seen)
  const files = seen.network.map(({ url, status, type }) => ({ path: url.replace(events, ''), status, type }))
  const before = await seats(page)
  await setNames(page, ['伊藤', '青木'])
  await page.clock.runFor(30_000)
  await settled(seen)
  result[way] = {
    head: head.split('\n').filter((line) => line.trim() && !/<meta|<title/.test(line)).map((line) => line.trimEnd()),
    files,
    console: seen.console,
    before,
    after: await seats(page),
  }
  await setNames(page, ['伊藤'])
  await page.close()
}
await browser.close()
console.log(JSON.stringify({ chrome: browser.version, ways: result }))
