// 回線を遅くしたChromeで募集ページを開き、表示が終わるまでの時間を測る。node measure.mjs 条件… で、結果のJSONを表示する。
import { chromium } from 'playwright-core'

const photos = {
  original: 'photo=sky.jpg',
  small: 'photo=sky.webp',
  size: 'photo=sky.webp&size=1',
  gzip: 'photo=sky.webp&size=1',
  lazy: 'photo=sky.webp&size=1&lazy=1',
}
const browser = await chromium.launch({ channel: 'chrome', args: [`--host-resolver-rules=MAP * 127.0.0.1:${process.env.NGINX_PORT}`] })
const site = 'http://events.example.com'

// way が first なら初めて開く。next なら、写真のない別のイベントのページを開いてから移動する（CSSはブラウザに保存されている）。
async function open(photo, way) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  // 下り1.6Mbps、上り750kbps、往復150ミリ秒。混んだ電車の中のモバイル回線を想定する。
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 })
  await page.addInitScript(() => {
    const seen = (window.seen = { largest: [], shifts: [], button: [] })
    const watch = (type, add) => new PerformanceObserver((list) => list.getEntries().forEach(add)).observe({ type, buffered: true })
    watch('largest-contentful-paint', (e) => seen.largest.push([e.startTime, e.element?.tagName ?? '']))
    watch('layout-shift', (e) => seen.shifts.push([e.startTime, e.value]))
    const look = () => {
      const top = document.querySelector('.apply')?.getBoundingClientRect().top
      if (top !== undefined && Math.round(top) !== seen.button.at(-1)?.[1]) seen.button.push([performance.now(), Math.round(top)])
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  if (way === 'next') await page.goto(site + '/events/20', { waitUntil: 'load' })
  await page.goto(`${site}/events/7?${photo}`, { waitUntil: 'load', timeout: 60_000 })
  await page.waitForTimeout(600)
  const result = await page.evaluate(() => {
    const part = (e, from = e.startTime) => ({ from, to: e.responseEnd, sent: e.transferSize && e.encodedBodySize, size: e.decodedBodySize })
    const files = performance.getEntriesByType('resource')
    return {
      html: part(performance.getEntriesByType('navigation')[0], 0),
      css: part(files.find((f) => f.name.endsWith('.css'))),
      photo: part(files.find((f) => f.name.includes('/events/sky'))),
      paint: performance.getEntriesByName('first-contentful-paint')[0].startTime,
      ...window.seen,
    }
  })
  await context.close()
  return result
}

const ms = (value) => (typeof value === 'number' ? Math.round(value) : value)
const results = {}
for (const name of process.argv.slice(2)) {
  results[name] = {}
  for (const way of ['first', 'next']) {
    const runs = []
    for (let i = 0; i < (name === 'original' ? 3 : 5); i++) runs.push(await open(photos[name], way))
    runs.sort((a, b) => a.largest.at(-1)[0] - b.largest.at(-1)[0])
    const r = runs[Math.floor(runs.length / 2)]
    results[name][way] = {
      ...Object.fromEntries(['html', 'css', 'photo'].map((k) => [k, Object.fromEntries(Object.entries(r[k]).map(([n, v]) => [n, ms(v)]))])),
      paint: ms(r.paint),
      largest: r.largest.map(([at, tag]) => [ms(at), tag]),
      shift: Number(r.shifts.reduce((sum, [, value]) => sum + value, 0).toFixed(3)),
      button: r.button.map(([at, top]) => [ms(at), top]),
      runs: runs.map((x) => ms(x.largest.at(-1)[0])),
    }
  }
}
console.log(JSON.stringify({ chrome: browser.version(), results }))
await browser.close()
