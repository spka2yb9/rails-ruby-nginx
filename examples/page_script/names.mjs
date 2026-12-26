// 予約の名前を変えて、主催者の名簿のページを開く。
import { events, launch, setNames, settled, watch } from './chrome.mjs'

const inputs = {
  plain: '青木 葵',
  script: "<script>document.title = '書き換えられた'</script>",
  image: `<img src="x" onerror="document.title = '書き換えられた'">`,
}
const browser = await launch()
const result = {}
for (const [key, name] of Object.entries(inputs)) {
  const page = await browser.open()
  await page.goto(`${events}/events/8`)
  await setNames(page, [name])
  const seen = await watch(page)
  await page.goto(`${events}/host/events/7/reservations`)
  await settled(seen)
  const list = page.locator('#names')
  result[key] = { name, html: await list.innerHTML(), text: await list.innerText(), title: await page.title(), console: seen.console }
  await setNames(page, ['伊藤'])
  await page.close()
}
await browser.close()
console.log(JSON.stringify(result))
