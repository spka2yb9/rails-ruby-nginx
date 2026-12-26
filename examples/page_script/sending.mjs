// 会員の状態を3通りに変え、募集ページから申し込みを送る。
import { arrivals, events, expire, launch, setNames, settled, watch } from './chrome.mjs'

const browser = await launch()
const result = {}
for (const state of ['active', 'expired', 'full']) {
  const page = await browser.open()
  await page.goto(`${events}/login`)
  await page.getByRole('button', { name: 'ログインする' }).click()
  await page.getByLabel('名前').fill('青木 葵')
  if (state === 'expired') await expire(page)
  if (state === 'full') await setNames(page, ['伊藤', '森', '山田'])
  await page.waitForLoadState('networkidle')
  arrivals()
  const seen = await watch(page)
  await page.getByRole('button', { name: '申し込む' }).click()
  await settled(seen)
  result[state] = {
    arrived: arrivals(),
    received: seen.network.map(({ status, mime }) => ({ status, mime })).at(-1),
    message: await page.locator('#entry-message').textContent(),
    console: seen.console,
    names: await page.evaluate(() => fetch('/host/events/7/reservations.json').then((r) => r.json())),
  }
  await setNames(page, ['伊藤'])
  await page.close()
}
// 残席数のない名簿のページでも、同じ application.js が読み込まれる。
const roster = await browser.open()
const seen = await watch(roster)
await roster.goto(`${events}/host/events/7/reservations`)
await settled(seen)
result.roster = { console: seen.console, names: await roster.locator('#names li').allTextContents() }
// JavaScriptを無効にすると、同じフォームが、ブラウザのふだんの動作で送信される。
const plain = await browser.open({ javaScriptEnabled: false })
await plain.goto(`${events}/login`)
await plain.getByRole('button', { name: 'ログインする' }).click()
await plain.getByLabel('名前').fill('青木 葵')
await plain.getByRole('button', { name: '申し込む' }).click()
result.plain = await plain.locator('#entry-message').textContent()
await browser.close()
console.log(JSON.stringify(result))
