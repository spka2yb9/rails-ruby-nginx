// 残席数を受け取る3つの方法で、募集ページを開いたままにする。Pumaのスレッドは2本。
// 開いた画面の数ごとに、空いているスレッドの数と、次の人が募集ページを開くのにかかった時間を記録する。
import { spawnSync } from 'node:child_process'
import { arrivals, events, launch, setNames } from './chrome.mjs'

const { PUMA_PORT, CONTROL_SOCKET, CONTROL_TOKEN } = process.env
const curl = (...args) => spawnSync('curl', ['-q', '--noproxy', '*', '-s', ...args], { encoding: 'utf8' })
const stats = () => JSON.parse(curl('--unix-socket', CONTROL_SOCKET, `http://puma/stats?token=${CONTROL_TOKEN}`).stdout)
/** 次の人が募集ページを開く。3秒たっても返らなければ、待つのをやめる。 */
function visit() {
  const { stdout, status } = curl(
    '--max-time', '3', '--connect-to', `events.example.com:443:127.0.0.1:${PUMA_PORT}`,
    '-o', '/dev/null', '-w', '%{time_total}', `${events}/events/7`,
  )
  return status === 0 ? Math.ceil(1000 * Number(stdout)) : null
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
/** 空いているスレッドが count 本以上になるまでのミリ秒。10秒でやめる。 */
async function released(count) {
  const from = Date.now()
  while (stats().pool_capacity < count && Date.now() - from < 10_000) await wait(50)
  return Date.now() - from
}
/** 空いているスレッドの数（0.1秒おきに5回調べた最大値）と、5回開いたときの中央値。返らなければ1回でやめる。 */
async function look() {
  let free = 0
  for (let i = 0; i < 5; i++) {
    free = Math.max(free, stats().pool_capacity)
    await wait(100)
  }
  const times = []
  while (times.length < 5) {
    times.push(visit())
    if (times.at(-1) === null) return { free, waited: null }
  }
  return { free, waited: times.sort((a, b) => a - b)[2] }
}
/** 残席数の表示。予約が1件増えた後の変化を見る。 */
const shown = (page) => page.locator('[data-seats-url]').textContent()

const browser = await launch()
const result = {}
for (let i = 0; i < 8; i++) visit() // 起動直後の遅さを、測定に含めない。
for (const way of ['poll', 'stream', 'cable']) {
  const pages = []
  const rows = [await look()]
  arrivals()
  for (const nth of [1, 2]) {
    const page = await browser.open()
    if (way === 'poll') await page.clock.install()
    await page.goto(`${events}/events/7?way=${way}`)
    pages.push(page)
    await wait(700)
    rows.push(await look())
    if (nth === 2) continue
    // 予約を1件増やし、開いたままの画面が変わるかを見る。
    await setNames(page, ['伊藤', '青木'])
    if (way === 'poll') await page.clock.runFor(30_000)
    await page.getByText('残り1人').waitFor()
    result[way] = { shown: await shown(page) }
    await setNames(page, ['伊藤'])
  }
  arrivals()
  // 2つの画面を1分間開いたままにしたときに、新しく届くリクエスト。
  if (way === 'poll') for (const page of pages) await page.clock.runFor(60_000)
  await wait(300)
  const minute = arrivals().filter((r) => r.path.endsWith('/seats')).length
  Object.assign(result[way], { rows, minute })
  const [page] = pages
  if (way === 'cable') {
    // 1つの画面から18本を足し、接続を20本にする。
    await page.evaluate(() =>
      Promise.all(
        Array.from({ length: 18 }, () => {
          const socket = new WebSocket('wss://events.example.com/cable', ['actioncable-v1-json'])
          return new Promise((done) => socket.addEventListener('message', done, { once: true }))
        }),
      ),
    )
    result.cable.twenty = await look()
  }
  await pages[1].close()
  const waited = await released(1)
  if (way === 'stream') result.stream.released = waited
  result[way].closed = await look()
  await pages[0].close()
  await released(2)
}
await browser.close()
console.log(JSON.stringify(result))
