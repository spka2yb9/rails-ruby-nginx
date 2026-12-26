// ログインした後に、Chromeがどのページを開くかを記録する。
import { launch, settled, watch } from '../page_script/chrome.mjs'
import { login } from './visit.mjs'

const values = {
  path: '/reservations/1',
  partner: 'https://kouza.example.org/courses/3',
  outside: 'https://attacker.example.net/login',
  slashes: '//attacker.example.net/login',
}
const browser = await launch(['attacker.example.net'])
const result = {}
for (const [key, value] of Object.entries(values)) {
  const page = await browser.open()
  const seen = await watch(page)
  await login(page, 'aoki', value)
  await settled(seen)
  const { status } = seen.network.find((r) => r.method === 'POST')
  result[key] = { value, status, url: page.url(), heading: await page.locator('h1').textContent() }
  await page.close()
}
await browser.close()
console.log(JSON.stringify(result))
