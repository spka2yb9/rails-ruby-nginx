// 伊藤さん、青木さんの順にログインして募集ページを開き、2人とも申し込む。Cookieとトークンの値は記録しない。
import { events, launch, settled, watch } from '../page_script/chrome.mjs'

const { open, close } = await launch()
const people = {}
const opened = []
for (const who of ['伊藤', '青木']) {
  const page = await open()
  people[who] = { page, seen: await watch(page) }
  await page.goto(events + '/login?name=' + who)
  const reply = page.waitForResponse('**/events/7')
  await page.click('text=ログインする')
  const response = await reply
  const headers = await response.allHeaders()
  await page.waitForURL('**/events/7')
  opened.push({
    who,
    status: response.status(),
    cache: headers['x-cache-status'],
    set_cookie: 'set-cookie' in headers,
    control: headers['cache-control'],
    // このページを開いた後、サーバーが誰のログインと判定するか
    account: await page.evaluate(() => fetch('/me').then((r) => r.json()).then((body) => body.account)),
  })
}
const sent = []
for (const who of ['伊藤', '青木']) {
  const { page, seen } = people[who]
  await settled(seen)
  seen.network.length = 0
  const reply = page.waitForResponse('**/reservations')
  await page.fill('#entry [name=name]', who)
  await page.click('text=申し込む')
  const response = await reply
  await page.waitForFunction(() => document.querySelector('#entry-message').textContent)
  await settled(seen)
  sent.push({
    who,
    status: response.status(),
    account: response.ok() ? (await response.json()).account : null,
    message: await page.textContent('#entry-message'),
    requests: seen.network.map(({ method, url, status }) => [method, url.replace(events, ''), status]),
  })
}
console.log(JSON.stringify({ opened, sent }))
await close()
