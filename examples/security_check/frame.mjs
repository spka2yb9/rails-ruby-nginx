// 案内サイトのページの中に、予約アプリの画面を枠（iframe）で表示する。先に青木さんで予約アプリにログインしておく。
import { events, guide, launch } from '../page_script/chrome.mjs'
import { login } from './visit.mjs'

const browser = await launch()
const result = {}
for (const [key, path] of Object.entries({ event: '/events/7', cancel: '/reservations/1/cancel' })) {
  const page = await browser.open()
  const errors = []
  page.on('console', (message) => message.text().includes(' in a frame ') && errors.push(message.text()))
  await login(page, 'aoki')
  await page.goto(`${guide}/`)
  await page.evaluate((src) => {
    const frame = document.createElement('iframe')
    document.body.append(frame)
    return new Promise((done) => {
      frame.onload = done
      frame.src = src
    })
  }, events + path)
  await page.waitForTimeout(300)
  const heading = page.frames()[1].locator('h1')
  result[key] = { heading: (await heading.textContent()).trim(), console: errors }
  await page.close()
}
await browser.close()
console.log(JSON.stringify(result))
