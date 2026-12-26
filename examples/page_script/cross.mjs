// 案内サイトのページから、予約アプリに2種類のリクエストを送る。
import { arrivals, guide, launch, settled, watch } from './chrome.mjs'

const browser = await launch()
const result = {}
for (const [key, button] of [['read', '残席数を表示'], ['write', '申し込む']]) {
  const page = await browser.open()
  await page.goto(guide, { waitUntil: 'networkidle' })
  arrivals()
  const seen = await watch(page)
  await page.getByRole('button', { name: button }).click()
  await settled(seen)
  const names = /^(access-control-|vary$)/i
  result[key] = {
    arrived: arrivals(),
    headers: Object.fromEntries(
      seen.network.map(({ method, headers }) => [
        method,
        Object.fromEntries(Object.entries(headers ?? {}).filter(([name, value]) => names.test(name) && value).sort()),
      ]),
    ),
    text: await page.locator('#result').textContent(),
    console: seen.console,
  }
  await page.close()
}
await browser.close()
console.log(JSON.stringify(result))
