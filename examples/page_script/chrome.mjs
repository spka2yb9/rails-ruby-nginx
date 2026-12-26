// 記録に使うChromeの準備。2つのサイトの名前を、記録の中で起動したPumaだけに対応させる。ほかの名前は解決できない。
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

export const events = 'https://events.example.com'
export const guide = 'https://kouza.example.org'

/** ページを開く関数を返す。待ち時間の上限は5秒。moreは、2つのほかにPumaへ対応させる名前。 */
export async function launch(more = []) {
  const to = `127.0.0.1:${process.env.PUMA_PORT}`
  const names = ['events.example.com', 'kouza.example.org', ...more].map((name) => `MAP ${name}:443 ${to}`)
  const browser = await chromium.launch({
    channel: 'chrome',
    args: [`--host-resolver-rules=${names.join(', ')}, MAP * ~NOTFOUND`],
  })
  const open = async (options) => {
    const page = await browser.newPage({ ignoreHTTPSErrors: true, ...options })
    page.setDefaultTimeout(5000)
    return page
  }
  return { open, close: () => browser.close(), version: browser.version() }
}

/** サーバーのメモリを直接変える。画面からの操作ではないので、記録には残らない。 */
export const setNames = (page, names) =>
  page.evaluate((list) => fetch('/_test/names', { method: 'POST', body: JSON.stringify(list) }), names)
export const expire = (page) => page.evaluate(() => fetch('/_test/expire', { method: 'POST' }))

/** 予約アプリに届いたリクエストを読み出し、記録を空にする。 */
export function arrivals() {
  const lines = readFileSync(process.env.ARRIVALS, 'utf8').split('\n').filter(Boolean)
  writeFileSync(process.env.ARRIVALS, '')
  return lines.map((line) => JSON.parse(line))
}

/** Consoleは、エラーが起きたファイルを名前だけで表示する。 */
const short = (text) => text.trim().replaceAll(events + '/assets/', '').replaceAll(guide + '/guide.js', 'guide.js')

/** Consoleに出た文と、送信したリクエストを記録する。 */
export async function watch(page) {
  const cdp = await page.context().newCDPSession(page)
  const seen = { console: [], network: [] }
  const rows = new Map()
  cdp.on('Runtime.exceptionThrown', ({ exceptionDetails: { text, exception } }) =>
    seen.console.push(short(`${text} ${exception?.description ?? ''}`)),
  )
  cdp.on('Log.entryAdded', ({ entry }) => seen.console.push(entry.text))
  cdp.on('Runtime.consoleAPICalled', ({ args }) => seen.console.push(args.map((a) => a.value ?? a.description).join(' ')))
  cdp.on('Network.requestWillBeSent', ({ requestId, request, type, redirectResponse }) => {
    if (/\/_test\/|\/favicon\.ico/.test(request.url)) return
    if (redirectResponse) Object.assign(rows.get(requestId), { status: redirectResponse.status, done: true })
    const row = { method: request.method, url: request.url, type }
    rows.set(requestId, row)
    seen.network.push(row)
  })
  cdp.on('Network.responseReceived', ({ requestId, response }) => {
    const row = rows.get(requestId)
    if (row) Object.assign(row, { status: response.status, mime: response.mimeType, headers: response.headers })
  })
  for (const event of ['loadingFinished', 'loadingFailed'])
    cdp.on('Network.' + event, ({ requestId }) => rows.has(requestId) && (rows.get(requestId).done = true))
  for (const domain of ['Runtime', 'Log', 'Network']) await cdp.send(domain + '.enable')
  return seen
}

/** 送ったリクエストがすべて終わり、0.2秒の間に次のリクエストがなくなるまで待つ。5秒で終わらなければ、記録を失敗にする。 */
export async function settled({ network }) {
  let count = 0
  for (const from = Date.now(); Date.now() - from < 5000; ) {
    if (count && network.length === count && network.every((row) => row.done)) return
    count = network.length
    await new Promise((done) => setTimeout(done, 200))
  }
  throw new Error('リクエストが終わらない: ' + JSON.stringify(network.filter((row) => !row.done).map((row) => row.url)))
}
